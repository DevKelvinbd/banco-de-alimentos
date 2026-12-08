/**
 * Testes do painel do coordenador: os dois relatórios têm os quatro estados,
 * a tela chama as rotas certas e o link do início só aparece para coordenador.
 * São conferências do texto dos arquivos, porque o projeto não usa navegador
 * nos testes; a permissão em si (403) é testada em test/relatorios.test.js.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PASTA_PUBLICA = path.join(__dirname, '..', 'public');
const ler = (arquivo) => fs.readFileSync(path.join(PASTA_PUBLICA, arquivo), 'utf8');

const html = ler('painel.html');
const script = ler(path.join('js', 'painel.js'));

for (const prefixo of ['est', 'fam']) {
  test(`o relatório "${prefixo}" declara os quatro estados e só o carregando começa visível`, () => {
    assert.match(html, new RegExp(`<p id="${prefixo}-carregando"(?![^>]*\\shidden)`));
    for (const estado of ['mensagem', 'vazio', 'lista']) {
      assert.match(html, new RegExp(`id="${prefixo}-${estado}"[^>]*\\shidden`), estado);
    }
    assert.match(html, new RegExp(`id="${prefixo}-linhas"`));
  });
}

test('o script alterna os quatro estados e busca os dois relatórios', () => {
  assert.match(script, /\[secao\.carregando, secao\.mensagem, secao\.vazio, secao\.lista\]/);
  assert.match(script, /'\/relatorios\/estoque'/);
  assert.match(script, /'\/relatorios\/familias'/);
});

test('o mês escolhido vai para a URL codificado e o filtro passa por ligarFormulario', () => {
  assert.match(script, /\?mes=\$\{encodeURIComponent\(mes\)\}/);
  assert.match(script, /ligarFormulario\(\{/);
  assert.match(html, /<input id="mes" name="mes" type="month"/);
});

test('o painel exige login: sem token volta ao início e, em 401, chama sair()', () => {
  assert.match(script, /if \(lerToken\(\)\)/);
  assert.match(script, /window\.location\.replace\('\/'\)/);
  assert.match(script, /erro\.status === 401\) return sair\(\)/);
});

test('o link do painel nasce escondido no início e só o papel coordenador o revela', () => {
  assert.match(ler('inicio.html'), /<a id="link-painel" href="\/painel\.html" hidden>/);
  assert.match(ler(path.join('js', 'inicio.js')), /linkPainel\.hidden = usuario\.papel !== 'coordenador'/);
});
