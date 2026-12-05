/**
 * Testes de famílias (listar, ler e criar): caminho feliz de cada rota e as
 * recusas (400 entrada inválida, 401 sem token, 404 inexistente, 409 repetida).
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');
const { emitirToken } = require('../src/servicos/auth');

const SILVA = { responsavel: 'Maria Silva', bairro: 'Centro', integrantes: 4 };

let servidor;
let base;
let voluntario;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}/api/familias`;
  voluntario = emitirToken({ id: 2, papel: 'voluntario' });
});

after(() => servidor.close());

/** Chama a API de famílias com o token e, se houver, o corpo em JSON. */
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

test('lista vazia responde 200 com []', async () => {
  const resposta = await chamar('GET', '', voluntario);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), []);
});

test('voluntário cadastra família: 201 com os campos limpos', async () => {
  const resposta = await chamar('POST', '', voluntario, { ...SILVA, responsavel: '  Maria Silva ' });
  assert.equal(resposta.status, 201);
  const corpo = await resposta.json();
  assert.equal(typeof corpo.criado_em, 'string');
  delete corpo.criado_em;
  assert.deepEqual(corpo, { id: 1, ...SILVA });
});

test('lista e leitura devolvem a família cadastrada (200)', async () => {
  const lista = await (await chamar('GET', '', voluntario)).json();
  assert.equal(lista.length, 1);
  assert.equal(lista[0].responsavel, 'Maria Silva');

  const uma = await chamar('GET', '/1', voluntario);
  assert.equal(uma.status, 200);
  assert.equal((await uma.json()).bairro, 'Centro');
});

test('mesma família no mesmo bairro responde 409, mesmo com outra caixa', async () => {
  const resposta = await chamar('POST', '', voluntario, { ...SILVA, responsavel: 'MARIA SILVA', bairro: 'centro' });
  assert.equal(resposta.status, 409);
  assert.equal((await (await chamar('GET', '', voluntario)).json()).length, 1);
});

test('família repetida com acento e outra caixa também responde 409', async () => {
  const jose = { responsavel: 'José Conceição', bairro: 'São João', integrantes: 3 };
  assert.equal((await chamar('POST', '', voluntario, jose)).status, 201);
  const repetida = await chamar('POST', '', voluntario, { ...jose, responsavel: 'JOSÉ CONCEIÇÃO', bairro: 'SÃO JOÃO' });
  assert.equal(repetida.status, 409);
});

test('mesmo responsável em outro bairro é aceito (201)', async () => {
  const resposta = await chamar('POST', '', voluntario, { ...SILVA, bairro: 'Campo Novo' });
  assert.equal(resposta.status, 201);
});

test('sem token responde 401 em todas as rotas', async () => {
  for (const [metodo, caminho] of [['GET', ''], ['GET', '/1'], ['POST', '']]) {
    const corpo = metodo === 'POST' ? SILVA : undefined;
    assert.equal((await chamar(metodo, caminho, undefined, corpo)).status, 401, `${metodo} ${caminho}`);
  }
});

test('família inexistente responde 404 e id inválido responde 400', async () => {
  assert.equal((await chamar('GET', '/999', voluntario)).status, 404);
  assert.equal((await chamar('GET', '/abc', voluntario)).status, 400);
});

const INVALIDOS = [
  ['responsável que não é texto', { ...SILVA, responsavel: 7 }],
  ['bairro curto', { ...SILVA, bairro: ' A ' }],
  ['integrantes em texto', { ...SILVA, integrantes: '4' }],
  ['integrantes zero', { ...SILVA, integrantes: 0 }],
  ['integrantes fracionado', { ...SILVA, integrantes: 2.5 }],
  ['integrantes acima do teto', { ...SILVA, integrantes: 31 }],
];

INVALIDOS.forEach(([caso, corpo]) => {
  test(`entrada inválida responde 400: ${caso}`, async () => {
    const resposta = await chamar('POST', '', voluntario, corpo);
    assert.equal(resposta.status, 400);
    assert.equal(typeof (await resposta.json()).erro, 'string');
  });
});
