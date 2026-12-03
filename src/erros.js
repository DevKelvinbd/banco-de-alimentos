/**
 * Erros da aplicação que carregam o status HTTP da resposta.
 * Camada: compartilhada. Os serviços lançam, o middleware de erros traduz.
 */

/**
 * Erro previsto pela aplicação (entrada inválida, regra violada, recurso
 * inexistente). Ter uma classe própria permite ao middleware distinguir o
 * que pode ser mostrado ao cliente do que é falha interna.
 */
class ErroHttp extends Error {
  /**
   * @param {number} status   código HTTP da resposta (400, 404, 409…)
   * @param {string} mensagem texto seguro para devolver ao cliente
   */
  constructor(status, mensagem) {
    super(mensagem);
    this.name = 'ErroHttp';
    this.status = status;
  }
}

module.exports = { ErroHttp };
