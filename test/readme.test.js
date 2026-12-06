/**
 * Testes do README: os arquivos citados existem e o contrato da API lista
 * exatamente as rotas que o código declara. Servem para a documentação não
 * envelhecer calada quando uma rota ou um arquivo muda.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const readme = fs.readFileSync(path.join(RAIZ, 'README.md'), 'utf8');

/**
 * Lê as rotas declaradas em src/rotas, já com o prefixo dado em src/app.js.
 *
 * @returns {string[]} rotas no formato 'GET /api/alimentos/:id', em ordem
 */
function rotasDoCodigo() {
  const app = fs.readFileSync(path.join(RAIZ, 'src', 'app.js'), 'utf8');
  const rotas = [];
  // Ex.: const rotasAuth = require('./rotas/auth');  e  app.use('/api/auth', rotasAuth);
  for (const [, nome, arquivo] of app.matchAll(/const (\w+) = require\('\.\/rotas\/(\w+)'\)/g)) {
    const prefixo = app.match(new RegExp(`app\\.use\\('([^']+)', ${nome}\\)`))[1];
    const fonte = fs.readFileSync(path.join(RAIZ, 'src', 'rotas', `${arquivo}.js`), 'utf8');
    for (const [, metodo, caminho] of fonte.matchAll(/rotas\.(get|post|put|delete)\('([^']+)'/g)) {
      rotas.push(`${metodo.toUpperCase()} ${prefixo}${caminho === '/' ? '' : caminho}`);
    }
  }
  return rotas.sort();
}

/**
 * Lê as linhas da tabela do contrato no README.
 *
 * @returns {string[]} rotas no mesmo formato de rotasDoCodigo, sem a query string
 */
function rotasDoReadme() {
  return [...readme.matchAll(/^\| (GET|POST|PUT|DELETE) \| `([^`?]+)[^`]*` \|/gm)]
    .map(([, metodo, caminho]) => `${metodo} ${caminho}`)
    .sort();
}

test('todo arquivo ou pasta com link no README existe no repositório', () => {
  const links = [...readme.matchAll(/\]\(([^)]+)\)/g)].map(([, destino]) => destino);
  assert.ok(links.length > 0);
  for (const destino of links) {
    if (/^https?:/.test(destino)) continue;
    assert.ok(fs.existsSync(path.join(RAIZ, destino)), `link quebrado: ${destino}`);
  }
});

test('o contrato do README lista exatamente as rotas declaradas em src/rotas', () => {
  const declaradas = rotasDoCodigo();
  // Lista vazia dos dois lados passaria no deepEqual sem conferir nada.
  assert.ok(declaradas.length > 0);
  assert.deepEqual(rotasDoReadme(), declaradas);
});

test('o README documenta todas as variáveis do .env.example', () => {
  const exemplo = fs.readFileSync(path.join(RAIZ, '.env.example'), 'utf8');
  const variaveis = [...exemplo.matchAll(/^([A-Z_]+)=/gm)].map(([, nome]) => nome);
  assert.ok(variaveis.length > 0);
  for (const nome of variaveis) {
    assert.match(readme, new RegExp(`\\| \`${nome}\` \\|`), nome);
  }
});

test('o README cita todas as tabelas do esquema', () => {
  const esquema = fs.readFileSync(path.join(RAIZ, 'src', 'banco', 'esquema.sql'), 'utf8');
  for (const [, tabela] of esquema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)) {
    assert.match(readme, new RegExp(`\\| \`${tabela}\` \\|`), tabela);
  }
});
