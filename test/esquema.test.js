/**
 * Testes do esquema: conferem que as restrições do banco recusam, por conta
 * própria, os dados que quebrariam as regras de negócio.
 */

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirBanco } = require('../src/banco/conexao');

let banco;

/** Insere um usuário válido e devolve o id. */
function criarUsuario(email = 'ana@exemplo.com', papel = 'voluntario') {
  return banco
    .prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)')
    .run('Ana', email, 'hash', papel).lastInsertRowid;
}

/** Insere um alimento válido e devolve o id. */
function criarAlimento(quantidade = 10) {
  return banco
    .prepare('INSERT INTO alimentos (nome, categoria, unidade, quantidade) VALUES (?, ?, ?, ?)')
    .run('Arroz', 'grãos', 'kg', quantidade).lastInsertRowid;
}

beforeEach(() => {
  // Banco novo em memória a cada teste: um não depende do outro.
  banco = abrirBanco(':memory:');
});

test('cria as cinco tabelas do domínio', () => {
  const tabelas = banco
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((linha) => linha.name)
    .sort();
  assert.deepEqual(tabelas, ['alimentos', 'distribuicoes', 'entradas', 'familias', 'usuarios']);
});

test('aplicar o esquema duas vezes não falha nem apaga dados', () => {
  criarUsuario();
  const esquema = fs.readFileSync(path.join(__dirname, '../src/banco/esquema.sql'), 'utf8');
  assert.doesNotThrow(() => banco.exec(esquema));
  assert.equal(banco.prepare('SELECT COUNT(*) AS total FROM usuarios').get().total, 1);
});

test('UNIQUE recusa e-mail repetido', () => {
  criarUsuario('ana@exemplo.com');
  assert.throws(() => criarUsuario('ana@exemplo.com'), /UNIQUE/);
});

test('CHECK recusa papel fora da lista', () => {
  assert.throws(() => criarUsuario('x@exemplo.com', 'administrador'), /CHECK/);
});

test('CHECK recusa estoque negativo', () => {
  const alimentoId = criarAlimento(5);
  assert.throws(
    () => banco.prepare('UPDATE alimentos SET quantidade = quantidade - ? WHERE id = ?').run(6, alimentoId),
    /CHECK/,
  );
  // O saldo continua o de antes: a baixa inválida não foi gravada.
  assert.equal(banco.prepare('SELECT quantidade FROM alimentos WHERE id = ?').get(alimentoId).quantidade, 5);
});

test('CHECK recusa distribuição com quantidade zero', () => {
  const usuarioId = criarUsuario();
  const alimentoId = criarAlimento();
  const familiaId = banco
    .prepare('INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)')
    .run('Maria', 'Centro', 4).lastInsertRowid;
  assert.throws(
    () =>
      banco
        .prepare('INSERT INTO distribuicoes (familia_id, alimento_id, quantidade, registrado_por) VALUES (?, ?, ?, ?)')
        .run(familiaId, alimentoId, 0, usuarioId),
    /CHECK/,
  );
});

test('chave estrangeira recusa entrada de alimento inexistente', () => {
  const usuarioId = criarUsuario();
  assert.throws(
    () =>
      banco
        .prepare('INSERT INTO entradas (alimento_id, quantidade, registrado_por) VALUES (?, ?, ?)')
        .run(999, 3, usuarioId),
    /FOREIGN KEY/,
  );
});

test('NOT NULL recusa família sem bairro', () => {
  assert.throws(
    () => banco.prepare('INSERT INTO familias (responsavel, integrantes) VALUES (?, ?)').run('Maria', 4),
    /NOT NULL/,
  );
});
