/**
 * Rotas de autenticação: cadastro, login e perfil de quem está logado.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoAuth = require('../servicos/auth');
const { autenticar } = require('../middlewares/autenticacao');

const rotas = Router();

// Pública: é por aqui que um voluntário novo entra no sistema.
// Erro lançado pelo serviço segue para o middleware central (Express 5
// encaminha sozinho a rejeição de uma função async).
rotas.post('/cadastro', async (req, res) => {
  const usuario = await servicoAuth.cadastrar(req.body);
  res.status(201).json(usuario);
});

// Pública: troca e-mail e senha por um token de acesso.
rotas.post('/login', async (req, res) => {
  res.status(200).json(await servicoAuth.entrar(req.body));
});

// Protegida: o id vem do token (req.usuario), nunca da URL nem do corpo.
rotas.get('/eu', autenticar, (req, res) => {
  res.status(200).json(servicoAuth.obterPerfil(req.usuario.id));
});

module.exports = rotas;
