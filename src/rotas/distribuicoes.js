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

module.exports = rotas;
