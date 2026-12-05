/**
 * Rotas do cadastro de famílias atendidas.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoFamilias = require('../servicos/familias');
const { autenticar } = require('../middlewares/autenticacao');

const rotas = Router();

// Decisão de segurança: nenhuma rota de famílias é pública. Os dados são de
// pessoas atendidas e só interessam a quem trabalha no banco de alimentos.
rotas.use(autenticar);

rotas.get('/', (req, res) => {
  res.status(200).json(servicoFamilias.listar());
});

rotas.get('/:id', (req, res) => {
  res.status(200).json(servicoFamilias.obter(req.params.id));
});

// Voluntário e coordenador cadastram: é o voluntário quem recebe a família
// no balcão, então não há exigirPapel aqui.
rotas.post('/', (req, res) => {
  res.status(201).json(servicoFamilias.criar(req.body));
});

module.exports = rotas;
