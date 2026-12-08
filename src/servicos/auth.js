/**
 * Regras de cadastro, login e token de acesso.
 * Camada: serviços. Valida a entrada, aplica as regras e chama a camada de
 * dados; não conhece req nem res.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ErroHttp } = require('../erros');
const usuarios = require('../dados/usuarios');

const CUSTO_HASH = 10;
const TAMANHO_MINIMO_SENHA = 8;
// O bcrypt só considera os primeiros 72 bytes: aceitar mais daria a falsa
// impressão de que o restante da senha conta.
const TAMANHO_MAXIMO_SENHA = 72;
const TAMANHO_MAXIMO_NOME = 80;
const TAMANHO_MAXIMO_EMAIL = 120;
const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Todo cadastro público nasce voluntário. Coordenador só é criado pelo seed.
const PAPEL_DO_CADASTRO = 'voluntario';

const VALIDADE_PADRAO_TOKEN = '2h';
// Fixar o algoritmo impede que um token forjado escolha outro (ou nenhum).
const ALGORITMO_TOKEN = 'HS256';
// Hash de uma senha qualquer, comparado quando o e-mail não existe: assim a
// resposta demora o mesmo com ou sem cadastro e não revela quais e-mails existem.
const HASH_DE_DESPISTE = bcrypt.hashSync('senha-que-ninguem-usa', CUSTO_HASH);

/**
 * Confere e normaliza os campos do cadastro.
 *
 * @param {unknown} entrada corpo da requisição, ainda sem confiança nenhuma
 * @returns {{nome: string, email: string, senha: string}} campos prontos para uso
 * @throws {ErroHttp} 400 se algum campo falta, tem tipo errado ou foge do formato
 */
function validarCadastro(entrada) {
  const { nome, email, senha } = entrada ?? {};

  if (typeof nome !== 'string' || typeof email !== 'string' || typeof senha !== 'string') {
    throw new ErroHttp(400, 'Informe nome, e-mail e senha em texto.');
  }

  const nomeLimpo = nome.trim();
  if (nomeLimpo.length < 2 || nomeLimpo.length > TAMANHO_MAXIMO_NOME) {
    throw new ErroHttp(400, `O nome deve ter de 2 a ${TAMANHO_MAXIMO_NOME} caracteres.`);
  }

  // Minúsculas para "Ana@x.com" e "ana@x.com" serem a mesma conta.
  const emailLimpo = email.trim().toLowerCase();
  if (emailLimpo.length > TAMANHO_MAXIMO_EMAIL || !FORMATO_EMAIL.test(emailLimpo)) {
    throw new ErroHttp(400, 'Informe um e-mail válido.');
  }

  if (senha.length < TAMANHO_MINIMO_SENHA || Buffer.byteLength(senha) > TAMANHO_MAXIMO_SENHA) {
    throw new ErroHttp(400, `A senha deve ter de ${TAMANHO_MINIMO_SENHA} a ${TAMANHO_MAXIMO_SENHA} caracteres.`);
  }

  return { nome: nomeLimpo, email: emailLimpo, senha };
}

/**
 * Cadastra um voluntário.
 *
 * Regra de negócio: um cadastro por e-mail. O serviço consulta antes para
 * dar a mensagem certa, mas quem garante é o UNIQUE do banco: duas
 * requisições simultâneas passariam pela consulta, e só uma passa pelo INSERT.
 *
 * Decisões de segurança: a senha vira hash do bcrypt antes de chegar ao
 * banco; o papel não é lido da entrada (senão qualquer pessoa se cadastraria
 * como coordenador); o hash nunca volta na resposta.
 *
 * @param {unknown} entrada corpo da requisição ({nome, email, senha})
 * @returns {Promise<{id: number, nome: string, email: string, papel: string}>} o usuário criado
 * @throws {ErroHttp} 400 se a entrada é inválida; 409 se o e-mail já tem cadastro
 */
async function cadastrar(entrada) {
  const { nome, email, senha } = validarCadastro(entrada);

  if (usuarios.buscarPorEmail(email)) {
    throw new ErroHttp(409, 'Já existe um cadastro com este e-mail.');
  }

  const senhaHash = await bcrypt.hash(senha, CUSTO_HASH);

  try {
    const id = usuarios.inserir({ nome, email, senhaHash, papel: PAPEL_DO_CADASTRO });
    return { id, nome, email, papel: PAPEL_DO_CADASTRO };
  } catch (erro) {
    // Outro cadastro com o mesmo e-mail entrou entre a consulta e o INSERT.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ErroHttp(409, 'Já existe um cadastro com este e-mail.');
    }
    throw erro;
  }
}

/**
 * Lê o segredo do JWT do ambiente.
 *
 * Decisão de segurança: o segredo só existe em process.env (arquivo .env,
 * fora do repositório). Sem ele o servidor recusa em vez de assinar com um
 * valor padrão que qualquer pessoa leria no código.
 *
 * @returns {string} o segredo configurado
 * @throws {Error} se JWT_SEGREDO não está definido (vira 500 genérico)
 */
function obterSegredo() {
  const segredo = process.env.JWT_SEGREDO;
  if (!segredo) {
    throw new Error('JWT_SEGREDO não está definido no ambiente.');
  }
  return segredo;
}

/**
 * Assina um token de acesso para o usuário.
 *
 * @param {{id: number, papel: string}} usuario quem o token representa
 * @returns {string} JWT com o id em `sub`, o papel e a validade
 * @throws {Error} se JWT_SEGREDO não está definido
 */
function emitirToken({ id, papel }) {
  return jwt.sign({ papel }, obterSegredo(), {
    subject: String(id),
    algorithm: ALGORITMO_TOKEN,
    expiresIn: process.env.JWT_EXPIRA_EM || VALIDADE_PADRAO_TOKEN,
  });
}

/**
 * Confere a assinatura e a validade de um token.
 *
 * @param {string} token JWT recebido no cabeçalho Authorization
 * @returns {{id: number, papel: string}} quem fez a requisição
 * @throws {ErroHttp} 401 se o token é inválido, adulterado ou expirou
 */
function verificarToken(token) {
  const segredo = obterSegredo();
  try {
    const dados = jwt.verify(token, segredo, { algorithms: [ALGORITMO_TOKEN] });
    return { id: Number(dados.sub), papel: dados.papel };
  } catch {
    throw new ErroHttp(401, 'Token inválido ou expirado.');
  }
}

/**
 * Autentica um usuário por e-mail e senha.
 *
 * Decisão de segurança: e-mail desconhecido e senha errada dão a mesma
 * resposta (401, mesmo texto), para o login não servir de consulta de quais
 * e-mails têm cadastro.
 *
 * @param {unknown} entrada corpo da requisição ({email, senha})
 * @returns {Promise<{token: string, usuario: {id: number, nome: string, email: string, papel: string}}>}
 *   o token de acesso e os dados públicos do usuário
 * @throws {ErroHttp} 400 se falta e-mail ou senha em texto; 401 se as credenciais não conferem
 */
async function entrar(entrada) {
  const { email, senha } = entrada ?? {};
  if (typeof email !== 'string' || typeof senha !== 'string' || !email.trim() || !senha) {
    throw new ErroHttp(400, 'Informe e-mail e senha em texto.');
  }

  const usuario = usuarios.buscarPorEmail(email.trim().toLowerCase());
  const senhaConfere = await bcrypt.compare(senha, usuario ? usuario.senha_hash : HASH_DE_DESPISTE);
  if (!usuario || !senhaConfere) {
    throw new ErroHttp(401, 'E-mail ou senha incorretos.');
  }

  const { id, nome, papel } = usuario;
  return { token: emitirToken({ id, papel }), usuario: { id, nome, email: usuario.email, papel } };
}

/**
 * Devolve os dados públicos de quem está autenticado.
 *
 * @param {number} id id do usuário, vindo do token
 * @returns {{id: number, nome: string, email: string, papel: string}} o usuário, sem o hash
 * @throws {ErroHttp} 401 se o usuário do token não existe mais
 */
function obterPerfil(id) {
  const usuario = usuarios.buscarPorId(id);
  if (!usuario) {
    throw new ErroHttp(401, 'Token inválido ou expirado.');
  }
  return usuario;
}

module.exports = { cadastrar, validarCadastro, entrar, emitirToken, verificarToken, obterPerfil };
