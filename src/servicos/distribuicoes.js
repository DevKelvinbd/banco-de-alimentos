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
// REGRA 2: teto de distribuições que uma família recebe no mesmo mês.
const LIMITE_MENSAL = 2;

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
 *   ou se a família já atingiu o limite do mês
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

      // REGRA 2: cada família recebe no máximo 2 distribuições por mês. A
      // contagem fica na mesma transação da gravação: contar antes e gravar
      // depois, em passos soltos, deixaria dois pedidos simultâneos passarem
      // os dois como "a segunda do mês".
      if (distribuicoes.contarDaFamiliaNoMes(dados.familiaId) >= LIMITE_MENSAL) {
        throw new ErroHttp(409, `Esta família já recebeu ${LIMITE_MENSAL} distribuições neste mês.`);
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

/**
 * Confere o id recebido na URL.
 *
 * @param {unknown} valor texto vindo de req.params
 * @returns {number} o id como inteiro positivo
 * @throws {ErroHttp} 400 se não for um inteiro positivo
 */
function validarId(valor) {
  if (typeof valor !== 'string' || !/^[1-9]\d{0,9}$/.test(valor)) {
    throw new ErroHttp(400, 'O id deve ser um número inteiro positivo.');
  }
  return Number(valor);
}

/**
 * Lista as distribuições que o usuário pode ver.
 *
 * REGRA 3: o voluntário vê só as que ele mesmo registrou; o coordenador vê
 * todas.
 *
 * @param {{id: number, papel: string}} usuario quem está pedindo, vindo do token
 * @returns {object[]} distribuições, da mais recente para a mais antiga
 */
function listar(usuario) {
  return distribuicoes.listar(usuario.papel === 'coordenador' ? undefined : usuario.id);
}

/**
 * Busca uma distribuição e confere se o usuário pode mexer nela.
 *
 * REGRA 3 e decisão de segurança (proteção contra IDOR): estar logado não
 * basta. Sem esta conferência, um voluntário leria ou cancelaria a
 * distribuição de outro só trocando o número na URL. O dono é comparado com
 * o id do token, nunca com algo enviado pelo cliente.
 *
 * @param {unknown} idTexto id vindo da URL
 * @param {{id: number, papel: string}} usuario quem está pedindo, vindo do token
 * @returns {object} a distribuição
 * @throws {ErroHttp} 400 se o id é inválido; 404 se não existe; 403 se é de
 *   outro usuário e quem pede não é coordenador
 */
function obter(idTexto, usuario) {
  const distribuicao = distribuicoes.buscarPorId(validarId(idTexto));
  if (!distribuicao) {
    throw new ErroHttp(404, 'Distribuição não encontrada.');
  }
  if (usuario.papel !== 'coordenador' && distribuicao.registrado_por_id !== usuario.id) {
    throw new ErroHttp(403, 'Esta distribuição foi registrada por outra pessoa.');
  }
  return distribuicao;
}

/**
 * Cancela uma distribuição: apaga o registro e devolve a quantidade ao
 * estoque, na mesma transação, para o saldo nunca ficar diferente da soma
 * dos movimentos. A família volta a ter a vaga do mês.
 *
 * @param {unknown} idTexto id vindo da URL
 * @param {{id: number, papel: string}} usuario quem está pedindo, vindo do token
 * @returns {void}
 * @throws {ErroHttp} os mesmos de obter (400, 404, 403)
 */
function cancelar(idTexto, usuario) {
  emTransacao(() => {
    // A permissão (REGRA 3) é conferida por obter, antes de qualquer gravação.
    const distribuicao = obter(idTexto, usuario);
    distribuicoes.apagar(distribuicao.id);
    alimentos.devolverSaldo(distribuicao.alimento_id, distribuicao.quantidade);
  });
}

module.exports = { registrar, listar, obter, cancelar, validarDistribuicao };
