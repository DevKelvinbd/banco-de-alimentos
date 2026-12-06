/**
 * Testes de que o Express serve o front end: páginas, script e estilo, sem
 * script dentro do HTML (a CSP do helmet bloquearia) e sem atrapalhar a API.
 */

// Definidos antes de carregar a aplicação. O segredo aqui é só de teste.
process.env.BANCO_ARQUIVO = ':memory:';
process.env.JWT_SEGREDO = 'segredo-somente-para-os-testes';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { criarApp } = require('../src/app');

let servidor;
let base;

before(async () => {
  servidor = criarApp().listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

const PASTA_PUBLICA = path.join(__dirname, '..', 'public');

// Lidos da pasta, e não de uma lista fixa: uma tela nova entra na conferência
// sem ninguém precisar lembrar de acrescentá-la aqui.
const PAGINAS = fs
  .readdirSync(PASTA_PUBLICA)
  .filter((arquivo) => arquivo.endsWith('.html'))
  .map((arquivo) => (arquivo === 'index.html' ? '/' : `/${arquivo}`));
const SCRIPTS = fs.readdirSync(path.join(PASTA_PUBLICA, 'js')).filter((arquivo) => arquivo.endsWith('.js'));

PAGINAS.forEach((pagina) => {
  test(`a página ${pagina} é servida como HTML, sem script embutido`, async () => {
    const resposta = await fetch(`${base}${pagina}`);
    assert.equal(resposta.status, 200);
    assert.match(resposta.headers.get('content-type'), /text\/html/);
    const html = await resposta.text();
    // Todo <script> precisa ter src: a CSP só executa arquivo do próprio servidor.
    assert.equal(/<script(?![^>]*\ssrc=)/.test(html), false);
    assert.equal(/\son\w+=/.test(html), false);
    // Estilo também só em arquivo: nada de <style> nem de atributo style no HTML.
    assert.equal(/<style|\sstyle=/.test(html), false);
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
  for (const arquivo of SCRIPTS) {
    const codigo = await (await fetch(`${base}/js/${arquivo}`)).text();
    assert.equal(/\.innerHTML\s*=/.test(codigo), false, arquivo);
  }
});

test('a tela de estoque tem os quatro estados e começa em "carregando"', async () => {
  const html = await (await fetch(`${base}/estoque.html`)).text();
  // Carregando é o único visível ao abrir; erro, vazio e sucesso nascem escondidos.
  assert.match(html, /<p id="carregando"(?![^>]*\shidden)[^>]*>/);
  for (const estado of ['mensagem', 'vazio', 'tabela']) {
    assert.match(html, new RegExp(`id="${estado}"[^>]*\\shidden`), estado);
  }
  assert.match(html, /<script type="module" src="\/js\/estoque\.js">/);
});

test('o script do estoque busca /alimentos, trata o 401 e desliga o botão durante a busca', async () => {
  const codigo = await (await fetch(`${base}/js/estoque.js`)).text();
  assert.match(codigo, /chamarApi\('\/alimentos'\)/);
  assert.match(codigo, /erro\.status === 401\) return sair\(\)/);
  assert.match(codigo, /atualizar\.disabled = true/);
  // Página que exige login: sem token, volta para a tela de entrada.
  assert.match(codigo, /lerToken\(\)/);
});

test('a página inicial leva à tela de estoque', async () => {
  const html = await (await fetch(`${base}/inicio.html`)).text();
  assert.match(html, /href="\/estoque\.html"/);
});

test('rota inexistente da API continua respondendo 404 em JSON', async () => {
  const resposta = await fetch(`${base}/api/nao-existe`);
  assert.equal(resposta.status, 404);
  assert.equal(typeof (await resposta.json()).erro, 'string');
});
