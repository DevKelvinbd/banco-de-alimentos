/**
 * Testes do seed: confere que os dados de demonstração entram coerentes
 * e que a senha nunca é gravada em texto puro.
 */

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { abrirBanco } = require('../src/banco/conexao');
const { semear, USUARIOS } = require('../src/banco/seed');

let banco;
let total;

before(() => {
  banco = abrirBanco(':memory:');
  total = semear(banco);
});

/** Conta as linhas de uma tabela (nome fixo no teste, nunca vindo de fora). */
function contar(tabela) {
  return banco.prepare(`SELECT COUNT(*) AS total FROM ${tabela}`).get().total;
}

test('grava a quantidade informada em cada tabela', () => {
  Object.entries(total).forEach(([tabela, quantidade]) => {
    assert.equal(contar(tabela), quantidade, tabela);
  });
});

test('há pelo menos um usuário de cada papel', () => {
  const papeis = banco.prepare('SELECT DISTINCT papel FROM usuarios ORDER BY papel').all();
  assert.deepEqual(papeis.map((linha) => linha.papel), ['coordenador', 'voluntario']);
});

test('a senha fica em hash do bcrypt, não em texto puro', () => {
  const [demo] = USUARIOS;
  const { senha_hash: hash } = banco.prepare('SELECT senha_hash FROM usuarios WHERE email = ?').get(demo.email);
  assert.notEqual(hash, demo.senha);
  assert.match(hash, /^\$2[aby]\$/);
  assert.ok(bcrypt.compareSync(demo.senha, hash));
});

test('o saldo de cada alimento é entradas menos distribuições', () => {
  const linhas = banco
    .prepare(
      `SELECT a.nome, a.quantidade,
              (SELECT COALESCE(SUM(quantidade), 0) FROM entradas WHERE alimento_id = a.id) AS entrou,
              (SELECT COALESCE(SUM(quantidade), 0) FROM distribuicoes WHERE alimento_id = a.id) AS saiu
       FROM alimentos a`,
    )
    .all();
  linhas.forEach((linha) => {
    assert.equal(linha.quantidade, linha.entrou - linha.saiu, linha.nome);
  });
});

test('uma família já está no limite de 2 distribuições no mês corrente', () => {
  const { total: noMes } = banco
    .prepare(
      `SELECT COUNT(*) AS total FROM distribuicoes d
       JOIN familias f ON f.id = d.familia_id
       WHERE f.responsavel = ? AND strftime('%Y-%m', d.registrado_em) = strftime('%Y-%m', 'now')`,
    )
    .get('Maria das Dores');
  assert.equal(noMes, 2);
});

test('rodar o seed de novo não duplica os dados', () => {
  semear(banco);
  assert.equal(contar('usuarios'), total.usuarios);
  assert.equal(contar('distribuicoes'), total.distribuicoes);
});
