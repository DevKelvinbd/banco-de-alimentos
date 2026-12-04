/**
 * Testes do login e dos middlewares: token emitido (200), credenciais
 * erradas (401), entrada inválida (400), rota protegida sem token ou com
 * token ruim (401) e papel sem permissão (403).
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { criarApp } = require('../src/app');
const { emitirToken } = require('../src/servicos/auth');
const { autenticar, exigirPapel } = require('../src/middlewares/autenticacao');
const { tratarErros } = require('../src/middlewares/erros');

const ANA = { nome: 'Ana Souza', email: 'ana@exemplo.com', senha: 'segredo-forte' };

let servidor;
let base;
let idDaAna;

before(async () => {
  const app = criarApp();
  // Rota só do teste, para exercitar exigirPapel antes de existir uma rota
  // real restrita ao coordenador. O tratador de erros é repetido depois dela.
  app.get('/teste/so-coordenador', autenticar, exigirPapel('coordenador'), (req, res) => {
    res.json({ ok: true });
  });
  app.use(tratarErros);

  servidor = app.listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}`;

  const resposta = await enviar('/api/auth/cadastro', ANA);
  idDaAna = (await resposta.json()).id;
});

after(() => servidor.close());

/** Faz um POST com corpo JSON. */
function enviar(caminho, corpo) {
  return fetch(base + caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

/** Faz um GET enviando (ou não) o cabeçalho Authorization. */
function buscar(caminho, autorizacao) {
  return fetch(base + caminho, { headers: autorizacao ? { Authorization: autorizacao } : {} });
}

test('login válido responde 200 com token e usuário, sem o hash', async () => {
  const resposta = await enviar('/api/auth/login', { email: ' ANA@exemplo.com ', senha: ANA.senha });
  assert.equal(resposta.status, 200);
  const corpo = await resposta.json();
  assert.deepEqual(corpo.usuario, { id: idDaAna, nome: ANA.nome, email: ANA.email, papel: 'voluntario' });

  const dados = jwt.verify(corpo.token, process.env.JWT_SEGREDO);
  assert.equal(dados.sub, String(idDaAna));
  assert.equal(dados.papel, 'voluntario');
  assert.ok(dados.exp > dados.iat, 'o token tem validade');
});

test('senha errada e e-mail desconhecido respondem o mesmo 401', async () => {
  const senhaErrada = await enviar('/api/auth/login', { email: ANA.email, senha: 'outra-senha' });
  const semCadastro = await enviar('/api/auth/login', { email: 'ninguem@exemplo.com', senha: ANA.senha });
  assert.equal(senhaErrada.status, 401);
  assert.equal(semCadastro.status, 401);
  assert.deepEqual(await senhaErrada.json(), await semCadastro.json());
});

[
  ['corpo vazio', {}],
  ['sem senha', { email: ANA.email }],
  ['senha que não é texto', { email: ANA.email, senha: 12345678 }],
  ['e-mail em branco', { email: '   ', senha: ANA.senha }],
].forEach(([caso, corpo]) => {
  test(`login com entrada inválida responde 400: ${caso}`, async () => {
    assert.equal((await enviar('/api/auth/login', corpo)).status, 400);
  });
});

test('GET /api/auth/eu com token válido devolve o usuário do token', async () => {
  const resposta = await buscar('/api/auth/eu', `Bearer ${emitirToken({ id: idDaAna, papel: 'voluntario' })}`);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { id: idDaAna, nome: ANA.nome, email: ANA.email, papel: 'voluntario' });
});

test('rota protegida responde 401 sem token ou com token que não vale', async () => {
  const outroSegredo = jwt.sign({ papel: 'coordenador' }, 'segredo-do-atacante', { subject: '1' });
  const expirado = jwt.sign({ papel: 'voluntario' }, process.env.JWT_SEGREDO, { subject: String(idDaAna), expiresIn: -10 });
  const semAssinatura = jwt.sign({ papel: 'coordenador' }, '', { subject: '1', algorithm: 'none' });
  const usuarioApagado = emitirToken({ id: 9999, papel: 'voluntario' });

  const casos = [undefined, 'Bearer ', 'Bearer nao-e-um-token', `Token ${outroSegredo}`,
    `Bearer ${outroSegredo}`, `Bearer ${expirado}`, `Bearer ${semAssinatura}`, `Bearer ${usuarioApagado}`];
  for (const autorizacao of casos) {
    const resposta = await buscar('/api/auth/eu', autorizacao);
    assert.equal(resposta.status, 401, `deveria recusar: ${autorizacao}`);
    assert.equal(typeof (await resposta.json()).erro, 'string');
  }
});

test('exigirPapel responde 403 ao voluntário e deixa o coordenador passar', async () => {
  const voluntario = await buscar('/teste/so-coordenador', `Bearer ${emitirToken({ id: idDaAna, papel: 'voluntario' })}`);
  assert.equal(voluntario.status, 403);

  const coordenador = await buscar('/teste/so-coordenador', `Bearer ${emitirToken({ id: 1, papel: 'coordenador' })}`);
  assert.equal(coordenador.status, 200);

  assert.equal((await buscar('/teste/so-coordenador')).status, 401);
});
