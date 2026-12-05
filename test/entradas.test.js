/**
 * Testes de entradas: registro somando ao estoque, listagem com JOIN e as
 * recusas (400 entrada inválida, 401 sem token, 404 alimento inexistente).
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
let voluntario;
let voluntarioId;
let arrozId;

/** Lê o saldo atual do arroz direto no banco. */
function saldoDoArroz() {
  return obterBanco().prepare('SELECT quantidade FROM alimentos WHERE id = ?').get(arrozId).quantidade;
}

before(async () => {
  // A entrada tem chave estrangeira para usuário e alimento: os dois
  // precisam existir de verdade no banco.
  const banco = obterBanco();
  voluntarioId = Number(
    banco
      .prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)')
      .run('Vitor Voluntário', 'vitor@exemplo.com', 'hash', 'voluntario').lastInsertRowid,
  );
  arrozId = Number(
    banco.prepare('INSERT INTO alimentos (nome, categoria, unidade) VALUES (?, ?, ?)').run('Arroz', 'Grãos', 'kg')
      .lastInsertRowid,
  );
  voluntario = emitirToken({ id: voluntarioId, papel: 'voluntario' });

  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/entradas`;
});

after(() => servidor.close());

/** Chama a API de entradas com o token e, se houver, o corpo em JSON. */
function chamar(metodo, token, corpo) {
  return fetch(base, {
    method: metodo,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
}

test('sem entradas, a lista responde 200 com []', async () => {
  const resposta = await chamar('GET', voluntario);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), []);
});

test('registrar entrada responde 201 e soma ao estoque', async () => {
  const resposta = await chamar('POST', voluntario, { alimentoId: arrozId, quantidade: 30, doador: '  Mercadinho ' });
  assert.equal(resposta.status, 201);
  const corpo = await resposta.json();
  assert.equal(corpo.quantidade, 30);
  assert.equal(corpo.doador, 'Mercadinho');
  assert.equal(corpo.alimento, 'Arroz');
  assert.equal(corpo.registrado_por, 'Vitor Voluntário');
  assert.equal(saldoDoArroz(), 30);
});

test('entrada sem doador é aceita e acumula no saldo', async () => {
  const resposta = await chamar('POST', voluntario, { alimentoId: arrozId, quantidade: 12 });
  assert.equal(resposta.status, 201);
  assert.equal((await resposta.json()).doador, null);
  assert.equal(saldoDoArroz(), 42);
});

test('quem registrou vem do token: usuarioId no corpo é ignorado', async () => {
  const resposta = await chamar('POST', voluntario, { alimentoId: arrozId, quantidade: 1, usuarioId: 999, registrado_por: 999 });
  assert.equal(resposta.status, 201);
  assert.equal((await resposta.json()).registrado_por, 'Vitor Voluntário');
});

test('a lista traz as entradas da mais recente para a mais antiga, com o nome do alimento', async () => {
  const lista = await (await chamar('GET', voluntario)).json();
  assert.deepEqual(lista.map((entrada) => entrada.quantidade), [1, 12, 30]);
  assert.ok(lista.every((entrada) => entrada.alimento === 'Arroz' && entrada.unidade === 'kg'));
});

test('alimento inexistente responde 404 e nada é gravado', async () => {
  const antes = saldoDoArroz();
  const resposta = await chamar('POST', voluntario, { alimentoId: 999, quantidade: 5 });
  assert.equal(resposta.status, 404);
  assert.equal(saldoDoArroz(), antes);
  assert.equal(obterBanco().prepare('SELECT COUNT(*) AS total FROM entradas').get().total, 3);
});

test('sem token responde 401 na lista e no registro', async () => {
  assert.equal((await chamar('GET')).status, 401);
  assert.equal((await chamar('POST', undefined, { alimentoId: 1, quantidade: 5 })).status, 401);
});

const INVALIDOS = [
  ['corpo vazio', {}],
  ['alimentoId em texto', { alimentoId: '1', quantidade: 5 }],
  ['quantidade zero', { alimentoId: 1, quantidade: 0 }],
  ['quantidade negativa', { alimentoId: 1, quantidade: -3 }],
  ['quantidade fracionada', { alimentoId: 1, quantidade: 1.5 }],
  ['quantidade acima do teto', { alimentoId: 1, quantidade: 10001 }],
  ['doador que não é texto', { alimentoId: 1, quantidade: 5, doador: 42 }],
  ['doador longo demais', { alimentoId: 1, quantidade: 5, doador: 'x'.repeat(81) }],
];

INVALIDOS.forEach(([caso, corpo]) => {
  test(`entrada inválida responde 400: ${caso}`, async () => {
    const resposta = await chamar('POST', voluntario, corpo);
    assert.equal(resposta.status, 400);
    assert.equal(typeof (await resposta.json()).erro, 'string');
  });
});
