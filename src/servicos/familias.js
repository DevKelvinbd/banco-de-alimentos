/**
 * Regras do cadastro de famílias atendidas.
 * Camada: serviços. Valida a entrada, aplica as regras e chama a camada de
 * dados; não conhece req nem res.
 */

const { ErroHttp } = require('../erros');
const familias = require('../dados/familias');
const { validarId } = require('./alimentos');

const TAMANHO_MAXIMO_TEXTO = 80;
// Teto de bom senso: um número absurdo aqui costuma ser erro de digitação.
const MAXIMO_INTEGRANTES = 30;

/**
 * Confere e normaliza os campos de uma família.
 *
 * @param {unknown} entrada corpo da requisição, ainda sem confiança nenhuma
 * @returns {{responsavel: string, bairro: string, integrantes: number}} campos prontos para uso
 * @throws {ErroHttp} 400 se algum campo falta, tem tipo errado ou foge da faixa
 */
function validarFamilia(entrada) {
  const { responsavel, bairro, integrantes } = entrada ?? {};

  if (typeof responsavel !== 'string' || typeof bairro !== 'string') {
    throw new ErroHttp(400, 'Informe responsável e bairro em texto.');
  }

  const limpos = { responsavel: responsavel.trim(), bairro: bairro.trim() };
  for (const campo of ['responsavel', 'bairro']) {
    if (limpos[campo].length < 2 || limpos[campo].length > TAMANHO_MAXIMO_TEXTO) {
      throw new ErroHttp(400, `O campo ${campo} deve ter de 2 a ${TAMANHO_MAXIMO_TEXTO} caracteres.`);
    }
  }

  // Number.isInteger recusa "4" (texto), 4.5 e NaN: o JSON precisa trazer
  // um número inteiro de verdade.
  if (!Number.isInteger(integrantes) || integrantes < 1 || integrantes > MAXIMO_INTEGRANTES) {
    throw new ErroHttp(400, `O campo integrantes deve ser um inteiro de 1 a ${MAXIMO_INTEGRANTES}.`);
  }

  return { ...limpos, integrantes };
}

/**
 * Procura uma família já cadastrada com o mesmo responsável e bairro, sem
 * diferenciar maiúsculas.
 *
 * A comparação é feita aqui, e não no SQL, porque o NOCASE do SQLite só
 * conhece as letras sem acento: para ele "José" e "JOSÉ" são diferentes.
 *
 * @param {string} responsavel nome já sem espaços nas pontas
 * @param {string} bairro bairro já sem espaços nas pontas
 * @returns {{id: number} | undefined} a família que já usa o par, ou undefined
 */
function buscarRepetida(responsavel, bairro) {
  const minusculas = (texto) => texto.toLocaleLowerCase('pt-BR');
  return familias
    .listar()
    .find(
      (familia) =>
        minusculas(familia.responsavel) === minusculas(responsavel) &&
        minusculas(familia.bairro) === minusculas(bairro),
    );
}

/**
 * Lista as famílias cadastradas.
 *
 * @returns {Array<{id: number, responsavel: string, bairro: string, integrantes: number, criado_em: string}>}
 */
function listar() {
  return familias.listar();
}

/**
 * Devolve uma família.
 *
 * @param {unknown} idDaUrl id recebido na URL
 * @returns {{id: number, responsavel: string, bairro: string, integrantes: number, criado_em: string}}
 * @throws {ErroHttp} 400 se o id é inválido; 404 se a família não existe
 */
function obter(idDaUrl) {
  const familia = familias.buscarPorId(validarId(idDaUrl));
  if (!familia) {
    throw new ErroHttp(404, 'Família não encontrada.');
  }
  return familia;
}

/**
 * Cadastra uma família.
 *
 * Regra de negócio: uma família por responsável e bairro. Sem isso, a mesma
 * família cadastrada duas vezes dobraria o limite mensal de distribuições.
 *
 * @param {unknown} entrada corpo da requisição ({responsavel, bairro, integrantes})
 * @returns {{id: number, responsavel: string, bairro: string, integrantes: number, criado_em: string}} a família criada
 * @throws {ErroHttp} 400 se a entrada é inválida; 409 se a família já tem cadastro
 */
function criar(entrada) {
  const dados = validarFamilia(entrada);
  if (buscarRepetida(dados.responsavel, dados.bairro)) {
    throw new ErroHttp(409, 'Esta família já está cadastrada neste bairro.');
  }
  const id = familias.inserir(dados);
  return familias.buscarPorId(id);
}

module.exports = { listar, obter, criar, validarFamilia };
