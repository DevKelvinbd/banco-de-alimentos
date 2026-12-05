/**
 * Testes de que o Express serve o front end: páginas, script e estilo, sem
 * script dentro do HTML (a CSP do helmet bloquearia) e sem atrapalhar a API.
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarApp } = require('../src/app');

let servidor;
let base;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

const PAGINAS = ['/', '/cadastro.html', '/inicio.html'];

PAGINAS.forEach((pagina) => {
  test(`a página ${pagina} é servida como HTML, sem script embutido`, async () => {
    const resposta = await fetch(`${base}${pagina}`);
    assert.equal(resposta.status, 200);
    assert.match(resposta.headers.get('content-type'), /text\/html/);
    const html = await resposta.text();
    // Todo <script> precisa ter src: a CSP só executa arquivo do próprio servidor.
    assert.equal(/<script(?![^>]*\ssrc=)/.test(html), false);
    assert.equal(/\son\w+=/.test(html), false);
  });
});

test('script e estilo são servidos com o tipo certo', async () => {
  const script = await fetch(`${base}/js/api.js`);
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /javascript/);
  const estilo = await fetch(`${base}/css/estilo.css`);
  assert.equal(estilo.status, 200);
  assert.match(estilo.headers.get('content-type'), /text\/css/);
});

test('os scripts do front não usam innerHTML', async () => {
  for (const arquivo of ['api.js', 'login.js', 'cadastro.js', 'inicio.js']) {
    const codigo = await (await fetch(`${base}/js/${arquivo}`)).text();
    assert.equal(/\.innerHTML\s*=/.test(codigo), false, arquivo);
  }
});

test('rota inexistente da API continua respondendo 404 em JSON', async () => {
  const resposta = await fetch(`${base}/api/nao-existe`);
  assert.equal(resposta.status, 404);
  assert.equal(typeof (await resposta.json()).erro, 'string');
});
