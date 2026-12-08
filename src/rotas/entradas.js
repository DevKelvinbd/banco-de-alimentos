/**
 * Rotas das entradas de doação no estoque.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoEntradas = require('../servicos/entradas');
const { autenticar } = require('../middlewares/autenticacao');

const rotas = Router();

// Decisão de segurança: nenhuma rota de entradas é pública.
rotas.use(autenticar);

rotas.get('/', (req, res) => {
  res.status(200).json(servicoEntradas.listar());
});

// Voluntário e coordenador registram: é o voluntário quem recebe a doação.
// O id de quem registra sai de req.usuario (token), não do corpo.
rotas.post('/', (req, res) => {
  res.status(201).json(servicoEntradas.registrar(req.body, req.usuario.id));
});

module.exports = rotas;
