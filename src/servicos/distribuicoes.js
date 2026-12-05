/**
 * Regras da distribuição de alimentos às famílias.
 * Camada: serviços. Valida a entrada, aplica as regras e chama a camada de
 * dados; não conhece req nem res.
 */

const { ErroHttp } = require('../erros');
const { emTransacao } = require('../banco/conexao');
const distribuicoes = require('../dados/distribuicoes');
const alimentos = require('../dados/alimentos');
const familias = require('../dados/familias');

// Teto de bom senso por lançamento: acima disso costuma ser erro de digitação.
const QUANTIDADE_MAXIMA = 10000;

/**
 * Confere se o valor é um inteiro positivo até o máximo informado.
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
 * Confere os campos de uma distribuição.
 *
 * @param {unknown} entrada corpo da requisição, ainda sem confiança nenhuma
 * @returns {{familiaId: number, alimentoId: number, quantidade: number}} campos prontos para uso
 * @throws {ErroHttp} 400 se algum campo falta, tem tipo errado ou foge da faixa
 */
function validarDistribuicao(entrada) {
  const { familiaId, alimentoId, quantidade } = entrada ?? {};

  for (const [campo, valor] of [['familiaId', familiaId], ['alimentoId', alimentoId]]) {
    if (!ehInteiroNaFaixa(valor, Number.MAX_SAFE_INTEGER)) {
      throw new ErroHttp(400, `O campo ${campo} deve ser um número inteiro positivo.`);
    }
  }
  if (!ehInteiroNaFaixa(quantidade, QUANTIDADE_MAXIMA)) {
    throw new ErroHttp(400, `A quantidade deve ser um inteiro de 1 a ${QUANTIDADE_MAXIMA}.`);
  }
  return { familiaId, alimentoId, quantidade };
}

/**
 * Registra a distribuição de um alimento a uma família e baixa o estoque.
 *
 * Regra de negócio principal: não se distribui mais do que há em estoque.
 * A leitura do saldo, a conferência, a gravação da distribuição e a baixa
 * ficam na mesma transação: ou tudo acontece, ou nada. Conferir antes e
 * gravar depois, em passos soltos, deixaria uma falha no meio registrar a
 * distribuição sem baixar o estoque (ou o contrário).
 *
 * O CHECK (quantidade >= 0) do banco é a segunda barreira: se a conferência
 * daqui falhasse, a baixa seria recusada pelo próprio banco e a transação
 * inteira desfeita.
 *
 * Decisão de segurança: quem registrou vem do token (usuarioId), nunca do
 * corpo, para ninguém lançar uma distribuição em nome de outra pessoa.
 *
 * @param {unknown} entrada corpo da requisição ({familiaId, alimentoId, quantidade})
 * @param {number} usuarioId id do usuário autenticado, vindo do token
 * @returns {object} a distribuição criada, com os nomes da família, do alimento e do autor
 * @throws {ErroHttp} 400 se a entrada é inválida; 404 se a família ou o
 *   alimento não existe; 409 se a quantidade pedida é maior que o estoque
 */
function registrar(entrada, usuarioId) {
  const dados = validarDistribuicao(entrada);

  try {
    return emTransacao(() => {
      if (!familias.buscarPorId(dados.familiaId)) {
        throw new ErroHttp(404, 'Família não encontrada.');
      }
      const alimento = alimentos.buscarPorId(dados.alimentoId);
      if (!alimento) {
        throw new ErroHttp(404, 'Alimento não encontrado.');
      }

      // REGRA 1: não se distribui mais do que há em estoque.
      if (dados.quantidade > alimento.quantidade) {
        throw new ErroHttp(
          409,
          `Estoque insuficiente de ${alimento.nome}: há ${alimento.quantidade} ${alimento.unidade}, pedido de ${dados.quantidade}.`,
        );
      }

      const id = distribuicoes.inserir({ ...dados, usuarioId });
      alimentos.baixarSaldo(dados.alimentoId, dados.quantidade);
      return distribuicoes.buscarPorId(id);
    });
  } catch (erro) {
    // A segunda barreira agiu: o banco recusou o saldo negativo.
    if (erro.code === 'SQLITE_CONSTRAINT_CHECK') {
      throw new ErroHttp(409, 'Estoque insuficiente para esta distribuição.');
    }
    throw erro;
  }
}

module.exports = { registrar, validarDistribuicao };
