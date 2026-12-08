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

/**
 * Altera nome, categoria e unidade de um alimento. A quantidade fica de fora:
 * o saldo só muda por entrada ou por distribuição.
 *
 * @param {number} id id do alimento
 * @param {{nome: string, categoria: string, unidade: string}} alimento dados já validados
 * @returns {boolean} true se alguma linha foi alterada
 * @throws {Error} com code SQLITE_CONSTRAINT_UNIQUE se o nome já é de outro alimento
 */
function atualizar(id, { nome, categoria, unidade }) {
  const resultado = obterBanco()
    .prepare('UPDATE alimentos SET nome = ?, categoria = ?, unidade = ? WHERE id = ?')
    .run(nome, categoria, unidade, id);
  return resultado.changes > 0;
}

/**
 * Diz se o alimento já aparece em alguma entrada ou distribuição.
 *
 * @param {number} id id do alimento
 * @returns {boolean} true se houver pelo menos um movimento registrado
 */
function temMovimento(id) {
  const linha = obterBanco()
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM entradas WHERE alimento_id = ?)
           OR EXISTS (SELECT 1 FROM distribuicoes WHERE alimento_id = ?) AS tem`,
    )
    .get(id, id);
  return linha.tem === 1;
}

/**
 * Apaga um alimento.
 *
 * @param {number} id id do alimento
 * @returns {boolean} true se alguma linha foi apagada
 * @throws {Error} com code SQLITE_CONSTRAINT_FOREIGNKEY se houver movimento apontando para ele
 */
function apagar(id) {
  return obterBanco().prepare('DELETE FROM alimentos WHERE id = ?').run(id).changes > 0;
}

/**
 * Baixa uma quantidade do saldo de um alimento.
 *
 * A conta é feita pelo banco (quantidade - ?), e não com um valor lido
 * antes, e o CHECK (quantidade >= 0) da tabela recusa a baixa que deixaria
 * o saldo negativo.
 *
 * @param {number} id id do alimento
 * @param {number} quantidade quanto sai do estoque (inteiro positivo)
 * @returns {void}
 * @throws {Error} com code SQLITE_CONSTRAINT_CHECK se o saldo ficaria negativo
 */
function baixarSaldo(id, quantidade) {
  obterBanco().prepare('UPDATE alimentos SET quantidade = quantidade - ? WHERE id = ?').run(quantidade, id);
}

/**
 * Devolve ao saldo a quantidade de uma distribuição cancelada.
 *
 * @param {number} id id do alimento
 * @param {number} quantidade quanto volta ao estoque (inteiro positivo)
 * @returns {void}
 */
function devolverSaldo(id, quantidade) {
  obterBanco().prepare('UPDATE alimentos SET quantidade = quantidade + ? WHERE id = ?').run(quantidade, id);
}

module.exports = { listar, buscarPorId, inserir, atualizar, temMovimento, apagar, baixarSaldo, devolverSaldo };
