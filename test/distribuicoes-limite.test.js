/**
 * Testes da regra 2 (no máximo 2 distribuições por família no mês) e da
 * regra 3 (voluntário não lê nem cancela a distribuição de outro; o
 * coordenador vê tudo), incluindo a devolução do estoque no cancelamento.
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');
const { emitirToken } = require('../src/servicos/auth');
const { obterBanco } = require('../src/banco/conexao');

let servidor;
let base;
let ana;
let bruno;
let coordenador;
let feijaoId;
let familiaId;
let outraFamiliaId;
let daAna;

/** Grava uma linha e devolve o id criado. */
function inserir(sql, ...valores) {
  return Number(obterBanco().prepare(sql).run(...valores).lastInsertRowid);
}

/** Lê o saldo atual do feijão direto no banco. */
function saldoDoFeijao() {
  return obterBanco().prepare('SELECT quantidade FROM alimentos WHERE id = ?').get(feijaoId).quantidade;
}

/** Chama a API de distribuições com o token informado. */
function chamar(metodo, caminho, token, corpo) {
  return fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
}

before(async () => {
  const usuario = (nome, papel) =>
    emitirToken({
      id: inserir('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)', nome, `${nome}@exemplo.com`, 'hash', papel),
      papel,
    });
  ana = usuario('ana', 'voluntario');
  bruno = usuario('bruno', 'voluntario');
  coordenador = usuario('carla', 'coordenador');
  feijaoId = inserir('INSERT INTO alimentos (nome, categoria, unidade, quantidade) VALUES (?, ?, ?, ?)', 'Feijão', 'Grãos', 'kg', 50);
  const familia = (responsavel) =>
    inserir('INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)', responsavel, 'Centro', 4);
  familiaId = familia('Maria Silva');
  outraFamiliaId = familia('João Lima');

  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/distribuicoes`;
});

after(() => servidor.close());

test('REGRA 2: a terceira distribuição do mês para a mesma família responde 409 e nada muda', async () => {
  // Uma distribuição do mês passado (lançada pela coordenadora, id 3) não
  // entra na conta do mês corrente.
  inserir(
    "INSERT INTO distribuicoes (familia_id, alimento_id, quantidade, registrado_por, registrado_em) VALUES (?, ?, 1, 3, datetime('now', 'start of month', '-1 day'))",
    familiaId, feijaoId,
  );
  const pedido = { familiaId, alimentoId: feijaoId, quantidade: 5 };
  const primeira = await chamar('POST', '', ana, pedido);
  assert.equal(primeira.status, 201);
  daAna = (await primeira.json()).id;
  assert.equal((await chamar('POST', '', bruno, pedido)).status, 201);

  // O limite é da família: vale mesmo com outro voluntário registrando.
  const terceira = await chamar('POST', '', bruno, pedido);
  assert.equal(terceira.status, 409);
  assert.match((await terceira.json()).erro, /já recebeu 2 distribuições neste mês/);
  assert.equal(saldoDoFeijao(), 40);

  // Outra família não é afetada pelo limite da primeira.
  assert.equal((await chamar('POST', '', bruno, { ...pedido, familiaId: outraFamiliaId })).status, 201);
});

test('REGRA 3: a listagem do voluntário traz só as dele; a do coordenador traz todas', async () => {
  const listaDaAna = await (await chamar('GET', '', ana)).json();
  assert.deepEqual(listaDaAna.map((item) => item.id), [daAna]);
  assert.equal((await (await chamar('GET', '', bruno)).json()).length, 2);
  assert.equal((await (await chamar('GET', '', coordenador)).json()).length, 4);
});

test('REGRA 3: voluntário lê a própria distribuição, mas a de outro responde 403', async () => {
  const propria = await chamar('GET', `/${daAna}`, ana);
  assert.equal(propria.status, 200);
  assert.equal((await propria.json()).registrado_por, 'ana');
  assert.equal((await chamar('GET', `/${daAna}`, bruno)).status, 403);
  assert.equal((await chamar('GET', `/${daAna}`, coordenador)).status, 200);
});

test('id inexistente responde 404 e id malformado responde 400', async () => {
  assert.equal((await chamar('GET', '/9999', ana)).status, 404);
  assert.equal((await chamar('GET', '/1abc', ana)).status, 400);
  assert.equal((await chamar('DELETE', '/9999', ana)).status, 404);
});

test('REGRA 3: voluntário não cancela a distribuição de outro (403) e nada muda', async () => {
  const antes = saldoDoFeijao();
  assert.equal((await chamar('DELETE', `/${daAna}`, bruno)).status, 403);
  assert.equal(saldoDoFeijao(), antes);
  assert.equal((await chamar('GET', `/${daAna}`, ana)).status, 200);
});

test('cancelar a própria distribuição responde 204, devolve o estoque e libera a vaga do mês', async () => {
  const antes = saldoDoFeijao();
  const resposta = await chamar('DELETE', `/${daAna}`, ana);
  assert.equal(resposta.status, 204);
  assert.equal(await resposta.text(), '');
  assert.equal(saldoDoFeijao(), antes + 5);
  assert.equal((await chamar('GET', `/${daAna}`, ana)).status, 404);

  // Com o cancelamento a família volta a ter 1 no mês: cabe mais uma.
  const nova = await chamar('POST', '', ana, { familiaId, alimentoId: feijaoId, quantidade: 1 });
  assert.equal(nova.status, 201);
  // O coordenador pode cancelar a de qualquer pessoa.
  assert.equal((await chamar('DELETE', `/${(await nova.json()).id}`, coordenador)).status, 204);
});
