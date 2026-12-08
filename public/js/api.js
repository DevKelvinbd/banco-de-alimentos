/**
 * Funções compartilhadas pelas telas: chamada à API, sessão e mensagens.
 * Camada: front end. Nenhuma regra de negócio mora aqui; o servidor confere
 * tudo de novo.
 */

const CHAVE_TOKEN = 'banco-alimentos.token';

/**
 * Guarda o token recebido no login.
 *
 * sessionStorage, e não localStorage: o token some quando a aba fecha, o que
 * encurta o tempo em que ele fica exposto em um computador compartilhado.
 *
 * @param {string} token JWT devolvido por POST /api/auth/login
 */
export function guardarToken(token) {
  sessionStorage.setItem(CHAVE_TOKEN, token);
}

/** @returns {string | null} o token da sessão, ou null se ninguém entrou */
export function lerToken() {
  return sessionStorage.getItem(CHAVE_TOKEN);
}

/** Apaga o token e volta para a tela de login. */
export function sair() {
  sessionStorage.removeItem(CHAVE_TOKEN);
  window.location.assign('/');
}

/**
 * Chama a API e devolve o corpo já convertido.
 *
 * @param {string} caminho rota a partir de /api, por exemplo '/auth/login'
 * @param {{metodo?: string, corpo?: object}} [opcoes] método HTTP e corpo em objeto
 * @returns {Promise<any>} corpo da resposta (null quando a resposta é 204)
 * @throws {Error} com a mensagem do servidor e a propriedade `status`; status 0 se a rede falhou
 */
export async function chamarApi(caminho, { metodo = 'GET', corpo } = {}) {
  const cabecalhos = {};
  const token = lerToken();
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  if (corpo) cabecalhos['Content-Type'] = 'application/json';

  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    // fetch só rejeita quando não houve resposta nenhuma (servidor fora do ar, sem rede).
    const erro = new Error('Não foi possível falar com o servidor. Confira sua conexão e tente de novo.');
    erro.status = 0;
    throw erro;
  }

  if (resposta.status === 204) return null;

  // Uma resposta que não é JSON (por exemplo, erro de um proxy) vira objeto vazio.
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const erro = new Error(dados.erro || 'Algo deu errado. Tente de novo.');
    erro.status = resposta.status;
    throw erro;
  }
  return dados;
}

/**
 * Mostra uma mensagem de erro ou de sucesso em um elemento da página.
 *
 * Decisão de segurança: textContent, nunca innerHTML. A mensagem pode conter
 * texto digitado por alguém (um nome de alimento, por exemplo); com
 * textContent o navegador mostra o texto como texto e não executa nada.
 *
 * @param {HTMLElement} elemento parágrafo que recebe a mensagem
 * @param {string} texto mensagem a exibir
 * @param {'erro' | 'sucesso'} tipo define a cor
 */
export function mostrarMensagem(elemento, texto, tipo) {
  elemento.textContent = texto;
  elemento.className = `mensagem ${tipo}`;
  elemento.hidden = false;
}

/**
 * Liga um formulário a uma função de envio, cuidando dos estados da tela.
 *
 * Proteção contra clique duplo: o botão fica desligado do primeiro clique
 * até a resposta chegar, então o mesmo envio não sai duas vezes.
 *
 * @param {object} opcoes
 * @param {HTMLFormElement} opcoes.formulario formulário da tela
 * @param {HTMLButtonElement} opcoes.botao botão de envio
 * @param {HTMLElement} opcoes.mensagem parágrafo das mensagens
 * @param {string} opcoes.textoEnviando texto do botão durante a espera
 * @param {(campos: Record<string, string>) => Promise<void>} opcoes.aoEnviar faz a chamada; se lançar, a mensagem do erro é exibida
 * @param {boolean} [opcoes.religar] religa o botão também depois do sucesso; para telas que continuam abertas após o envio
 */
export function ligarFormulario({ formulario, botao, mensagem, textoEnviando, aoEnviar, religar = false }) {
  const textoOriginal = botao.textContent;

  formulario.addEventListener('submit', async (evento) => {
    // Sem isto o navegador recarregaria a página enviando os campos na URL.
    evento.preventDefault();
    if (botao.disabled) return;

    // Estado "carregando".
    botao.disabled = true;
    botao.textContent = textoEnviando;
    mensagem.hidden = true;

    // No login e no cadastro o botão segue desligado após o sucesso, porque a
    // página vai trocar; com religar, ele volta quando a resposta chega.
    let voltarBotao = religar;
    try {
      await aoEnviar(Object.fromEntries(new FormData(formulario)));
    } catch (erro) {
      // Estado "erro": a mensagem vem do servidor ({ erro }) ou da falha de rede.
      mostrarMensagem(mensagem, erro.message, 'erro');
      voltarBotao = true;
    }
    if (voltarBotao) {
      botao.disabled = false;
      botao.textContent = textoOriginal;
    }
  });
}
