/**
 * Acesso à tabela entradas (doações recebidas).
 * Camada: dados. Só SQL, sem regra de negócio e sem nada de HTTP.
 */

const { obterBanco } = require('../banco/conexao');

/**
 * Grava uma entrada e soma a quantidade ao saldo do alimento.
 *
 * As duas escritas ficam na mesma transação: se a segunda falhar, a primeira
 * é desfeita. Sem isso poderia existir uma entrada registrada sem o estoque
 * correspondente, e o saldo deixaria de bater com o histórico.
 *
 * @param {{alimentoId: number, quantidade: number, doador: string | null, usuarioId: number}} entrada
 *   dados já validados; usuarioId é quem está registrando
 * @returns {number} id da entrada criada
 * @throws {Error} com code SQLITE_CONSTRAINT_FOREIGNKEY se o alimento ou o usuário não existe
 */
function registrar({ alimentoId, quantidade, doador, usuarioId }) {
  const banco = obterBanco();
  const gravar = banco.transaction(() => {
    const resultado = banco
      .prepare('INSERT INTO entradas (alimento_id, quantidade, doador, registrado_por) VALUES (?, ?, ?, ?)')
      .run(alimentoId, quantidade, doador, usuarioId);
    // Soma feita pelo banco (quantidade + ?), e não com um valor lido antes:
    // duas entradas simultâneas não sobrescrevem uma à outra.
    banco.prepare('UPDATE alimentos SET quantidade = quantidade + ? WHERE id = ?').run(quantidade, alimentoId);
    return Number(resultado.lastInsertRowid);
  });
  return gravar();
}

const CONSULTA = `
  SELECT e.id, e.quantidade, e.doador, e.registrado_em,
         a.id AS alimento_id, a.nome AS alimento, a.unidade,
         u.nome AS registrado_por
  FROM entradas e
  JOIN alimentos a ON a.id = e.alimento_id
  JOIN usuarios u ON u.id = e.registrado_por`;

/**
 * Lista as entradas, da mais recente para a mais antiga, já com o nome do
 * alimento e de quem registrou (JOIN com alimentos e usuarios).
 *
 * @returns {Array<{id: number, quantidade: number, doador: string | null, registrado_em: string,
 *   alimento_id: number, alimento: string, unidade: string, registrado_por: string}>}
 */
function listar() {
  return obterBanco().prepare(`${CONSULTA} ORDER BY e.registrado_em DESC, e.id DESC`).all();
}

/**
 * Busca uma entrada pelo id, no mesmo formato de `listar`.
 *
 * @param {number} id id da entrada
 * @returns {object | undefined} a entrada, ou undefined se não existir
 */
function buscarPorId(id) {
  // Parâmetro (?) em vez de colar o valor no texto: evita injeção de SQL.
  return obterBanco().prepare(`${CONSULTA} WHERE e.id = ?`).get(id);
}

module.exports = { registrar, listar, buscarPorId };
