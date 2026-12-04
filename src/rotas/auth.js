/**
 * Rotas de autenticação: por enquanto, só o cadastro.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoAuth = require('../servicos/auth');

const rotas = Router();

// Pública: é por aqui que um voluntário novo entra no sistema.
// Erro lançado pelo serviço segue para o middleware central (Express 5
// encaminha sozinho a rejeição de uma função async).
rotas.post('/cadastro', async (req, res) => {
  const usuario = await servicoAuth.cadastrar(req.body);
  res.status(201).json(usuario);
});

module.exports = rotas;
