/**
 * Testes de alimentos (alterar e apagar): caminho feliz de cada rota e as
 * recusas (400 entrada inválida, 401 sem token, 403 voluntário, 404
 * inexistente, 409 nome de outro alimento ou alimento com movimento).
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');
const { obterBanco } = require('../src/banco/conexao');
const { emitirToken } = require('../src/servicos/auth');

const ARROZ = { nome: 'Arroz', categoria: 'Grãos', unidade: 'kg' };
const LEITE = { nome: 'Leite', categoria: 'Laticínios', unidade: 'litro' };

let servidor;
let base;
let coordenador;
let voluntario;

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

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/alimentos`;
  coordenador = emitirToken({ id: 1, papel: 'coordenador' });
  voluntario = emitirToken({ id: 2, papel: 'voluntario' });
  // Arroz fica com id 1 e Leite com id 2.
  await chamar('POST', '', coordenador, ARROZ);
  await chamar('POST', '', coordenador, LEITE);
});

after(() => servidor.close());

test('coordenador altera alimento: 200, dados novos e saldo intacto', async () => {
  const novo = { nome: 'Arroz integral', categoria: 'Cereais', unidade: 'pacote' };
  const resposta = await chamar('PUT', '/1', coordenador, { ...novo, quantidade: 99 });
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { id: 1, ...novo, quantidade: 0 });
  assert.deepEqual(await (await chamar('GET', '/1', coordenador)).json(), { id: 1, ...novo, quantidade: 0 });
});

test('alterar mantendo o próprio nome, só com outras maiúsculas, é aceito (200)', async () => {
  const resposta = await chamar('PUT', '/2', coordenador, { ...LEITE, nome: 'LEITE' });
  assert.equal(resposta.status, 200);
  assert.equal((await resposta.json()).nome, 'LEITE');
});

test('alterar para o nome de outro alimento responde 409', async () => {
  const resposta = await chamar('PUT', '/1', coordenador, { ...ARROZ, nome: 'leite' });
  assert.equal(resposta.status, 409);
  assert.equal((await (await chamar('GET', '/1', coordenador)).json()).nome, 'Arroz integral');
});

test('alterar e apagar: 401 sem token e 403 para voluntário', async () => {
  for (const [metodo, corpo] of [['PUT', ARROZ], ['DELETE', undefined]]) {
    assert.equal((await chamar(metodo, '/1', undefined, corpo)).status, 401, metodo);
    assert.equal((await chamar(metodo, '/1', voluntario, corpo)).status, 403, metodo);
  }
  assert.equal((await chamar('GET', '/1', coordenador)).status, 200);
});

test('alterar e apagar: 400 com id inválido e 404 com id inexistente', async () => {
  for (const [metodo, corpo] of [['PUT', ARROZ], ['DELETE', undefined]]) {
    assert.equal((await chamar(metodo, '/abc', coordenador, corpo)).status, 400, metodo);
    assert.equal((await chamar(metodo, '/999', coordenador, corpo)).status, 404, metodo);
  }
});

test('alterar com corpo inválido responde 400', async () => {
  for (const corpo of [{}, { ...ARROZ, nome: 'a' }, { ...ARROZ, unidade: 'tonelada' }]) {
    assert.equal((await chamar('PUT', '/1', coordenador, corpo)).status, 400);
  }
});

test('alimento com entrada registrada não é apagado (409)', async () => {
  // A rota de entradas ainda não existe: o movimento é gravado direto no banco.
  const banco = obterBanco();
  const usuario = banco
    .prepare("INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES ('Ana', 'ana@teste.dev', 'hash', 'voluntario')")
    .run().lastInsertRowid;
  banco.prepare('INSERT INTO entradas (alimento_id, quantidade, registrado_por) VALUES (1, 10, ?)').run(usuario);

  const resposta = await chamar('DELETE', '/1', coordenador);
  assert.equal(resposta.status, 409);
  assert.equal((await chamar('GET', '/1', coordenador)).status, 200);
});

test('coordenador apaga alimento sem movimento: 204 sem corpo, depois 404', async () => {
  const resposta = await chamar('DELETE', '/2', coordenador);
  assert.equal(resposta.status, 204);
  assert.equal(await resposta.text(), '');
  assert.equal((await chamar('GET', '/2', coordenador)).status, 404);
});
