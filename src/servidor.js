/**
 * Ponto de entrada: carrega a configuração do .env e abre a porta.
 * Camada: inicialização.
 */

require('dotenv').config();

const { criarApp } = require('./app');

const PORTA_PADRAO = 3000;
const porta = Number(process.env.PORTA) || PORTA_PADRAO;

criarApp().listen(porta, () => {
  console.log(`Banco de Alimentos no ar em http://localhost:${porta}`);
});
