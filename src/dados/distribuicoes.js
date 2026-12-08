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

// Distribuição já com os nomes da família, do alimento e de quem registrou.
// Texto fixo, sem valor de fora: os filtros entram depois, sempre com ?.
const CONSULTA = `
  SELECT d.id, d.quantidade, d.registrado_em,
         f.id AS familia_id, f.responsavel AS familia,
         a.id AS alimento_id, a.nome AS alimento, a.unidade,
         u.id AS registrado_por_id, u.nome AS registrado_por
  FROM distribuicoes d
  JOIN familias f ON f.id = d.familia_id
  JOIN alimentos a ON a.id = d.alimento_id
  JOIN usuarios u ON u.id = d.registrado_por`;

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
  return obterBanco().prepare(`${CONSULTA} WHERE d.id = ?`).get(id);
}

/**
 * Lista as distribuições, da mais recente para a mais antiga.
 *
 * @param {number} [usuarioId] se informado, só as registradas por este usuário
 * @returns {object[]} distribuições no mesmo formato de buscarPorId
 */
function listar(usuarioId) {
  const ordem = 'ORDER BY d.registrado_em DESC, d.id DESC';
  if (usuarioId === undefined) {
    return obterBanco().prepare(`${CONSULTA} ${ordem}`).all();
  }
  // O filtro por autor é feito no banco: o que é de outro nem sai de lá.
  return obterBanco().prepare(`${CONSULTA} WHERE d.registrado_por = ? ${ordem}`).all(usuarioId);
}

/**
 * Conta quantas distribuições a família já recebeu no mês corrente.
 *
 * O mês é o do relógio do próprio banco (UTC), o mesmo que grava
 * registrado_em. A comparação por faixa (>= primeiro dia do mês) funciona
 * porque a data é gravada como texto AAAA-MM-DD HH:MM:SS, e deixa o banco
 * usar o índice idx_distribuicoes_familia_data.
 *
 * @param {number} familiaId id da família
 * @returns {number} total de distribuições da família no mês corrente
 */
function contarDaFamiliaNoMes(familiaId) {
  return obterBanco()
    .prepare(
      `SELECT COUNT(*) AS total FROM distribuicoes
       WHERE familia_id = ? AND registrado_em >= date('now', 'start of month')`,
    )
    .get(familiaId).total;
}

/**
 * Apaga uma distribuição. Não devolve o saldo: isso é coordenado pelo
 * serviço, na mesma transação.
 *
 * @param {number} id id da distribuição
 * @returns {void}
 */
function apagar(id) {
  obterBanco().prepare('DELETE FROM distribuicoes WHERE id = ?').run(id);
}

module.exports = { inserir, buscarPorId, listar, contarDaFamiliaNoMes, apagar };
