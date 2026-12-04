/**
 * Autenticação por token e autorização por papel.
 * Camada: HTTP (middlewares). Lê o cabeçalho, pede ao serviço a conferência
 * do token e deixa em req.usuario quem fez a requisição.
 */

const { ErroHttp } = require('../erros');
const servicoAuth = require('../servicos/auth');

const PREFIXO = 'Bearer ';

/**
 * Exige um token válido no cabeçalho `Authorization: Bearer <token>`.
 *
 * Decisão de segurança: a identidade vem só do token assinado pelo servidor.
 * As rotas usam req.usuario.id, e não um id enviado pelo cliente, para
 * ninguém agir em nome de outra pessoa.
 *
 * @throws {ErroHttp} 401 se o cabeçalho falta ou o token não é válido
 */
function autenticar(req, res, next) {
  const cabecalho = req.get('Authorization') || '';
  if (!cabecalho.startsWith(PREFIXO)) {
    throw new ErroHttp(401, 'Envie o token de acesso no cabeçalho Authorization.');
  }
  req.usuario = servicoAuth.verificarToken(cabecalho.slice(PREFIXO.length).trim());
  next();
}

/**
 * Cria um middleware que só deixa passar os papéis informados.
 * Deve vir depois de `autenticar`, que é quem preenche req.usuario.
 *
 * @param {...string} papeis papéis autorizados (ex.: 'coordenador')
 * @returns {import('express').RequestHandler} middleware de autorização
 * @throws {ErroHttp} 403 se o papel do token não está entre os autorizados
 */
function exigirPapel(...papeis) {
  return (req, res, next) => {
    // 403, e não 401: a pessoa está identificada, só não tem permissão.
    if (!req.usuario || !papeis.includes(req.usuario.papel)) {
      throw new ErroHttp(403, 'Seu papel não tem permissão para esta ação.');
    }
    next();
  };
}

module.exports = { autenticar, exigirPapel };
