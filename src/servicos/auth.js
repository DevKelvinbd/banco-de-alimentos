/**
 * Regras de cadastro de usuário.
 * Camada: serviços. Valida a entrada, aplica as regras e chama a camada de
 * dados; não conhece req nem res.
 */

const bcrypt = require('bcryptjs');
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

module.exports = { cadastrar, validarCadastro };
