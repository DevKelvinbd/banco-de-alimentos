/**
 * Testes da regra principal: não se distribui mais do que há em estoque.
 * Cobrem a baixa no saldo, a recusa com 409 sem gravar nada, a segunda
 * barreira (CHECK do banco) e as recusas de entrada (400, 401, 404).
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');
const { emitirToken } = require('../src/servicos/auth');
const { obterBanco, emTransacao } = require('../src/banco/conexao');
const dadosDistribuicoes = require('../src/dados/distribuicoes');
const dadosAlimentos = require('../src/dados/alimentos');

const SALDO_INICIAL = 10;

let servidor;
let base;
let voluntario;
let voluntarioId;
let arrozId;
let familiaId;

/** Lê o saldo atual do arroz direto no banco. */
function saldoDoArroz() {
  return obterBanco().prepare('SELECT quantidade FROM alimentos WHERE id = ?').get(arrozId).quantidade;
}

/** Conta as distribuições gravadas. */
function totalDeDistribuicoes() {
  return obterBanco().prepare('SELECT COUNT(*) AS total FROM distribuicoes').get().total;
}

before(async () => {
  // A distribuição tem chave estrangeira para usuário, família e alimento.
  const banco = obterBanco();
  const inserir = (sql, ...valores) => Number(banco.prepare(sql).run(...valores).lastInsertRowid);
  voluntarioId = inserir(
    'INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)',
    'Vitor Voluntário', 'vitor@exemplo.com', 'hash', 'voluntario',
  );
  arrozId = inserir(
    'INSERT INTO alimentos (nome, categoria, unidade, quantidade) VALUES (?, ?, ?, ?)',
    'Arroz', 'Grãos', 'kg', SALDO_INICIAL,
  );
  familiaId = inserir('INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)', 'Maria Silva', 'Centro', 4);
  voluntario = emitirToken({ id: voluntarioId, papel: 'voluntario' });

  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/distribuicoes`;
});

after(() => servidor.close());

/** Envia uma distribuição com o token informado. */
function distribuir(corpo, token = voluntario) {
  return fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(corpo),
  });
}

test('distribuição dentro do estoque responde 201 e baixa o saldo', async () => {
  const resposta = await distribuir({ familiaId, alimentoId: arrozId, quantidade: 4 });
  assert.equal(resposta.status, 201);
  const corpo = await resposta.json();
  assert.equal(corpo.quantidade, 4);
  assert.equal(corpo.familia, 'Maria Silva');
  assert.equal(corpo.alimento, 'Arroz');
  assert.equal(corpo.registrado_por, 'Vitor Voluntário');
  assert.equal(saldoDoArroz(), 6);
});

test('REGRA 1: pedido acima do estoque responde 409 e nada é gravado', async () => {
  const resposta = await distribuir({ familiaId, alimentoId: arrozId, quantidade: 7 });
  assert.equal(resposta.status, 409);
  assert.match((await resposta.json()).erro, /Estoque insuficiente de Arroz: há 6 kg, pedido de 7/);
  assert.equal(saldoDoArroz(), 6);
  assert.equal(totalDeDistribuicoes(), 1);
});

test('pedido igual ao estoque é aceito e zera o saldo', async () => {
  const resposta = await distribuir({ familiaId, alimentoId: arrozId, quantidade: 6 });
  assert.equal(resposta.status, 201);
  assert.equal(saldoDoArroz(), 0);
});

test('com o estoque zerado, até 1 unidade é recusada (409)', async () => {
  const resposta = await distribuir({ familiaId, alimentoId: arrozId, quantidade: 1 });
  assert.equal(resposta.status, 409);
  assert.equal(totalDeDistribuicoes(), 2);
});

test('segunda barreira: o CHECK do banco recusa a baixa e a transação desfaz a distribuição', () => {
  // Simula a conferência do serviço falhando: grava e baixa direto pela
  // camada de dados, com o estoque em 0.
  assert.throws(
    () =>
      emTransacao(() => {
        dadosDistribuicoes.inserir({ familiaId, alimentoId: arrozId, quantidade: 3, usuarioId: voluntarioId });
        dadosAlimentos.baixarSaldo(arrozId, 3);
      }),
    { code: 'SQLITE_CONSTRAINT_CHECK' },
  );
  assert.equal(saldoDoArroz(), 0);
  assert.equal(totalDeDistribuicoes(), 2);
});

test('quem registrou vem do token: usuarioId no corpo é ignorado', async () => {
  obterBanco().prepare('UPDATE alimentos SET quantidade = 5 WHERE id = ?').run(arrozId);
  // Outra família: a Maria Silva já recebeu as 2 distribuições do mês (regra 2).
  const outraFamiliaId = Number(
    obterBanco()
      .prepare('INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)')
      .run('José Souza', 'Aldeota', 3).lastInsertRowid,
  );
  const resposta = await distribuir({ familiaId: outraFamiliaId, alimentoId: arrozId, quantidade: 1, usuarioId: 999 });
  assert.equal(resposta.status, 201);
  assert.equal((await resposta.json()).registrado_por_id, voluntarioId);
});

test('família ou alimento inexistente responde 404 e não mexe no saldo', async () => {
  const antes = saldoDoArroz();
  assert.equal((await distribuir({ familiaId: 999, alimentoId: arrozId, quantidade: 1 })).status, 404);
  assert.equal((await distribuir({ familiaId, alimentoId: 999, quantidade: 1 })).status, 404);
  assert.equal(saldoDoArroz(), antes);
});

test('sem token responde 401', async () => {
  assert.equal((await distribuir({ familiaId, alimentoId: arrozId, quantidade: 1 }, null)).status, 401);
});

const INVALIDOS = [
  ['corpo vazio', {}],
  ['familiaId em texto', { familiaId: '1', alimentoId: 1, quantidade: 1 }],
  ['alimentoId negativo', { familiaId: 1, alimentoId: -1, quantidade: 1 }],
  ['quantidade zero', { familiaId: 1, alimentoId: 1, quantidade: 0 }],
  ['quantidade negativa', { familiaId: 1, alimentoId: 1, quantidade: -5 }],
  ['quantidade fracionada', { familiaId: 1, alimentoId: 1, quantidade: 0.5 }],
  ['quantidade em texto', { familiaId: 1, alimentoId: 1, quantidade: '2' }],
];

INVALIDOS.forEach(([caso, corpo]) => {
  test(`entrada inválida responde 400: ${caso}`, async () => {
    const resposta = await distribuir(corpo);
    assert.equal(resposta.status, 400);
    assert.equal(typeof (await resposta.json()).erro, 'string');
  });
});
