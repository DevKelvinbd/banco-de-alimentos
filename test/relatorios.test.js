/**
 * Testes dos relatórios: totais por alimento (sem inflar no JOIN), atendimento
 * por família no mês e as recusas (400 mês inválido, 401 sem token, 403 voluntário).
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
let coordenador;
let voluntario;

before(async () => {
  const banco = obterBanco();
  const inserir = (sql, ...valores) => Number(banco.prepare(sql).run(...valores).lastInsertRowid);

  const usuario = 'INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)';
  const coordenadorId = inserir(usuario, 'Clara', 'clara@exemplo.com', 'hash', 'coordenador');
  const voluntarioId = inserir(usuario, 'Vitor', 'vitor@exemplo.com', 'hash', 'voluntario');
  coordenador = emitirToken({ id: coordenadorId, papel: 'coordenador' });
  voluntario = emitirToken({ id: voluntarioId, papel: 'voluntario' });

  const alimento = 'INSERT INTO alimentos (nome, categoria, unidade, quantidade) VALUES (?, ?, ?, ?)';
  const arroz = inserir(alimento, 'Arroz', 'Grãos', 'kg', 35);
  const feijao = inserir(alimento, 'Feijão', 'Grãos', 'kg', 8);
  inserir(alimento, 'Óleo', 'Mercearia', 'litro', 0);

  const familia = 'INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)';
  const ana = inserir(familia, 'Ana', 'Centro', 4);
  const bruno = inserir(familia, 'Bruno', 'Vila Nova', 2);
  inserir(familia, 'Carla', 'Centro', 3);

  // Arroz: duas entradas (30 + 20) e três saídas (5 + 4 + 6). Se a consulta
  // juntasse as tabelas sem agregar antes, 50 viraria 150 e 15 viraria 30.
  const entrada = 'INSERT INTO entradas (alimento_id, quantidade, registrado_por) VALUES (?, ?, ?)';
  inserir(entrada, arroz, 30, voluntarioId);
  inserir(entrada, arroz, 20, voluntarioId);
  inserir(entrada, feijao, 10, voluntarioId);

  const saida =
    'INSERT INTO distribuicoes (familia_id, alimento_id, quantidade, registrado_por, registrado_em) VALUES (?, ?, ?, ?, ?)';
  inserir(saida, ana, arroz, 5, voluntarioId, '2026-11-10 14:00:00');
  inserir(saida, ana, feijao, 2, voluntarioId, '2026-11-10 14:05:00');
  inserir(saida, ana, arroz, 4, voluntarioId, '2026-11-25 09:00:00');
  inserir(saida, bruno, arroz, 6, voluntarioId, '2026-11-30 23:59:59');
  // Fora de novembro: não pode entrar na conta do mês.
  inserir(saida, bruno, arroz, 1, voluntarioId, '2026-12-01 00:00:00');

  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/relatorios`;
});

after(() => servidor.close());

/** Chama uma rota de relatório com o token, se houver. */
function chamar(caminho, token) {
  return fetch(`${base}${caminho}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}

test('estoque: soma entradas e saídas por alimento sem inflar os totais', async () => {
  const resposta = await chamar('/estoque', coordenador);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), [
    { id: 1, nome: 'Arroz', categoria: 'Grãos', unidade: 'kg', saldo: 35, total_entradas: 50, total_distribuido: 16 },
    { id: 2, nome: 'Feijão', categoria: 'Grãos', unidade: 'kg', saldo: 8, total_entradas: 10, total_distribuido: 2 },
    { id: 3, nome: 'Óleo', categoria: 'Mercearia', unidade: 'litro', saldo: 0, total_entradas: 0, total_distribuido: 0 },
  ]);
});

test('familias: conta as distribuições do mês pedido, da mais atendida para a menos', async () => {
  const resposta = await chamar('/familias?mes=2026-11', coordenador);
  assert.equal(resposta.status, 200);
  const corpo = await resposta.json();
  assert.equal(corpo.mes, '2026-11');
  assert.deepEqual(
    corpo.familias.map((f) => [f.responsavel, f.distribuicoes, f.alimentos_distintos]),
    [
      ['Ana', 3, 2],
      ['Bruno', 1, 1],
      // Sem atendimento no mês: aparece com zero, não some da lista.
      ['Carla', 0, 0],
    ],
  );
});

test('familias: a distribuição de 1º de dezembro só conta em dezembro', async () => {
  const corpo = await (await chamar('/familias?mes=2026-12', coordenador)).json();
  const bruno = corpo.familias.find((f) => f.responsavel === 'Bruno');
  assert.equal(bruno.distribuicoes, 1);
  assert.equal(corpo.familias.find((f) => f.responsavel === 'Ana').distribuicoes, 0);
});

test('familias: sem ?mes usa o mês corrente', async () => {
  const resposta = await chamar('/familias', coordenador);
  assert.equal(resposta.status, 200);
  const corpo = await resposta.json();
  assert.equal(corpo.mes, new Date().toISOString().slice(0, 7));
  assert.equal(corpo.familias.length, 3);
});

const MESES_INVALIDOS = ['2026-13', '2026-00', '2026-1', '11-2026', 'novembro', '', "2026-11' OR '1'='1"];

MESES_INVALIDOS.forEach((mes) => {
  test(`familias: mês inválido responde 400: "${mes}"`, async () => {
    const resposta = await chamar(`/familias?mes=${encodeURIComponent(mes)}`, coordenador);
    assert.equal(resposta.status, 400);
    assert.equal(typeof (await resposta.json()).erro, 'string');
  });
});

test('familias: ?mes repetido na URL responde 400', async () => {
  assert.equal((await chamar('/familias?mes=2026-11&mes=2026-12', coordenador)).status, 400);
});

test('voluntário recebe 403 nos dois relatórios', async () => {
  assert.equal((await chamar('/estoque', voluntario)).status, 403);
  assert.equal((await chamar('/familias', voluntario)).status, 403);
});

test('sem token responde 401 nos dois relatórios', async () => {
  assert.equal((await chamar('/estoque')).status, 401);
  assert.equal((await chamar('/familias')).status, 401);
});
