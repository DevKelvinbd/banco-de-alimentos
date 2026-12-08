/**
 * Rotas das distribuições de alimentos às famílias.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoDistribuicoes = require('../servicos/distribuicoes');
const { autenticar } = require('../middlewares/autenticacao');

const rotas = Router();

// Decisão de segurança: nenhuma rota de distribuições é pública.
rotas.use(autenticar);

// Voluntário e coordenador registram. O id de quem registra sai de
// req.usuario (token), não do corpo. Estoque insuficiente volta como 409
// pelo middleware central de erros.
rotas.post('/', (req, res) => {
  res.status(201).json(servicoDistribuicoes.registrar(req.body, req.usuario.id));
});

// Decisão de segurança (IDOR): as três rotas abaixo entregam ao serviço o
// usuário do token, e é ele quem decide o que essa pessoa pode ver ou
// cancelar. Distribuição de outro voluntário responde 403.
rotas.get('/', (req, res) => {
  res.status(200).json(servicoDistribuicoes.listar(req.usuario));
});

rotas.get('/:id', (req, res) => {
  res.status(200).json(servicoDistribuicoes.obter(req.params.id, req.usuario));
});

rotas.delete('/:id', (req, res) => {
  servicoDistribuicoes.cancelar(req.params.id, req.usuario);
  // 204: cancelada, sem corpo para devolver.
  res.status(204).end();
});

module.exports = rotas;
