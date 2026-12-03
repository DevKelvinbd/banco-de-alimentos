/**
 * Rota de saúde: confirma que a API está no ar.
 * Camada: HTTP (rotas).
 */

const { Router } = require('express');

const rotas = Router();

// Sem autenticação de propósito: serve para conferir se o servidor subiu.
rotas.get('/', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

module.exports = rotas;
