/**
 * Regras do cadastro de alimentos (os itens do estoque).
 * Camada: serviços. Valida a entrada, aplica as regras e chama a camada de
 * dados; não conhece req nem res.
 */

const { ErroHttp } = require('../erros');
const alimentos = require('../dados/alimentos');

const TAMANHO_MAXIMO_TEXTO = 60;
// As mesmas do CHECK da tabela: conferir aqui dá a mensagem certa (400) em
// vez de deixar o banco recusar com um erro genérico.
const UNIDADES = ['kg', 'litro', 'unidade', 'pacote'];
const NOME_REPETIDO = 'Já existe um alimento com este nome.';

/**
 * Confere o id recebido na URL.
 *
 * @param {unknown} valor texto vindo de req.params
 * @returns {number} o id como inteiro positivo
 * @throws {ErroHttp} 400 se não for um inteiro positivo
 */
function validarId(valor) {
  // Só dígitos: recusa "1abc", "-1", "1.5" e números absurdos de grandes.
  if (typeof valor !== 'string' || !/^[1-9]\d{0,9}$/.test(valor)) {
    throw new ErroHttp(400, 'O id deve ser um número inteiro positivo.');
  }
  return Number(valor);
}

/**
 * Confere e normaliza os campos de um alimento.
 *
 * Regra de negócio: a quantidade não é aceita aqui. O saldo só muda por
 * entrada de doação ou por distribuição, para todo movimento do estoque
 * ficar registrado com quem fez e quando.
 *
 * @param {unknown} entrada corpo da requisição, ainda sem confiança nenhuma
 * @returns {{nome: string, categoria: string, unidade: string}} campos prontos para uso
 * @throws {ErroHttp} 400 se algum campo falta, tem tipo errado ou foge do formato
 */
function validarAlimento(entrada) {
  const { nome, categoria, unidade } = entrada ?? {};

  if (typeof nome !== 'string' || typeof categoria !== 'string' || typeof unidade !== 'string') {
    throw new ErroHttp(400, 'Informe nome, categoria e unidade em texto.');
  }

  const limpos = { nome: nome.trim(), categoria: categoria.trim(), unidade: unidade.trim() };
  for (const campo of ['nome', 'categoria']) {
    if (limpos[campo].length < 2 || limpos[campo].length > TAMANHO_MAXIMO_TEXTO) {
      throw new ErroHttp(400, `O campo ${campo} deve ter de 2 a ${TAMANHO_MAXIMO_TEXTO} caracteres.`);
    }
  }
  if (!UNIDADES.includes(limpos.unidade)) {
    throw new ErroHttp(400, `A unidade deve ser uma destas: ${UNIDADES.join(', ')}.`);
  }
  return limpos;
}

/**
 * Procura outro alimento com o mesmo nome, sem diferenciar maiúsculas.
 *
 * A comparação é feita aqui, e não no SQL, porque o NOCASE do SQLite só
 * conhece as letras sem acento: para ele "Feijão" e "FEIJÃO" são diferentes.
 *
 * @param {string} nome nome já sem espaços nas pontas
 * @returns {{id: number, nome: string} | undefined} o alimento que já usa o nome, ou undefined
 */
function buscarNomeRepetido(nome) {
  const alvo = nome.toLocaleLowerCase('pt-BR');
  return alimentos.listar().find((item) => item.nome.toLocaleLowerCase('pt-BR') === alvo);
}

/**
 * Lista os alimentos com o saldo atual.
 *
 * @returns {Array<{id: number, nome: string, categoria: string, unidade: string, quantidade: number}>}
 */
function listar() {
  return alimentos.listar();
}

/**
 * Devolve um alimento.
 *
 * @param {unknown} idDaUrl id recebido na URL
 * @returns {{id: number, nome: string, categoria: string, unidade: string, quantidade: number}}
 * @throws {ErroHttp} 400 se o id é inválido; 404 se o alimento não existe
 */
function obter(idDaUrl) {
  const alimento = alimentos.buscarPorId(validarId(idDaUrl));
  if (!alimento) {
    throw new ErroHttp(404, 'Alimento não encontrado.');
  }
  return alimento;
}

/**
 * Cadastra um alimento, com saldo inicial 0.
 *
 * Regra de negócio: um alimento por nome ("Arroz" e "arroz" são o mesmo),
 * para o estoque de um item não ficar dividido em dois cadastros.
 *
 * @param {unknown} entrada corpo da requisição ({nome, categoria, unidade})
 * @returns {{id: number, nome: string, categoria: string, unidade: string, quantidade: number}} o alimento criado
 * @throws {ErroHttp} 400 se a entrada é inválida; 409 se o nome já existe
 */
function criar(entrada) {
  const dados = validarAlimento(entrada);
  if (buscarNomeRepetido(dados.nome)) {
    throw new ErroHttp(409, NOME_REPETIDO);
  }
  try {
    const id = alimentos.inserir(dados);
    return { id, ...dados, quantidade: 0 };
  } catch (erro) {
    // Outro cadastro com o nome idêntico entrou entre a consulta e o INSERT:
    // nesse caso quem recusa é o UNIQUE do banco.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ErroHttp(409, NOME_REPETIDO);
    }
    throw erro;
  }
}

module.exports = { listar, obter, criar, validarAlimento, validarId };
