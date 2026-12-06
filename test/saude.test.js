/**
 * Testes da rota de saúde e do tratamento centralizado de erros.
 * Sobem a aplicação em uma porta livre e fazem requisições reais com fetch.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');

let servidor;
let base;

before(async () => {
  // Porta 0 pede ao sistema uma porta livre, sem colidir com o servidor real.
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

test('GET /api/saude responde 200 com status ok', async () => {
  const resposta = await fetch(`${base}/api/saude`);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { status: 'ok' });
});

test('rota inexistente da API responde 404 em JSON', async () => {
  const resposta = await fetch(`${base}/api/nao-existe`);
  assert.equal(resposta.status, 404);
  assert.deepEqual(await resposta.json(), { erro: 'Rota não encontrada.' });
});

test('JSON malformado responde 400 sem expor detalhe interno', async () => {
  const resposta = await fetch(`${base}/api/saude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ quebrado',
  });
  assert.equal(resposta.status, 400);
  const corpo = await resposta.json();
  assert.equal(corpo.erro, 'O corpo da requisição não é um JSON válido.');
});

test('corpo acima de 10 kB responde 413, e não 500', async () => {
  const resposta = await fetch(`${base}/api/saude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texto: 'a'.repeat(20000) }),
  });
  assert.equal(resposta.status, 413);
  assert.deepEqual(await resposta.json(), { erro: 'O corpo da requisição passa do tamanho permitido.' });
});

test('charset que o servidor não lê responde 415, e não 500', async () => {
  const resposta = await fetch(`${base}/api/saude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=latin1' },
    body: '{"a":1}',
  });
  assert.equal(resposta.status, 415);
  // Texto fixo: a mensagem da biblioteca não chega ao cliente.
  assert.deepEqual(await resposta.json(), { erro: 'A requisição não pôde ser lida pelo servidor.' });
});

test('corpo marcado como gzip, mas corrompido, responde 400, e não 500', async () => {
  const resposta = await fetch(`${base}/api/saude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
    body: 'isto não é gzip',
  });
  assert.equal(resposta.status, 400);
  assert.deepEqual(await resposta.json(), { erro: 'A requisição não pôde ser lida pelo servidor.' });
});
