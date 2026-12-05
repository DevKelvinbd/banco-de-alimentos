/**
 * Acesso à tabela familias.
 * Camada: dados. Só SQL, sem regra de negócio e sem nada de HTTP.
 */

const { obterBanco } = require('../banco/conexao');

const COLUNAS = 'id, responsavel, bairro, integrantes, criado_em';

/**
 * Lista todas as famílias em ordem alfabética do responsável.
 *
 * @returns {Array<{id: number, responsavel: string, bairro: string, integrantes: number, criado_em: string}>}
 *   as famílias cadastradas (lista vazia se não houver nenhuma)
 */
function listar() {
  return obterBanco().prepare(`SELECT ${COLUNAS} FROM familias ORDER BY responsavel`).all();
}

/**
 * Busca uma família pelo id.
 *
 * @param {number} id id da família
 * @returns {{id: number, responsavel: string, bairro: string, integrantes: number, criado_em: string} | undefined}
 *   a família, ou undefined se não existir
 */
function buscarPorId(id) {
  // Parâmetro (?) em vez de colar o valor no texto: evita injeção de SQL.
  return obterBanco().prepare(`SELECT ${COLUNAS} FROM familias WHERE id = ?`).get(id);
}

/**
 * Busca uma família pelo responsável e pelo bairro, sem diferenciar
 * maiúsculas de minúsculas.
 *
 * @param {string} responsavel nome já sem espaços nas pontas
 * @param {string} bairro bairro já sem espaços nas pontas
 * @returns {{id: number, responsavel: string, bairro: string, integrantes: number, criado_em: string} | undefined}
 *   a família, ou undefined se não existir
 */
function buscarPorResponsavelEBairro(responsavel, bairro) {
  return obterBanco()
    .prepare(
      `SELECT ${COLUNAS} FROM familias
       WHERE responsavel = ? COLLATE NOCASE AND bairro = ? COLLATE NOCASE`,
    )
    .get(responsavel, bairro);
}

/**
 * Grava uma família nova.
 *
 * @param {{responsavel: string, bairro: string, integrantes: number}} familia dados já validados
 * @returns {number} id da família criada
 * @throws {Error} com code SQLITE_CONSTRAINT_CHECK se integrantes não for positivo
 */
function inserir({ responsavel, bairro, integrantes }) {
  const resultado = obterBanco()
    .prepare('INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)')
    .run(responsavel, bairro, integrantes);
  return Number(resultado.lastInsertRowid);
}

module.exports = { listar, buscarPorId, buscarPorResponsavelEBairro, inserir };
