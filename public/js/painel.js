/**
 * Comportamento do painel do coordenador: mostra os dois relatórios.
 * Camada: front end. Os totais já vêm somados do servidor (JOIN e agregação
 * em src/dados/relatorios.js); a tela só exibe.
 */

import { chamarApi, lerToken, ligarFormulario, mostrarMensagem, sair } from './api.js';

/**
 * Reúne os elementos dos quatro estados de um relatório.
 *
 * @param {string} prefixo começo dos ids no HTML ('est' ou 'fam')
 * @returns {{carregando: HTMLElement, mensagem: HTMLElement, vazio: HTMLElement, lista: HTMLElement, linhas: HTMLElement}}
 */
function elementosDe(prefixo) {
  const pegar = (nome) => document.querySelector(`#${prefixo}-${nome}`);
  return {
    carregando: pegar('carregando'),
    mensagem: pegar('mensagem'),
    vazio: pegar('vazio'),
    lista: pegar('lista'),
    linhas: pegar('linhas'),
  };
}

const estoque = elementosDe('est');
const familias = elementosDe('fam');
const campoMes = document.querySelector('#mes');

/**
 * Deixa visível só um dos quatro estados de um relatório.
 *
 * @param {ReturnType<typeof elementosDe>} secao relatório a alterar
 * @param {HTMLElement} visivel elemento do estado atual
 */
function mostrarEstado(secao, visivel) {
  for (const elemento of [secao.carregando, secao.mensagem, secao.vazio, secao.lista]) {
    elemento.hidden = elemento !== visivel;
  }
}

/**
 * Monta uma linha de tabela.
 *
 * Decisão de segurança: textContent, nunca innerHTML. Nome, categoria e
 * bairro foram digitados por alguém; como texto, o navegador não executa nada.
 *
 * @param {Array<string | number>} celulas valores na ordem das colunas; número fica alinhado à direita
 * @param {boolean} destacar marca a linha que pede atenção
 * @returns {HTMLTableRowElement} a linha pronta
 */
function criarLinha(celulas, destacar) {
  const linha = document.createElement('tr');
  for (const valor of celulas) {
    const celula = linha.insertCell();
    celula.textContent = valor;
    if (typeof valor === 'number') celula.className = 'numero';
  }
  if (destacar) linha.className = 'zerado';
  return linha;
}

/**
 * Busca um relatório e troca o estado: carregando → vazio, sucesso ou erro.
 *
 * @param {ReturnType<typeof elementosDe>} secao relatório a preencher
 * @param {string} caminho rota do relatório
 * @param {(dados: any) => HTMLTableRowElement[]} montarLinhas transforma a resposta em linhas
 */
async function carregar(secao, caminho, montarLinhas) {
  mostrarEstado(secao, secao.carregando);
  try {
    const novas = montarLinhas(await chamarApi(caminho));
    secao.linhas.replaceChildren(...novas);
    mostrarEstado(secao, novas.length === 0 ? secao.vazio : secao.lista);
  } catch (erro) {
    // 401: token vencido ou inválido. Só resta entrar de novo.
    if (erro.status === 401) return sair();
    // 403 cai aqui: quem decide que voluntário não lê relatório é o servidor,
    // e a tela mostra a recusa dele em vez de conferir o papel por conta própria.
    mostrarMensagem(secao.mensagem, erro.message, 'erro');
    mostrarEstado(secao, secao.mensagem);
  }
}

/** Busca a movimentação de cada alimento (entrou, saiu e saldo). */
function carregarEstoque() {
  return carregar(estoque, '/relatorios/estoque', (alimentos) =>
    alimentos.map((alimento) =>
      criarLinha(
        [alimento.nome, alimento.categoria, alimento.total_entradas, alimento.total_distribuido, alimento.saldo],
        // Sem saldo não há o que distribuir (regra 1).
        alimento.saldo === 0,
      ),
    ),
  );
}

/**
 * Busca o atendimento por família no mês escolhido.
 *
 * @param {string} [mes] mês no formato AAAA-MM; vazio deixa o servidor usar o mês corrente
 */
function carregarFamilias(mes) {
  // encodeURIComponent: o valor do campo vai na URL e não pode alterar o endereço.
  const caminho = mes ? `/relatorios/familias?mes=${encodeURIComponent(mes)}` : '/relatorios/familias';
  return carregar(familias, caminho, (resposta) => {
    // O servidor diz qual mês usou; o campo passa a mostrar esse mesmo mês.
    campoMes.value = resposta.mes;
    return resposta.familias.map((familia) =>
      criarLinha(
        [familia.responsavel, familia.bairro, familia.integrantes, familia.distribuicoes, familia.alimentos_distintos],
        // Família que não recebeu nada no mês é a que o coordenador procura.
        familia.distribuicoes === 0,
      ),
    );
  });
}

ligarFormulario({
  formulario: document.querySelector('#filtro'),
  botao: document.querySelector('#ver'),
  mensagem: familias.mensagem,
  textoEnviando: 'Buscando…',
  // A página continua aberta depois da busca, então o botão volta ao normal.
  religar: true,
  // Mês fora do formato: o servidor responde 400 e a mensagem dele aparece no estado de erro.
  aoEnviar: ({ mes }) => carregarFamilias(mes),
});

// Sem token nem adianta chamar a API.
if (lerToken()) {
  carregarEstoque();
  carregarFamilias();
} else {
  window.location.replace('/');
}
