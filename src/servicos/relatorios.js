/**
 * Relatórios do coordenador: movimentação do estoque e atendimento por família.
 * Camada: serviços. Valida os filtros e chama a camada de dados; não conhece
 * req nem res.
 */

const { ErroHttp } = require('../erros');
const relatorios = require('../dados/relatorios');

// AAAA-MM com mês de 01 a 12. Recusa "2026-13", "2026-1" e qualquer texto solto.
const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Mês corrente no formato AAAA-MM.
 *
 * @returns {string} mês atual em UTC
 */
function mesAtual() {
  // UTC porque o banco grava registrado_em com datetime('now'), que é UTC.
  // Usar a hora local faria o relatório trocar de mês em horário diferente
  // do que está gravado.
  return new Date().toISOString().slice(0, 7);
}

/**
 * Movimentação de cada alimento: saldo, total de entradas e total distribuído.
 *
 * @returns {object[]} um item por alimento, em ordem de nome
 */
function estoque() {
  return relatorios.movimentacaoPorAlimento();
}

/**
 * Atendimento de cada família no mês pedido (ou no mês corrente).
 *
 * @param {unknown} mes valor de ?mes= na URL, ainda sem confiança nenhuma
 * @returns {{mes: string, familias: object[]}} o mês usado e uma linha por família
 * @throws {ErroHttp} 400 se o mês foi informado fora do formato AAAA-MM
 */
function familias(mes) {
  if (mes === undefined) {
    return { mes: mesAtual(), familias: relatorios.atendimentoPorFamilia(mesAtual()) };
  }
  // ?mes=a&mes=b chega como lista: o typeof recusa antes de testar o formato.
  if (typeof mes !== 'string' || !FORMATO_MES.test(mes)) {
    throw new ErroHttp(400, 'O mês deve estar no formato AAAA-MM, por exemplo 2026-12.');
  }
  return { mes, familias: relatorios.atendimentoPorFamilia(mes) };
}

module.exports = { estoque, familias };
