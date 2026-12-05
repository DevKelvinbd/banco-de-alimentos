/**
 * Acesso à tabela distribuicoes (saídas do estoque para uma família).
 * Camada: dados. Só SQL, sem regra de negócio e sem nada de HTTP.
 */

const { obterBanco } = require('../banco/conexao');

/**
 * Grava uma distribuição. Não mexe no saldo: quem coordena a baixa e a
 * conferência do estoque é o serviço, dentro de uma transação.
 *
 * @param {{familiaId: number, alimentoId: number, quantidade: number, usuarioId: number}} distribuicao
 *   dados já validados; usuarioId é quem está registrando
 * @returns {number} id da distribuição criada
 * @throws {Error} com code SQLITE_CONSTRAINT_FOREIGNKEY se família, alimento ou usuário não existe
 */
function inserir({ familiaId, alimentoId, quantidade, usuarioId }) {
  // Parâmetros (?) em vez de colar os valores no texto: evita injeção de SQL.
  const resultado = obterBanco()
    .prepare('INSERT INTO distribuicoes (familia_id, alimento_id, quantidade, registrado_por) VALUES (?, ?, ?, ?)')
    .run(familiaId, alimentoId, quantidade, usuarioId);
  return Number(resultado.lastInsertRowid);
}

/**
 * Busca uma distribuição pelo id, já com os nomes da família, do alimento e
 * de quem registrou (JOIN com familias, alimentos e usuarios).
 *
 * @param {number} id id da distribuição
 * @returns {{id: number, quantidade: number, registrado_em: string, familia_id: number, familia: string,
 *   alimento_id: number, alimento: string, unidade: string, registrado_por_id: number, registrado_por: string} | undefined}
 *   a distribuição, ou undefined se não existir
 */
function buscarPorId(id) {
  return obterBanco()
    .prepare(
      `SELECT d.id, d.quantidade, d.registrado_em,
              f.id AS familia_id, f.responsavel AS familia,
              a.id AS alimento_id, a.nome AS alimento, a.unidade,
              u.id AS registrado_por_id, u.nome AS registrado_por
       FROM distribuicoes d
       JOIN familias f ON f.id = d.familia_id
       JOIN alimentos a ON a.id = d.alimento_id
       JOIN usuarios u ON u.id = d.registrado_por
       WHERE d.id = ?`,
    )
    .get(id);
}

module.exports = { inserir, buscarPorId };
