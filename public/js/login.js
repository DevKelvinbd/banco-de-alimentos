/**
 * Comportamento da tela de login.
 * Camada: front end. Envia e-mail e senha, guarda o token e segue para o início.
 */

import { chamarApi, guardarToken, lerToken, ligarFormulario, mostrarMensagem } from './api.js';

// Quem já entrou não precisa ver o login de novo.
if (lerToken()) window.location.replace('/inicio.html');

const mensagem = document.querySelector('#mensagem');

// A tela de cadastro manda para cá com ?cadastro=ok depois de criar a conta.
if (new URLSearchParams(window.location.search).get('cadastro') === 'ok') {
  mostrarMensagem(mensagem, 'Cadastro feito. Entre com seu e-mail e sua senha.', 'sucesso');
}

ligarFormulario({
  formulario: document.querySelector('#formulario'),
  botao: document.querySelector('#enviar'),
  mensagem,
  textoEnviando: 'Entrando…',
  async aoEnviar({ email, senha }) {
    const { token } = await chamarApi('/auth/login', { metodo: 'POST', corpo: { email, senha } });
    guardarToken(token);
    // Estado "sucesso": o botão segue desligado até a página trocar.
    window.location.assign('/inicio.html');
  },
});
