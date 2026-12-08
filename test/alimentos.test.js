/**
 * Testes de alimentos (listar, ler e criar): caminho feliz de cada rota e as
 * recusas (400 entrada inválida, 401 sem token, 403 voluntário, 404
 * inexistente, 409 nome repetido).
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');
const { emitirToken } = require('../src/servicos/auth');

const ARROZ = { nome: 'Arroz', categoria: 'Grãos', unidade: 'kg' };

let servidor;
let base;
let coordenador;
let voluntario;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/alimentos`;
  coordenador = emitirToken({ id: 1, papel: 'coordenador' });
  voluntario = emitirToken({ id: 2, papel: 'voluntario' });
});

after(() => servidor.close());

/** Chama a API de alimentos com o token e, se houver, o corpo em JSON. */
function chamar(metodo, caminho, token, corpo) {
  return fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
}

test('coordenador cria alimento: 201, saldo 0 e quantidade do corpo ignorada', async () => {
  const resposta = await chamar('POST', '', coordenador, { ...ARROZ, nome: '  Arroz ', quantidade: 500 });
  assert.equal(resposta.status, 201);
  assert.deepEqual(await resposta.json(), { id: 1, ...ARROZ, quantidade: 0 });
});

test('voluntário lista e lê um alimento (200)', async () => {
  const lista = await chamar('GET', '', voluntario);
  assert.equal(lista.status, 200);
  assert.deepEqual(await lista.json(), [{ id: 1, ...ARROZ, quantidade: 0 }]);

  const um = await chamar('GET', '/1', voluntario);
  assert.equal(um.status, 200);
  assert.equal((await um.json()).nome, 'Arroz');
});

test('sem token responde 401 em todas as rotas', async () => {
  for (const [metodo, caminho] of [['GET', ''], ['GET', '/1'], ['POST', '']]) {
    // O fetch não aceita corpo em GET; no POST o corpo válido mostra que a
    // recusa vem da falta do token, e não da validação.
    const corpo = metodo === 'POST' ? ARROZ : undefined;
    assert.equal((await chamar(metodo, caminho, undefined, corpo)).status, 401, `${metodo} ${caminho}`);
  }
});

test('voluntário não cria alimento (403) e nada é gravado', async () => {
  assert.equal((await chamar('POST', '', voluntario, { ...ARROZ, nome: 'Feijão' })).status, 403);
  assert.equal((await (await chamar('GET', '', coordenador)).json()).length, 1);
});

[
  ['corpo vazio', {}],
  ['nome que não é texto', { ...ARROZ, nome: 123 }],
  ['nome curto demais', { ...ARROZ, nome: ' a ' }],
  ['categoria longa demais', { ...ARROZ, categoria: 'x'.repeat(61) }],
  ['unidade fora da lista', { ...ARROZ, unidade: 'tonelada' }],
].forEach(([caso, corpo]) => {
  test(`alimento inválido responde 400 ao criar: ${caso}`, async () => {
    assert.equal((await chamar('POST', '', coordenador, corpo)).status, 400);
  });
});

test('id inválido responde 400 e id inexistente responde 404', async () => {
  for (const id of ['abc', '0', '-1', '1.5', '1abc']) {
    assert.equal((await chamar('GET', `/${id}`, coordenador)).status, 400, id);
  }
  assert.equal((await chamar('GET', '/999', coordenador)).status, 404);
});

test('id com % mal codificado na URL responde 400, e não 500', async () => {
  // O fetch envia o caminho como está; quem recusa é o roteador do Express.
  for (const id of ['%ZZ', '%E0%A4%A']) {
    const resposta = await chamar('GET', `/${id}`, voluntario);
    assert.equal(resposta.status, 400, `id ${id}`);
    assert.deepEqual(await resposta.json(), { erro: 'O endereço da requisição tem um trecho mal codificado.' });
  }
});

test('nome repetido responde 409, mesmo mudando maiúsculas', async () => {
  const resposta = await chamar('POST', '', coordenador, { ...ARROZ, nome: 'ARROZ' });
  assert.equal(resposta.status, 409);
  assert.equal((await resposta.json()).erro, 'Já existe um alimento com este nome.');
});

test('nome repetido com acento responde 409 (Feijão e FEIJÃO são o mesmo)', async () => {
  const feijao = { nome: 'Feijão', categoria: 'Grãos', unidade: 'kg' };
  assert.equal((await chamar('POST', '', coordenador, feijao)).status, 201);
  assert.equal((await chamar('POST', '', coordenador, { ...feijao, nome: 'FEIJÃO' })).status, 409);
});
