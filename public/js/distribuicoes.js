/**
 * Comportamento da tela de distribuições: registra, lista e cancela.
 * Camada: front end. As regras (estoque, limite mensal, quem pode cancelar)
 * são do servidor; a tela só mostra a resposta dele.
 */

import { chamarApi, lerToken, ligarFormulario, mostrarMensagem, sair } from './api.js';

const formulario = document.querySelector('#formulario');
const mensagem = document.querySelector('#mensagem');
const carregando = document.querySelector('#carregando');
const mensagemLista = document.querySelector('#mensagem-lista');
const vazio = document.querySelector('#vazio');
const lista = document.querySelector('#lista');
const linhas = document.querySelector('#linhas');

/**
 * Deixa visível só um dos quatro estados da lista.
 *
 * @param {HTMLElement} visivel elemento do estado atual (carregando, erro, vazio ou lista)
 */
function mostrarEstado(visivel) {
  for (const elemento of [carregando, mensagemLista, vazio, lista]) {
    elemento.hidden = elemento !== visivel;
  }
}

/**
 * Trata o erro de uma chamada: 401 manda para o login, o resto vira mensagem.
 *
 * @param {Error & {status?: number}} erro erro lançado por chamarApi
 * @param {HTMLElement} destino parágrafo que recebe a mensagem
 */
function tratarErro(erro, destino) {
  // 401: token vencido ou inválido. Só resta entrar de novo.
  if (erro.status === 401) return sair();
  mostrarMensagem(destino, erro.message, 'erro');
}

/**
 * Converte a data gravada pelo banco (texto em UTC) para o horário local.
 *
 * @param {string} texto data no formato AAAA-MM-DD HH:MM:SS
 * @returns {string} data e hora no formato brasileiro
 */
function formatarData(texto) {
  // O "Z" avisa que o texto está em UTC; sem ele o navegador leria como hora local.
  return new Date(`${texto.replace(' ', 'T')}Z`).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Troca as opções de um <select>, mantendo a escolha atual se ela ainda existir.
 *
 * @param {HTMLSelectElement} campo select a preencher
 * @param {Array<{id: number, texto: string}>} opcoes itens vindos da API
 */
function preencherSelect(campo, opcoes) {
  const escolhido = campo.value;
  const primeira = new Option('Selecione…', '');
  // Decisão de segurança: new Option grava o texto como texto (igual a
  // textContent), então um nome com "<script>" aparece escrito e não executa.
  campo.replaceChildren(primeira, ...opcoes.map(({ id, texto }) => new Option(texto, String(id))));
  campo.value = opcoes.some(({ id }) => String(id) === escolhido) ? escolhido : '';
}

/** Busca famílias e alimentos e preenche os dois selects do formulário. */
async function carregarOpcoes() {
  try {
    const [familias, alimentos] = await Promise.all([chamarApi('/familias'), chamarApi('/alimentos')]);
    preencherSelect(
      formulario.familiaId,
      familias.map((familia) => ({ id: familia.id, texto: `${familia.responsavel} (${familia.bairro})` })),
    );
    // O saldo aparece só para orientar: quem decide se há estoque é o servidor.
    preencherSelect(
      formulario.alimentoId,
      alimentos.map((alimento) => ({
        id: alimento.id,
        texto: `${alimento.nome} (${alimento.quantidade} ${alimento.unidade} em estoque)`,
      })),
    );
  } catch (erro) {
    tratarErro(erro, mensagem);
  }
}

/**
 * Cancela uma distribuição a partir do botão da linha.
 *
 * @param {number} id id da distribuição
 * @param {HTMLButtonElement} botao botão clicado
 */
async function cancelar(id, botao) {
  if (!window.confirm('Cancelar esta distribuição? A quantidade volta ao estoque.')) return;
  // Proteção contra clique duplo: desligado até a resposta chegar, para o
  // mesmo cancelamento não sair duas vezes.
  botao.disabled = true;
  botao.textContent = 'Cancelando…';
  try {
    await chamarApi(`/distribuicoes/${id}`, { metodo: 'DELETE' });
    // O saldo mudou: a lista e os selects são buscados de novo no servidor.
    await Promise.all([carregarLista(), carregarOpcoes()]);
  } catch (erro) {
    botao.disabled = false;
    botao.textContent = 'Cancelar';
    tratarErro(erro, mensagemLista);
  }
}

/**
 * Monta a linha da tabela de uma distribuição.
 *
 * @param {object} distribuicao item devolvido por GET /api/distribuicoes
 * @returns {HTMLTableRowElement} a linha pronta
 */
function criarLinha(distribuicao) {
  const linha = document.createElement('tr');
  const textos = [
    distribuicao.familia,
    distribuicao.alimento,
    `${distribuicao.quantidade} ${distribuicao.unidade}`,
    formatarData(distribuicao.registrado_em),
    distribuicao.registrado_por,
  ];
  for (const texto of textos) {
    // Decisão de segurança: dado da API entra com textContent, nunca innerHTML.
    linha.insertCell().textContent = texto;
  }

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'secundario pequeno';
  botao.textContent = 'Cancelar';
  botao.addEventListener('click', () => cancelar(distribuicao.id, botao));
  linha.insertCell().append(botao);
  return linha;
}

/** Busca as distribuições e troca o estado da lista: carregando → vazio, sucesso ou erro. */
async function carregarLista() {
  try {
    // O servidor já devolve só o que este usuário pode ver (REGRA 3): as do
    // próprio voluntário, ou todas para o coordenador.
    const distribuicoes = await chamarApi('/distribuicoes');
    linhas.replaceChildren(...distribuicoes.map(criarLinha));
    mostrarEstado(distribuicoes.length === 0 ? vazio : lista);
  } catch (erro) {
    mostrarEstado(mensagemLista);
    tratarErro(erro, mensagemLista);
  }
}

ligarFormulario({
  formulario,
  botao: document.querySelector('#enviar'),
  mensagem,
  textoEnviando: 'Registrando…',
  // A página não troca depois do envio, então o botão volta ao normal.
  religar: true,
  async aoEnviar({ familiaId, alimentoId, quantidade }) {
    // Os campos chegam como texto e a API exige números. Campo vazio vira 0 e
    // o servidor responde 400 com a mensagem certa.
    const corpo = { familiaId: Number(familiaId), alimentoId: Number(alimentoId), quantidade: Number(quantidade) };
    try {
      await chamarApi('/distribuicoes', { metodo: 'POST', corpo });
    } catch (erro) {
      if (erro.status === 401) return sair();
      // 400, 404 e 409 (estoque insuficiente, limite do mês): ligarFormulario mostra a mensagem do servidor.
      throw erro;
    }
    formulario.reset();
    mostrarMensagem(mensagem, 'Distribuição registrada.', 'sucesso');
    await Promise.all([carregarLista(), carregarOpcoes()]);
  },
});

// Sem token nem adianta chamar a API.
if (lerToken()) {
  carregarOpcoes();
  carregarLista();
} else {
  window.location.replace('/');
}
