/**
 * Defesas extras da aplicação: cabeçalhos de segurança (helmet), CORS
 * restrito a uma origem e limite de tentativas de login.
 * Camada: HTTP (middlewares). Cada função devolve um middleware novo, para
 * cada instância da aplicação (e cada arquivo de teste) ter o seu.
 */

const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');

const JANELA_LOGIN_MS = 15 * 60 * 1000;
const TENTATIVAS_PADRAO = 10;

/**
 * Cabeçalhos de segurança do helmet com a configuração padrão.
 *
 * Decisão de segurança: a política de conteúdo padrão (CSP) só deixa o
 * navegador executar script vindo do próprio servidor. Por isso o front end
 * não pode ter script escrito dentro do HTML: se alguém conseguir injetar
 * uma tag <script> na página, o navegador se recusa a executar.
 *
 * @returns {import('express').RequestHandler} middleware do helmet
 */
function cabecalhosSeguros() {
  return helmet();
}

/**
 * CORS restrito à origem configurada em CORS_ORIGEM.
 *
 * Decisão de segurança: nunca "*". Sem a variável, nenhum cabeçalho de CORS é
 * enviado e só páginas servidas por este servidor conseguem ler a API, que
 * é o caso do front end do projeto.
 *
 * @returns {import('express').RequestHandler} middleware do cors
 */
function corsRestrito() {
  // origin: false desliga o CORS; um texto fixa a única origem aceita.
  return cors({ origin: process.env.CORS_ORIGEM || false });
}

/**
 * Limite de tentativas de login erradas por endereço IP.
 *
 * Decisão de segurança: sem limite, um programa pode testar milhares de
 * senhas por minuto contra um e-mail conhecido. Só as tentativas que falham
 * contam, para quem digita a senha certa nunca ser bloqueado pelo próprio uso.
 *
 * @returns {import('express').RequestHandler} middleware que responde 429 ao passar do limite
 */
function limiteDeLogin() {
  // O teto vem do ambiente para os testes poderem usar um valor pequeno.
  const maximo = Number(process.env.LOGIN_MAX_TENTATIVAS) || TENTATIVAS_PADRAO;
  return rateLimit({
    windowMs: JANELA_LOGIN_MS,
    limit: maximo,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Mesmo formato de erro do resto da API.
    message: { erro: 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.' },
  });
}

module.exports = { cabecalhosSeguros, corsRestrito, limiteDeLogin };
