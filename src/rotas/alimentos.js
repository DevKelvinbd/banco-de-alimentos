/**
 * Rotas do cadastro de alimentos.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoAlimentos = require('../servicos/alimentos');
const { autenticar, exigirPapel } = require('../middlewares/autenticacao');

const rotas = Router();

// Decisão de segurança: nenhuma rota de alimentos é pública.
rotas.use(autenticar);

// Leitura: voluntário e coordenador, porque os dois consultam o estoque.
rotas.get('/', (req, res) => {
  res.status(200).json(servicoAlimentos.listar());
});

rotas.get('/:id', (req, res) => {
  res.status(200).json(servicoAlimentos.obter(req.params.id));
});

// Decisão de segurança: criar, alterar e apagar são só do coordenador. O
// papel é conferido no servidor; esconder o botão na tela não bastaria.
rotas.post('/', exigirPapel('coordenador'), (req, res) => {
  res.status(201).json(servicoAlimentos.criar(req.body));
});

rotas.put('/:id', exigirPapel('coordenador'), (req, res) => {
  res.status(200).json(servicoAlimentos.alterar(req.params.id, req.body));
});

rotas.delete('/:id', exigirPapel('coordenador'), (req, res) => {
  servicoAlimentos.apagar(req.params.id);
  // 204: deu certo e não há o que devolver.
  res.status(204).end();
});

module.exports = rotas;
