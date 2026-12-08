/**
 * Testes das defesas extras: cabeçalhos do helmet, CORS só para a origem
 * configurada e limite de tentativas de login (429).
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';
process.env.CORS_ORIGEM = 'http://localhost:5173';
// Teto baixo para o teste chegar ao bloqueio com poucas chamadas.
process.env.LOGIN_MAX_TENTATIVAS = '3';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');

const ANA = { nome: 'Ana Souza', email: 'ana@exemplo.com', senha: 'segredo-forte' };

let servidor;
let base;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}`;
  await enviar('/api/auth/cadastro', ANA);
});

after(() => servidor.close());

/** Faz um POST com corpo JSON. */
function enviar(caminho, corpo) {
  return fetch(`${base}${caminho}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

test('helmet: a resposta traz os cabeçalhos de segurança e não anuncia o Express', async () => {
  const resposta = await fetch(`${base}/api/saude`);
  assert.equal(resposta.headers.get('x-content-type-options'), 'nosniff');
  assert.match(resposta.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(resposta.headers.get('x-powered-by'), null);
});

test('CORS: a origem configurada é a única autorizada, nunca "*"', async () => {
  const resposta = await fetch(`${base}/api/saude`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(resposta.headers.get('access-control-allow-origin'), 'http://localhost:5173');
});

test('CORS: outra origem não é autorizada', async () => {
  const resposta = await fetch(`${base}/api/saude`, { headers: { Origin: 'http://site-malicioso.example' } });
  // O cabeçalho continua apontando só para a origem configurada: o navegador
  // do outro site compara, vê que não é ele e bloqueia a leitura da resposta.
  assert.notEqual(resposta.headers.get('access-control-allow-origin'), 'http://site-malicioso.example');
  assert.notEqual(resposta.headers.get('access-control-allow-origin'), '*');
});

test('login certo não gasta tentativa', async () => {
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await enviar('/api/auth/login', ANA)).status, 200);
  }
});

test('depois de 3 senhas erradas o login responde 429, mesmo com a senha certa', async () => {
  const errada = { email: ANA.email, senha: 'senha-errada' };
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await enviar('/api/auth/login', errada)).status, 401);
  }

  const bloqueada = await enviar('/api/auth/login', errada);
  assert.equal(bloqueada.status, 429);
  assert.equal(typeof (await bloqueada.json()).erro, 'string');

  assert.equal((await enviar('/api/auth/login', ANA)).status, 429);
});

test('o limite vale só para o login: as outras rotas seguem respondendo', async () => {
  assert.equal((await fetch(`${base}/api/saude`)).status, 200);
});
