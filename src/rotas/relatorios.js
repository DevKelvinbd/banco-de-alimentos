/**
 * Rotas dos relatórios do coordenador.
 * Camada: HTTP (rotas). Lê a requisição, chama o serviço e devolve o status.
 */

const { Router } = require('express');
const servicoRelatorios = require('../servicos/relatorios');
const { autenticar, exigirPapel } = require('../middlewares/autenticacao');

const rotas = Router();

// Decisão de segurança: relatório é visão geral do banco de alimentos, com
// dados de todas as famílias. Só o coordenador lê; voluntário recebe 403.
rotas.use(autenticar, exigirPapel('coordenador'));

rotas.get('/estoque', (req, res) => {
  res.status(200).json(servicoRelatorios.estoque());
});

rotas.get('/familias', (req, res) => {
  res.status(200).json(servicoRelatorios.familias(req.query.mes));
});

module.exports = rotas;
