/**
 * Testes da tela de distribuições: os quatro estados existem na página e os
 * dois envios (registrar e cancelar) têm a proteção contra clique duplo.
 * São conferências do texto dos arquivos, porque o projeto não usa navegador
 * nos testes; as regras em si são testadas em test/distribuicoes*.test.js.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PASTA_PUBLICA = path.join(__dirname, '..', 'public');
const ler = (arquivo) => fs.readFileSync(path.join(PASTA_PUBLICA, arquivo), 'utf8');

const html = ler('distribuicoes.html');
const script = ler(path.join('js', 'distribuicoes.js'));

test('a lista de distribuições declara os quatro estados e só o carregando começa visível', () => {
  assert.match(html, /<p id="carregando"(?![^>]*\shidden)/);
  for (const id of ['mensagem-lista', 'vazio', 'lista']) {
    assert.match(html, new RegExp(`id="${id}"[^>]*\\shidden`), id);
  }
  // O script alterna exatamente esses quatro elementos.
  assert.match(script, /\[carregando, mensagemLista, vazio, lista\]/);
});

test('o formulário de registro passa por ligarFormulario, que desliga o botão durante o envio', () => {
  assert.match(script, /ligarFormulario\(\{/);
  const api = ler(path.join('js', 'api.js'));
  // Ordem que importa: o botão é desligado antes de a chamada sair.
  assert.ok(api.indexOf('botao.disabled = true') < api.indexOf('await aoEnviar('));
  assert.match(api, /if \(botao\.disabled\) return;/);
});

test('o botão de cancelar é desligado antes da chamada DELETE', () => {
  const desliga = script.indexOf('botao.disabled = true');
  const chamada = script.indexOf("metodo: 'DELETE'");
  assert.ok(desliga !== -1 && chamada !== -1 && desliga < chamada);
});

test('a tela exige login: sem token volta ao início e, em 401, chama sair()', () => {
  assert.match(script, /if \(lerToken\(\)\)/);
  assert.match(script, /window\.location\.replace\('\/'\)/);
  assert.match(script, /erro\.status === 401\) return sair\(\)/);
});
