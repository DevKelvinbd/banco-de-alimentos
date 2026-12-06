/**
 * Tratamento centralizado de erros e de rota inexistente.
 * Camada: HTTP (middlewares). É o único ponto que transforma erro em resposta.
 */

const { ErroHttp } = require('../erros');

/**
 * Responde 404 quando nenhuma rota da API atendeu a requisição.
 * Passa adiante como ErroHttp para a resposta sair no mesmo formato das demais.
 */
function rotaNaoEncontrada(req, res, next) {
  next(new ErroHttp(404, 'Rota não encontrada.'));
}

/**
 * Converte qualquer erro em resposta JSON `{ erro: mensagem }`.
 *
 * Decisão de segurança: só a mensagem de um ErroHttp chega ao cliente. Erro
 * inesperado vira 500 com texto genérico, porque a mensagem original pode
 * expor caminho de arquivo, SQL ou outro detalhe interno; ela fica no log.
 *
 * Os quatro parâmetros são obrigatórios: é pela aridade que o Express
 * reconhece um middleware de erro.
 */
// o parâmetro next não é usado, mas precisa existir (ver acima)
function tratarErros(erro, req, res, next) {
  if (erro instanceof ErroHttp) {
    return res.status(erro.status).json({ erro: erro.message });
  }

  // JSON malformado no corpo: o express.json() lança com status 400.
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'O corpo da requisição não é um JSON válido.' });
  }

  // Corpo acima do limite do express.json(): a falha é de quem enviou, não
  // do servidor, então responde 413 em vez de cair no 500 e sujar o log.
  if (erro.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'O corpo da requisição passa do tamanho permitido.' });
  }

  console.error(erro);
  return res.status(500).json({ erro: 'Erro interno do servidor.' });
}

module.exports = { rotaNaoEncontrada, tratarErros };
