/**
 * Comportamento da página inicial de quem está logado.
 * Camada: front end. Busca o perfil no servidor e mostra nome e papel.
 */

import { chamarApi, lerToken, mostrarMensagem, sair } from './api.js';

const NOMES_DOS_PAPEIS = { voluntario: 'voluntário', coordenador: 'coordenador' };

const carregando = document.querySelector('#carregando');
const mensagem = document.querySelector('#mensagem');
const perfil = document.querySelector('#perfil');
const linkPainel = document.querySelector('#link-painel');

document.querySelector('#sair').addEventListener('click', sair);

/** Busca o perfil e troca o estado da tela: carregando → sucesso ou erro. */
async function carregarPerfil() {
  try {
    // O nome e o papel vêm do servidor (pelo token), não de algo guardado no
    // navegador: o que está no navegador a pessoa consegue alterar.
    const usuario = await chamarApi('/auth/eu');
    document.querySelector('#nome').textContent = usuario.nome;
    document.querySelector('#papel').textContent = NOMES_DOS_PAPEIS[usuario.papel] ?? usuario.papel;
    // Esconder o link é só conveniência, para o voluntário não cair em uma
    // tela que vai recusar. A permissão de verdade é do servidor, que responde
    // 403 nos relatórios (src/rotas/relatorios.js).
    linkPainel.hidden = usuario.papel !== 'coordenador';
    perfil.hidden = false;
  } catch (erro) {
    // 401: token vencido ou inválido. Só resta entrar de novo.
    if (erro.status === 401) return sair();
    mostrarMensagem(mensagem, erro.message, 'erro');
  } finally {
    carregando.hidden = true;
  }
}

// Sem token nem adianta chamar a API.
if (lerToken()) carregarPerfil();
else window.location.replace('/');
