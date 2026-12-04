/**
 * Testes do cadastro: caminho feliz, validação (400), e-mail repetido (409)
 * e as decisões de segurança (hash, papel fixo, hash fora da resposta).
 */

// Banco em memória, definido antes de carregar a aplicação: a conexão é
// aberta na primeira consulta e lê esta variável.
process.env.BANCO_ARQUIVO = ':memory:';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { criarApp } = require('../src/app');
const { obterBanco } = require('../src/banco/conexao');

let servidor;
let base;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

/** Envia um cadastro e devolve a resposta do fetch. */
function cadastrar(corpo) {
  return fetch(`${base}/api/auth/cadastro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

const VALIDO = { nome: 'Ana Souza', email: 'ana@exemplo.com', senha: 'segredo-forte' };

test('cadastro válido responde 201 sem devolver senha nem hash', async () => {
  const resposta = await cadastrar(VALIDO);
  assert.equal(resposta.status, 201);
  const corpo = await resposta.json();
  assert.deepEqual(Object.keys(corpo).sort(), ['email', 'id', 'nome', 'papel']);
  assert.equal(corpo.email, 'ana@exemplo.com');
  assert.equal(corpo.papel, 'voluntario');
});

test('a senha é gravada em hash do bcrypt', () => {
  const { senha_hash: hash } = obterBanco()
    .prepare('SELECT senha_hash FROM usuarios WHERE email = ?')
    .get(VALIDO.email);
  assert.notEqual(hash, VALIDO.senha);
  assert.ok(bcrypt.compareSync(VALIDO.senha, hash));
});

test('e-mail repetido responde 409, mesmo com maiúsculas e espaços', async () => {
  const resposta = await cadastrar({ ...VALIDO, email: '  ANA@Exemplo.com ' });
  assert.equal(resposta.status, 409);
  assert.equal((await resposta.json()).erro, 'Já existe um cadastro com este e-mail.');
});

test('papel enviado no corpo é ignorado: ninguém se cadastra coordenador', async () => {
  const resposta = await cadastrar({ ...VALIDO, email: 'esperto@exemplo.com', papel: 'coordenador' });
  assert.equal(resposta.status, 201);
  assert.equal((await resposta.json()).papel, 'voluntario');
});

const INVALIDOS = [
  ['corpo vazio', {}],
  ['nome que não é texto', { ...VALIDO, email: 'a@b.com', nome: 123 }],
  ['nome curto', { ...VALIDO, email: 'a@b.com', nome: ' A ' }],
  ['e-mail sem arroba', { ...VALIDO, email: 'ana.exemplo.com' }],
  ['senha curta', { ...VALIDO, email: 'a@b.com', senha: '1234567' }],
  ['senha acima de 72 bytes', { ...VALIDO, email: 'a@b.com', senha: 'x'.repeat(73) }],
];

INVALIDOS.forEach(([caso, corpo]) => {
  test(`entrada inválida responde 400: ${caso}`, async () => {
    const resposta = await cadastrar(corpo);
    assert.equal(resposta.status, 400);
    assert.equal(typeof (await resposta.json()).erro, 'string');
  });
});

test('requisição sem corpo JSON responde 400, não 500', async () => {
  const resposta = await fetch(`${base}/api/auth/cadastro`, { method: 'POST' });
  assert.equal(resposta.status, 400);
});
