/**
 * Comportamento da tela de estoque.
 * Camada: front end. Busca os alimentos em GET /api/alimentos e mostra o
 * saldo de cada um, passando pelos quatro estados da tela.
 */

import { chamarApi, lerToken, mostrarMensagem, sair } from './api.js';

const carregando = document.querySelector('#carregando');
const mensagem = document.querySelector('#mensagem');
const vazio = document.querySelector('#vazio');
const tabela = document.querySelector('#tabela');
const linhas = document.querySelector('#linhas');
const atualizar = document.querySelector('#atualizar');

/**
 * Deixa visível só o elemento do estado atual e esconde os outros três,
 * para a tela nunca mostrar dois estados ao mesmo tempo.
 *
 * @param {HTMLElement} visivel elemento do estado atual
 */
function mostrarEstado(visivel) {
  for (const elemento of [carregando, mensagem, vazio, tabela]) {
    elemento.hidden = elemento !== visivel;
  }
}

/**
 * Monta a linha da tabela de um alimento.
 *
 * Decisão de segurança: textContent, nunca innerHTML. O nome e a categoria
 * foram digitados por alguém; como texto, o navegador não executa nada.
 *
 * @param {{nome: string, categoria: string, unidade: string, quantidade: number}} alimento item devolvido pela API
 * @returns {HTMLTableRowElement} a linha pronta
 */
function criarLinha(alimento) {
  const linha = document.createElement('tr');
  const celulas = [alimento.nome, alimento.categoria, `${alimento.quantidade} ${alimento.unidade}`];
  celulas.forEach((texto, indice) => {
    const celula = document.createElement('td');
    celula.textContent = texto;
    if (indice === 2) celula.className = 'numero';
    linha.append(celula);
  });
  // Saldo zerado ganha destaque: é o que não dá para distribuir (regra 1).
  if (alimento.quantidade === 0) linha.className = 'zerado';
  return linha;
}

/** Busca o estoque e troca o estado da tela: carregando → sucesso, vazio ou erro. */
async function carregarEstoque() {
  // O botão fica desligado durante a busca: dois cliques não viram dois pedidos.
  atualizar.disabled = true;
  mostrarEstado(carregando);
  try {
    const alimentos = await chamarApi('/alimentos');
    if (alimentos.length === 0) {
      mostrarEstado(vazio);
    } else {
      // replaceChildren troca as linhas antigas de uma vez, sem acumular a cada atualização.
      linhas.replaceChildren(...alimentos.map(criarLinha));
      mostrarEstado(tabela);
    }
  } catch (erro) {
    // 401: token vencido ou inválido. Só resta entrar de novo.
    if (erro.status === 401) return sair();
    mostrarMensagem(mensagem, erro.message, 'erro');
    mostrarEstado(mensagem);
  } finally {
    atualizar.disabled = false;
  }
}

atualizar.addEventListener('click', carregarEstoque);

// Sem token nem adianta chamar a API.
if (lerToken()) carregarEstoque();
else window.location.replace('/');
