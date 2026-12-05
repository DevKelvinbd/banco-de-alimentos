/**
 * Monta a aplicação Express: middlewares globais, rotas e tratamento de erros.
 * Camada: HTTP. Não abre porta, para os testes poderem subir a aplicação
 * em uma porta livre sem depender do servidor real.
 */

const path = require('node:path');
const express = require('express');
const rotasSaude = require('./rotas/saude');
const rotasAuth = require('./rotas/auth');
const rotasAlimentos = require('./rotas/alimentos');
const rotasFamilias = require('./rotas/familias');
const rotasEntradas = require('./rotas/entradas');
const rotasDistribuicoes = require('./rotas/distribuicoes');
const rotasRelatorios = require('./rotas/relatorios');
const { rotaNaoEncontrada, tratarErros } = require('./middlewares/erros');
const { cabecalhosSeguros, corsRestrito, limiteDeLogin } = require('./middlewares/seguranca');

/**
 * Cria uma instância nova da aplicação.
 * @returns {import('express').Express} aplicação pronta para `listen`
 */
function criarApp() {
  const app = express();

  // Defesas antes de qualquer rota, para valerem também nas respostas de erro.
  app.use(cabecalhosSeguros());
  app.use(corsRestrito());

  // Limite pequeno no corpo: nenhuma rota da API recebe mais que alguns campos.
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/saude', rotasSaude);
  // Só o login é limitado: é a única rota em que se pode adivinhar senha.
  app.use('/api/auth/login', limiteDeLogin());
  app.use('/api/auth', rotasAuth);
  app.use('/api/alimentos', rotasAlimentos);
  app.use('/api/familias', rotasFamilias);
  app.use('/api/entradas', rotasEntradas);
  app.use('/api/distribuicoes', rotasDistribuicoes);
  app.use('/api/relatorios', rotasRelatorios);

  // Front end: arquivos de public/ servidos pelo próprio Express, na mesma
  // origem da API. Por isso as telas não dependem de CORS.
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // A ordem importa: o 404 vem depois de todas as rotas e o tratador de
  // erros por último, para receber o que qualquer uma delas lançar.
  app.use('/api', rotaNaoEncontrada);
  app.use(tratarErros);

  return app;
}

module.exports = { criarApp };
