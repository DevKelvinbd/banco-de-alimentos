/**
 * Abre o banco SQLite e aplica o esquema.
 * Camada: dados. Só os arquivos de src/dados usam a conexão; rotas e
 * serviços nunca falam com o banco diretamente.
 */

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const ARQUIVO_PADRAO = 'banco.db';
const ESQUEMA = fs.readFileSync(path.join(__dirname, 'esquema.sql'), 'utf8');

/**
 * Abre um banco e garante que as tabelas existem.
 *
 * @param {string} arquivo caminho do arquivo, ou ':memory:' para um banco
 *   descartável (usado nos testes, para um teste não sujar o outro)
 * @returns {import('better-sqlite3').Database} conexão pronta para uso
 */
function abrirBanco(arquivo) {
  const banco = new Database(arquivo);

  // O SQLite ignora chaves estrangeiras por padrão; sem este PRAGMA os
  // REFERENCES do esquema seriam só documentação.
  banco.pragma('foreign_keys = ON');

  banco.exec(ESQUEMA);
  return banco;
}

let conexao;

/**
 * Devolve a conexão única da aplicação, abrindo na primeira chamada.
 * O caminho vem de BANCO_ARQUIVO (.env), para a configuração ficar fora
 * do código.
 *
 * @returns {import('better-sqlite3').Database} conexão compartilhada
 */
function obterBanco() {
  if (!conexao) {
    conexao = abrirBanco(process.env.BANCO_ARQUIVO || ARQUIVO_PADRAO);
  }
  return conexao;
}

/**
 * Executa a função dentro de uma transação da conexão da aplicação.
 *
 * Se a função lançar um erro, tudo o que ela gravou é desfeito (ROLLBACK) e
 * o erro segue adiante; se terminar bem, as gravações são confirmadas juntas.
 * Existe para o serviço conseguir conferir uma regra e gravar o resultado
 * como uma coisa só, sem precisar conhecer SQL.
 *
 * @template T
 * @param {() => T} operacao função síncrona com as leituras e gravações
 * @returns {T} o que a função devolver
 * @throws {Error} o mesmo erro lançado pela função, depois do ROLLBACK
 */
function emTransacao(operacao) {
  return obterBanco().transaction(operacao)();
}

module.exports = { abrirBanco, obterBanco, emTransacao };
