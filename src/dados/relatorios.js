/**
 * Consultas de relatório: totais por alimento e atendimento por família.
 * Camada: dados. Só SQL de leitura (JOIN e agregação), sem regra de negócio
 * e sem nada de HTTP.
 */

const { obterBanco } = require('../banco/conexao');

/**
 * Movimentação de cada alimento: saldo atual, total que entrou e total que
 * saiu (LEFT JOIN com as somas de entradas e de distribuições).
 *
 * Cada soma é feita em uma subconsulta antes do JOIN. Juntar as duas tabelas
 * direto em `alimentos` multiplicaria as linhas (cada entrada combinada com
 * cada distribuição) e os totais sairiam inflados.
 *
 * @returns {Array<{id: number, nome: string, categoria: string, unidade: string, saldo: number,
 *   total_entradas: number, total_distribuido: number}>} um item por alimento, em ordem de nome
 */
function movimentacaoPorAlimento() {
  return obterBanco()
    .prepare(
      `SELECT a.id, a.nome, a.categoria, a.unidade, a.quantidade AS saldo,
              COALESCE(e.total, 0) AS total_entradas,
              COALESCE(d.total, 0) AS total_distribuido
       FROM alimentos a
       LEFT JOIN (SELECT alimento_id, SUM(quantidade) AS total FROM entradas GROUP BY alimento_id) e
         ON e.alimento_id = a.id
       LEFT JOIN (SELECT alimento_id, SUM(quantidade) AS total FROM distribuicoes GROUP BY alimento_id) d
         ON d.alimento_id = a.id
       ORDER BY a.nome`,
    )
    .all();
}

/**
 * Atendimento de cada família em um mês: quantas distribuições recebeu e de
 * quantos alimentos diferentes (LEFT JOIN com COUNT e GROUP BY).
 *
 * LEFT JOIN, e não JOIN: a família que não recebeu nada no mês precisa
 * aparecer com zero, porque é ela que o coordenador quer encontrar.
 *
 * @param {string} mes mês no formato AAAA-MM, já validado pelo serviço
 * @returns {Array<{id: number, responsavel: string, bairro: string, integrantes: number,
 *   distribuicoes: number, alimentos_distintos: number}>} da mais atendida para a menos atendida
 */
function atendimentoPorFamilia(mes) {
  // O mês entra como parâmetro (?), nunca colado no texto do SQL.
  return obterBanco()
    .prepare(
      `SELECT f.id, f.responsavel, f.bairro, f.integrantes,
              COUNT(d.id) AS distribuicoes,
              COUNT(DISTINCT d.alimento_id) AS alimentos_distintos
       FROM familias f
       LEFT JOIN distribuicoes d
         ON d.familia_id = f.id AND strftime('%Y-%m', d.registrado_em) = ?
       GROUP BY f.id
       ORDER BY distribuicoes DESC, f.responsavel`,
    )
    .all(mes);
}

module.exports = { movimentacaoPorAlimento, atendimentoPorFamilia };
