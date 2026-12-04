/**
 * Acesso à tabela usuarios.
 * Camada: dados. Só SQL, sem regra de negócio e sem nada de HTTP.
 */

const { obterBanco } = require('../banco/conexao');

/**
 * Busca um usuário pelo e-mail.
 *
 * @param {string} email e-mail já normalizado (minúsculas, sem espaços)
 * @returns {{id: number, nome: string, email: string, senha_hash: string, papel: string} | undefined}
 *   o usuário, ou undefined se não existir
 */
function buscarPorEmail(email) {
  // Parâmetro (?) em vez de colar o valor no texto: o e-mail vem do usuário
  // e, concatenado, permitiria injeção de SQL.
  return obterBanco()
    .prepare('SELECT id, nome, email, senha_hash, papel FROM usuarios WHERE email = ?')
    .get(email);
}

/**
 * Grava um usuário novo.
 *
 * @param {{nome: string, email: string, senhaHash: string, papel: string}} usuario
 *   dados já validados; senhaHash é o hash do bcrypt, nunca a senha
 * @returns {number} id do usuário criado
 * @throws {Error} com code SQLITE_CONSTRAINT_UNIQUE se o e-mail já existe
 */
function inserir({ nome, email, senhaHash, papel }) {
  const resultado = obterBanco()
    .prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)')
    .run(nome, email, senhaHash, papel);
  return Number(resultado.lastInsertRowid);
}

module.exports = { buscarPorEmail, inserir };
