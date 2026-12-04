/**
 * Seed: apaga os dados e grava um conjunto de demonstração.
 * Camada: dados. Roda com `npm run seed`; os testes chamam `semear` direto
 * em um banco em memória.
 */

const bcrypt = require('bcryptjs');

// Custo do bcrypt: 10 rodadas é o padrão da biblioteca, lento o bastante
// para dificultar força bruta e rápido o bastante para o login.
const CUSTO_HASH = 10;

// Senhas de demonstração: existem só para o professor entrar no sistema e
// estão no README. No banco entra apenas o hash.
const USUARIOS = [
  { nome: 'Clara Coordenadora', email: 'coordenadora@banco.local', senha: 'coordenadora123', papel: 'coordenador' },
  { nome: 'Vitor Voluntário', email: 'vitor@banco.local', senha: 'voluntario123', papel: 'voluntario' },
  { nome: 'Vera Voluntária', email: 'vera@banco.local', senha: 'voluntaria123', papel: 'voluntario' },
];

const ALIMENTOS = [
  { nome: 'Arroz', categoria: 'grãos', unidade: 'kg' },
  { nome: 'Feijão', categoria: 'grãos', unidade: 'kg' },
  { nome: 'Leite', categoria: 'laticínios', unidade: 'litro' },
  { nome: 'Macarrão', categoria: 'massas', unidade: 'pacote' },
  { nome: 'Óleo de soja', categoria: 'óleos', unidade: 'litro' },
  // Sem entradas de propósito: mostra o estoque zerado na tela.
  { nome: 'Sardinha em lata', categoria: 'enlatados', unidade: 'unidade' },
];

const FAMILIAS = [
  { responsavel: 'Maria das Dores', bairro: 'Centro', integrantes: 5 },
  { responsavel: 'José Raimundo', bairro: 'Campo Novo', integrantes: 3 },
  { responsavel: 'Francisca Lima', bairro: 'Alto São Francisco', integrantes: 6 },
];

// Os índices apontam para as listas acima (alimento, usuário, família).
const ENTRADAS = [
  { alimento: 0, quantidade: 50, doador: 'Mercadinho São José', usuario: 1 },
  { alimento: 1, quantidade: 30, doador: 'Paróquia do Centro', usuario: 1 },
  { alimento: 2, quantidade: 24, doador: null, usuario: 2 },
  { alimento: 3, quantidade: 40, doador: 'Campanha da faculdade', usuario: 2 },
  { alimento: 4, quantidade: 12, doador: null, usuario: 0 },
  { alimento: 0, quantidade: 20, doador: 'Campanha da faculdade', usuario: 0 },
];

// A primeira família já tem 2 distribuições no mês corrente: serve para
// demonstrar a regra do limite mensal recusando a terceira.
const DISTRIBUICOES = [
  { familia: 0, alimento: 0, quantidade: 10, usuario: 1, horas: 1 },
  { familia: 0, alimento: 1, quantidade: 5, usuario: 1, horas: 2 },
  { familia: 1, alimento: 2, quantidade: 6, usuario: 2, horas: 3 },
  { familia: 2, alimento: 3, quantidade: 8, usuario: 2, horas: 4 },
];

/**
 * Soma as quantidades das movimentações de um alimento.
 * @param {{alimento: number, quantidade: number}[]} movimentacoes entradas ou distribuições
 * @param {number} indiceAlimento posição do alimento na lista ALIMENTOS
 * @returns {number} total movimentado
 */
function somarDoAlimento(movimentacoes, indiceAlimento) {
  return movimentacoes
    .filter((movimentacao) => movimentacao.alimento === indiceAlimento)
    .reduce((total, movimentacao) => total + movimentacao.quantidade, 0);
}

/**
 * Apaga tudo e grava os dados de demonstração.
 *
 * Roda em uma transação: se qualquer INSERT falhar, o banco volta ao estado
 * anterior em vez de ficar pela metade. O saldo de cada alimento é calculado
 * (entradas menos distribuições) para o estoque inicial ser coerente com o
 * histórico.
 *
 * @param {import('better-sqlite3').Database} banco conexão já com o esquema
 * @returns {{usuarios: number, alimentos: number, familias: number, entradas: number, distribuicoes: number}}
 *   quantas linhas foram gravadas em cada tabela
 * @throws {Error} se alguma restrição do esquema recusar um dado
 */
function semear(banco) {
  const gravar = banco.transaction(() => {
    // Ordem de exclusão: primeiro quem tem chave estrangeira, depois os pais.
    ['distribuicoes', 'entradas', 'familias', 'alimentos', 'usuarios'].forEach((tabela) => {
      banco.exec(`DELETE FROM ${tabela}`);
    });

    // Todas as consultas usam parâmetros (?): o valor nunca é colado no SQL.
    const inserirUsuario = banco.prepare(
      'INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)',
    );
    const idsUsuarios = USUARIOS.map(
      (u) => inserirUsuario.run(u.nome, u.email, bcrypt.hashSync(u.senha, CUSTO_HASH), u.papel).lastInsertRowid,
    );

    const inserirAlimento = banco.prepare(
      'INSERT INTO alimentos (nome, categoria, unidade, quantidade) VALUES (?, ?, ?, ?)',
    );
    const idsAlimentos = ALIMENTOS.map((a, indice) => {
      const saldo = somarDoAlimento(ENTRADAS, indice) - somarDoAlimento(DISTRIBUICOES, indice);
      return inserirAlimento.run(a.nome, a.categoria, a.unidade, saldo).lastInsertRowid;
    });

    const inserirFamilia = banco.prepare(
      'INSERT INTO familias (responsavel, bairro, integrantes) VALUES (?, ?, ?)',
    );
    const idsFamilias = FAMILIAS.map(
      (f) => inserirFamilia.run(f.responsavel, f.bairro, f.integrantes).lastInsertRowid,
    );

    const inserirEntrada = banco.prepare(
      'INSERT INTO entradas (alimento_id, quantidade, doador, registrado_por) VALUES (?, ?, ?, ?)',
    );
    ENTRADAS.forEach((e) => {
      inserirEntrada.run(idsAlimentos[e.alimento], e.quantidade, e.doador, idsUsuarios[e.usuario]);
    });

    // Datas no início do mês corrente, para o limite mensal valer em
    // qualquer dia em que o seed for executado.
    const inserirDistribuicao = banco.prepare(
      `INSERT INTO distribuicoes (familia_id, alimento_id, quantidade, registrado_por, registrado_em)
       VALUES (?, ?, ?, ?, datetime('now', 'start of month', ?))`,
    );
    DISTRIBUICOES.forEach((d) => {
      inserirDistribuicao.run(
        idsFamilias[d.familia],
        idsAlimentos[d.alimento],
        d.quantidade,
        idsUsuarios[d.usuario],
        `+${d.horas} hours`,
      );
    });
  });

  gravar();

  return {
    usuarios: USUARIOS.length,
    alimentos: ALIMENTOS.length,
    familias: FAMILIAS.length,
    entradas: ENTRADAS.length,
    distribuicoes: DISTRIBUICOES.length,
  };
}

// Só executa quando chamado pela linha de comando (npm run seed), não quando
// um teste importa o arquivo.
if (require.main === module) {
  require('dotenv').config();
  const { obterBanco } = require('./conexao');
  const total = semear(obterBanco());
  console.log('Banco populado:', total);
}

module.exports = { semear, USUARIOS };
