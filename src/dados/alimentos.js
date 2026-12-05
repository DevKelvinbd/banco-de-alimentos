/**
 * Acesso à tabela alimentos.
 * Camada: dados. Só SQL, sem regra de negócio e sem nada de HTTP.
 */

const { obterBanco } = require('../banco/conexao');

const COLUNAS = 'id, nome, categoria, unidade, quantidade';

/**
 * Lista todos os alimentos em ordem alfabética.
 *
 * @returns {Array<{id: number, nome: string, categoria: string, unidade: string, quantidade: number}>}
 *   os alimentos com o saldo atual (lista vazia se não houver nenhum)
 */
function listar() {
  return obterBanco().prepare(`SELECT ${COLUNAS} FROM alimentos ORDER BY nome`).all();
}

/**
 * Busca um alimento pelo id.
 *
 * @param {number} id id do alimento
 * @returns {{id: number, nome: string, categoria: string, unidade: string, quantidade: number} | undefined}
 *   o alimento, ou undefined se não existir
 */
function buscarPorId(id) {
  // Parâmetro (?) em vez de colar o valor no texto: evita injeção de SQL.
  return obterBanco().prepare(`SELECT ${COLUNAS} FROM alimentos WHERE id = ?`).get(id);
}

/**
 * Busca um alimento pelo nome, sem diferenciar maiúsculas de minúsculas.
 *
 * @param {string} nome nome já sem espaços nas pontas
 * @returns {{id: number, nome: string, categoria: string, unidade: string, quantidade: number} | undefined}
 *   o alimento, ou undefined se não existir
 */
function buscarPorNome(nome) {
  return obterBanco()
    .prepare(`SELECT ${COLUNAS} FROM alimentos WHERE nome = ? COLLATE NOCASE`)
    .get(nome);
}

/**
 * Grava um alimento novo. A quantidade não é informada: nasce 0 (DEFAULT).
 *
 * @param {{nome: string, categoria: string, unidade: string}} alimento dados já validados
 * @returns {number} id do alimento criado
 * @throws {Error} com code SQLITE_CONSTRAINT_UNIQUE se o nome já existe
 */
function inserir({ nome, categoria, unidade }) {
  const resultado = obterBanco()
    .prepare('INSERT INTO alimentos (nome, categoria, unidade) VALUES (?, ?, ?)')
    .run(nome, categoria, unidade);
  return Number(resultado.lastInsertRowid);
}

module.exports = { listar, buscarPorId, buscarPorNome, inserir };
