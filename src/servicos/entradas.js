/**
 * Regras do registro de doações recebidas (entradas no estoque).
 * Camada: serviços. Valida a entrada, aplica as regras e chama a camada de
 * dados; não conhece req nem res.
 */

const { ErroHttp } = require('../erros');
const entradas = require('../dados/entradas');
const alimentos = require('../dados/alimentos');

// Teto de bom senso por lançamento: acima disso costuma ser erro de digitação.
const QUANTIDADE_MAXIMA = 10000;
const TAMANHO_MAXIMO_DOADOR = 80;

/**
 * Confere se o valor é um inteiro dentro da faixa.
 *
 * @param {unknown} valor valor vindo do corpo da requisição
 * @param {number} maximo maior valor aceito
 * @returns {boolean} true se for inteiro de 1 a `maximo`
 */
function ehInteiroNaFaixa(valor, maximo) {
  // Number.isInteger recusa "5" (texto), 2.5 e NaN.
  return Number.isInteger(valor) && valor >= 1 && valor <= maximo;
}

/**
 * Confere e normaliza os campos de uma entrada.
 *
 * @param {unknown} entrada corpo da requisição, ainda sem confiança nenhuma
 * @returns {{alimentoId: number, quantidade: number, doador: string | null}} campos prontos para uso
 * @throws {ErroHttp} 400 se algum campo falta, tem tipo errado ou foge da faixa
 */
function validarEntrada(entrada) {
  const { alimentoId, quantidade, doador } = entrada ?? {};

  if (!ehInteiroNaFaixa(alimentoId, Number.MAX_SAFE_INTEGER)) {
    throw new ErroHttp(400, 'O campo alimentoId deve ser um número inteiro positivo.');
  }
  if (!ehInteiroNaFaixa(quantidade, QUANTIDADE_MAXIMA)) {
    throw new ErroHttp(400, `A quantidade deve ser um inteiro de 1 a ${QUANTIDADE_MAXIMA}.`);
  }

  // O doador é opcional: doação anônima fica sem nome (NULL no banco).
  if (doador !== undefined && doador !== null && typeof doador !== 'string') {
    throw new ErroHttp(400, 'O doador, quando informado, deve ser texto.');
  }
  const doadorLimpo = (doador ?? '').trim();
  if (doadorLimpo.length > TAMANHO_MAXIMO_DOADOR) {
    throw new ErroHttp(400, `O doador deve ter no máximo ${TAMANHO_MAXIMO_DOADOR} caracteres.`);
  }

  return { alimentoId, quantidade, doador: doadorLimpo || null };
}

/**
 * Lista as entradas registradas, da mais recente para a mais antiga.
 *
 * @returns {object[]} entradas com o nome do alimento e de quem registrou
 */
function listar() {
  return entradas.listar();
}

/**
 * Registra uma doação recebida e soma ao estoque do alimento.
 *
 * Regra de negócio: o saldo só cresce por uma entrada registrada, com quem
 * lançou e quando. É o que permite conferir o estoque contra o histórico.
 *
 * Decisão de segurança: quem registrou vem do token (usuarioId), nunca do
 * corpo, para ninguém lançar uma entrada em nome de outra pessoa.
 *
 * @param {unknown} entrada corpo da requisição ({alimentoId, quantidade, doador?})
 * @param {number} usuarioId id do usuário autenticado, vindo do token
 * @returns {object} a entrada criada, no mesmo formato da listagem
 * @throws {ErroHttp} 400 se a entrada é inválida; 404 se o alimento não existe
 */
function registrar(entrada, usuarioId) {
  const dados = validarEntrada(entrada);
  if (!alimentos.buscarPorId(dados.alimentoId)) {
    throw new ErroHttp(404, 'Alimento não encontrado.');
  }
  const id = entradas.registrar({ ...dados, usuarioId });
  return entradas.buscarPorId(id);
}

module.exports = { listar, registrar, validarEntrada };
