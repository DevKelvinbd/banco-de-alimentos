/**
 * Comportamento da tela de cadastro de voluntário.
 * Camada: front end. Cria a conta e devolve a pessoa para o login.
 */

import { chamarApi, ligarFormulario } from './api.js';

ligarFormulario({
  formulario: document.querySelector('#formulario'),
  botao: document.querySelector('#enviar'),
  mensagem: document.querySelector('#mensagem'),
  textoEnviando: 'Cadastrando…',
  async aoEnviar({ nome, email, senha }) {
    // A validação de verdade é a do servidor; aqui só se repassa o que foi digitado.
    await chamarApi('/auth/cadastro', { metodo: 'POST', corpo: { nome, email, senha } });
    // Estado "sucesso": o login mostra a confirmação. Nada de dado pessoal na URL.
    window.location.assign('/?cadastro=ok');
  },
});
