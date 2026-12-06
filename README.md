# Banco de Alimentos

Aplicação web para um banco de alimentos comunitário: registra as doações que
entram no estoque e as distribuições feitas às famílias cadastradas.

Projeto individual da AP2 de Linguagens e Tecnologias para Desenvolvimento Web
(UniCatólica de Quixadá, 2026.2).

**Regra principal:** não se distribui mais do que há em estoque.

## Estado do projeto

Em construção. As entregas são feitas em Pull Requests pequenos para a branch
`develop`; a ordem está em [docs/ROTEIRO.md](docs/ROTEIRO.md). Este README é
completado a cada entrega e só descreve o que já existe no repositório.

## Como rodar

Requisito: Node.js 20, 22 ou 24.

```bash
npm install
cp .env.example .env   # preencha os valores (PORTA=3000, JWT_SEGREDO=texto longo e aleatório)
npm run seed           # cria o banco e grava os dados de demonstração
npm start
```

Com o servidor no ar, `GET http://localhost:3000/api/saude` responde
`{"status":"ok"}`.

O `JWT_SEGREDO` é obrigatório para o login: sem ele o servidor não assina
token nenhum (responde 500), em vez de usar um segredo padrão.

## Front end

Servido pelo próprio Express a partir de [public/](public/), na mesma origem da API. Com o servidor no ar, abra `http://localhost:3000/`.

| Tela | Arquivos | O que faz |
| --- | --- | --- |
| Login | [public/index.html](public/index.html), [public/js/login.js](public/js/login.js) | envia e-mail e senha, guarda o token e segue para o início |
| Cadastro | [public/cadastro.html](public/cadastro.html), [public/js/cadastro.js](public/js/cadastro.js) | cria a conta de voluntário e volta para o login |
| Início | [public/inicio.html](public/inicio.html), [public/js/inicio.js](public/js/inicio.js) | busca o perfil em `GET /api/auth/eu` e mostra nome e papel; leva às telas de estoque e de distribuições e, para o coordenador, ao painel |
| Estoque | [public/estoque.html](public/estoque.html), [public/js/estoque.js](public/js/estoque.js) | busca `GET /api/alimentos` e mostra o saldo de cada alimento, com os quatro estados (carregando, vazio, erro e sucesso); o botão Atualizar fica desligado durante a busca |
| Distribuições | [public/distribuicoes.html](public/distribuicoes.html), [public/js/distribuicoes.js](public/js/distribuicoes.js) | registra a entrega a uma família, lista as distribuições (as do próprio voluntário, ou todas para o coordenador) e cancela; a lista tem os quatro estados (carregando, vazio, erro e sucesso) |
| Painel do coordenador | [public/painel.html](public/painel.html), [public/js/painel.js](public/js/painel.js) | mostra os dois relatórios: movimentação do estoque (`GET /api/relatorios/estoque`) e atendimento por família no mês escolhido (`GET /api/relatorios/familias?mes=AAAA-MM`); cada um com os quatro estados. Para o voluntário o link não aparece no início e, se ele abrir a página direto, vê a recusa 403 do servidor |

O que as telas compartilham fica em [public/js/api.js](public/js/api.js): `chamarApi` (fetch com o token), `ligarFormulario` (estados de carregando e erro, e botão desligado durante o envio, contra clique duplo; com `religar`, o botão volta depois do sucesso) e `mostrarMensagem` (sempre com `textContent`).

## Usuários de teste

Criados pelo `npm run seed` (que apaga os dados e grava tudo de novo).

| Papel | E-mail | Senha |
| --- | --- | --- |
| Coordenador | `coordenadora@banco.local` | `coordenadora123` |
| Voluntário | `vitor@banco.local` | `voluntario123` |
| Voluntário | `vera@banco.local` | `voluntaria123` |

O login é feito em `POST /api/auth/login` com o e-mail e a senha acima.

## Modelo de dados

SQLite, com o esquema em [src/banco/esquema.sql](src/banco/esquema.sql).

| Tabela | Guarda | Relações |
| --- | --- | --- |
| `usuarios` | quem usa o sistema e o papel | — |
| `alimentos` | itens do estoque e o saldo atual | — |
| `familias` | famílias atendidas | — |
| `entradas` | doações recebidas | `alimento_id` → `alimentos`, `registrado_por` → `usuarios` |
| `distribuicoes` | saídas para uma família | `familia_id` → `familias`, `alimento_id` → `alimentos`, `registrado_por` → `usuarios` |

Restrições que protegem regras:

| Restrição | Regra protegida |
| --- | --- |
| `CHECK (quantidade >= 0)` em `alimentos` | não se distribui mais do que há em estoque |
| `UNIQUE (email)` em `usuarios` | um cadastro por e-mail, mesmo com requisições simultâneas |
| `CHECK (papel IN (...))` em `usuarios` | só existem os papéis voluntário e coordenador |
| `CHECK (quantidade > 0)` em `entradas` e `distribuicoes` | não se registra movimentação vazia ou negativa |

## Testes

```bash
npm test
```

## Contrato da API (parcial)

| Método | Rota | Status | Papel |
| --- | --- | --- | --- |
| GET | `/api/saude` | 200 | público |
| POST | `/api/auth/cadastro` | 201, 400, 409 | público |
| POST | `/api/auth/login` | 200, 400, 401, 429 | público |
| GET | `/api/auth/eu` | 200, 401 | voluntário ou coordenador |
| GET | `/api/alimentos` | 200, 401 | voluntário ou coordenador |
| GET | `/api/alimentos/:id` | 200, 400, 401, 404 | voluntário ou coordenador |
| POST | `/api/alimentos` | 201, 400, 401, 403, 409 | coordenador |
| PUT | `/api/alimentos/:id` | 200, 400, 401, 403, 404, 409 | coordenador |
| DELETE | `/api/alimentos/:id` | 204, 400, 401, 403, 404, 409 | coordenador |
| GET | `/api/familias` | 200, 401 | voluntário ou coordenador |
| GET | `/api/familias/:id` | 200, 400, 401, 404 | voluntário ou coordenador |
| POST | `/api/familias` | 201, 400, 401, 409 | voluntário ou coordenador |
| GET | `/api/entradas` | 200, 401 | voluntário ou coordenador |
| POST | `/api/entradas` | 201, 400, 401, 404 | voluntário ou coordenador |
| POST | `/api/distribuicoes` | 201, 400, 401, 404, 409 | voluntário ou coordenador |
| GET | `/api/distribuicoes` | 200, 401 | voluntário (só as dele) ou coordenador (todas) |
| GET | `/api/distribuicoes/:id` | 200, 400, 401, 403, 404 | quem registrou ou coordenador |
| DELETE | `/api/distribuicoes/:id` | 204, 400, 401, 403, 404 | quem registrou ou coordenador |
| GET | `/api/relatorios/estoque` | 200, 401, 403 | coordenador |
| GET | `/api/relatorios/familias?mes=AAAA-MM` | 200, 400, 401, 403 | coordenador |

Erros saem sempre no formato `{ "erro": "mensagem" }`.

`POST /api/auth/cadastro` recebe `{ "nome", "email", "senha" }` e devolve
`{ "id", "nome", "email", "papel" }`. Todo cadastro nasce com o papel
`voluntario`.

`POST /api/auth/login` recebe `{ "email", "senha" }` e devolve
`{ "token", "usuario": { "id", "nome", "email", "papel" } }`. O token é um JWT
com validade definida em `JWT_EXPIRA_EM` (2h se não for informado).

Rotas protegidas recebem o token no cabeçalho `Authorization: Bearer <token>`.
Sem token, ou com token inválido ou expirado, a resposta é 401; com token
válido de um papel sem permissão, 403. `GET /api/auth/eu` devolve
`{ "id", "nome", "email", "papel" }` de quem está logado.

`POST /api/alimentos` recebe `{ "nome", "categoria", "unidade" }` (unidade:
`kg`, `litro`, `unidade` ou `pacote`) e devolve
`{ "id", "nome", "categoria", "unidade", "quantidade" }`, o mesmo formato de
cada item do `GET`. A `quantidade` não é aceita no cadastro: o alimento nasce
com saldo 0.

`PUT /api/alimentos/:id` recebe os mesmos três campos, todos obrigatórios, e
devolve o alimento alterado; o saldo não muda. `DELETE /api/alimentos/:id`
responde 204 sem corpo, ou 409 se o alimento já tiver entrada ou distribuição
registrada.

## Regras de negócio

| Regra | Onde é verificada | Resposta |
| --- | --- | --- |
| **Regra principal:** não se distribui mais do que há em estoque | `registrar` em [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js), na mesma transação da baixa; `CHECK (quantidade >= 0)` em `alimentos` como segunda barreira | 409 |
| **Regra 2:** cada família recebe no máximo 2 distribuições por mês | `registrar` em [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js), contando com `contarDaFamiliaNoMes` de [src/dados/distribuicoes.js](src/dados/distribuicoes.js) na mesma transação da gravação | 409 |
| **Regra 3:** voluntário não lê nem cancela a distribuição registrada por outro; coordenador vê tudo | `listar`, `obter` e `cancelar` em [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js) | 403 |
| Cancelar uma distribuição devolve a quantidade ao estoque, na mesma transação | `cancelar` em [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js) | 204 |
| Um cadastro por e-mail | `cadastrar` em [src/servicos/auth.js](src/servicos/auth.js), garantida pelo `UNIQUE` de `usuarios.email` | 409 |
| Um alimento por nome, sem diferenciar maiúsculas | `criar` e `alterar` em [src/servicos/alimentos.js](src/servicos/alimentos.js), com o `UNIQUE` de `alimentos.nome` | 409 |
| O saldo não é alterado pelo cadastro de alimentos | `validarAlimento` em [src/servicos/alimentos.js](src/servicos/alimentos.js) | campo ignorado |
| Alimento com entrada ou distribuição registrada não é apagado | `apagar` em [src/servicos/alimentos.js](src/servicos/alimentos.js), com a chave estrangeira de `entradas` e `distribuicoes` | 409 |
| Uma família por responsável e bairro, para o limite mensal não ser dobrado | `criar` em [src/servicos/familias.js](src/servicos/familias.js) | 409 |
| O saldo só cresce por entrada registrada; entrada e soma ao estoque na mesma transação | `registrar` em [src/servicos/entradas.js](src/servicos/entradas.js) e [src/dados/entradas.js](src/dados/entradas.js) | 404 se o alimento não existe |

## Segurança

| Medida | Arquivo |
| --- | --- |
| Senha guardada em hash (bcrypt), nunca em texto puro | [src/servicos/auth.js](src/servicos/auth.js) |
| Papel nunca é lido do corpo da requisição no cadastro | [src/servicos/auth.js](src/servicos/auth.js) |
| Validação de tipo, formato e tamanho de toda entrada no servidor | [src/servicos/auth.js](src/servicos/auth.js), [src/servicos/alimentos.js](src/servicos/alimentos.js), [src/servicos/familias.js](src/servicos/familias.js) |
| Segredo do JWT só em `process.env.JWT_SEGREDO`; sem ele não se assina token | [src/servicos/auth.js](src/servicos/auth.js) |
| Token com validade e algoritmo fixo (HS256) na conferência | [src/servicos/auth.js](src/servicos/auth.js) |
| Login responde o mesmo 401 para e-mail desconhecido e senha errada | [src/servicos/auth.js](src/servicos/auth.js) |
| Identidade vem só do token (`req.usuario`), nunca do corpo nem da URL | [src/middlewares/autenticacao.js](src/middlewares/autenticacao.js) |
| Autorização por papel (`exigirPapel`), com 403 para papel sem permissão | [src/middlewares/autenticacao.js](src/middlewares/autenticacao.js) |
| Alimentos: toda rota exige token; criar, alterar e apagar exigem coordenador | [src/rotas/alimentos.js](src/rotas/alimentos.js) |
| Famílias: toda rota exige token (dados de pessoas atendidas) | [src/rotas/familias.js](src/rotas/familias.js) |
| Entradas: toda rota exige token; quem registrou vem do token, nunca do corpo | [src/rotas/entradas.js](src/rotas/entradas.js), [src/servicos/entradas.js](src/servicos/entradas.js) |
| Distribuições: toda rota exige token; quem registrou vem do token, nunca do corpo | [src/rotas/distribuicoes.js](src/rotas/distribuicoes.js), [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js) |
| **Proteção contra IDOR:** ler ou cancelar uma distribuição compara o dono com o id do token; trocar o número na URL responde 403 | `obter` em [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js) |
| Relatórios: só o coordenador lê (voluntário recebe 403); o filtro `mes` é validado por formato | [src/rotas/relatorios.js](src/rotas/relatorios.js), [src/servicos/relatorios.js](src/servicos/relatorios.js) |
| Consultas parametrizadas, sem concatenar valor no SQL | [src/dados/usuarios.js](src/dados/usuarios.js), [src/dados/alimentos.js](src/dados/alimentos.js), [src/dados/familias.js](src/dados/familias.js), [src/dados/entradas.js](src/dados/entradas.js), [src/dados/distribuicoes.js](src/dados/distribuicoes.js), [src/dados/relatorios.js](src/dados/relatorios.js) |
| Erro interno responde 500 genérico, sem expor detalhe | [src/middlewares/erros.js](src/middlewares/erros.js) |
| Front end escreve dados na página só com `textContent`, nunca `innerHTML` | [public/js/api.js](public/js/api.js), [public/js/inicio.js](public/js/inicio.js), [public/js/estoque.js](public/js/estoque.js), [public/js/distribuicoes.js](public/js/distribuicoes.js), [public/js/painel.js](public/js/painel.js) |
| **Proteção contra clique duplo:** o botão de registrar e o de cancelar ficam desligados do clique até a resposta chegar | `ligarFormulario` em [public/js/api.js](public/js/api.js), `cancelar` em [public/js/distribuicoes.js](public/js/distribuicoes.js) |
| Nenhum script dentro do HTML: a CSP do helmet só executa arquivo do próprio servidor | [public/](public/), conferido em [test/front.test.js](test/front.test.js) |
| Token guardado em `sessionStorage` (some ao fechar a aba) | [public/js/api.js](public/js/api.js) |
| **Defesa extra:** cabeçalhos de segurança do helmet (CSP, `nosniff`, sem `X-Powered-By`) | [src/middlewares/seguranca.js](src/middlewares/seguranca.js) |
| **Defesa extra:** limite de tentativas de login erradas por IP (429 após `LOGIN_MAX_TENTATIVAS`, 10 por padrão, a cada 15 minutos) | [src/middlewares/seguranca.js](src/middlewares/seguranca.js), ligado em [src/app.js](src/app.js) |
| **Defesa extra:** CORS restrito à origem de `CORS_ORIGEM`, nunca `*`; vazio desliga o CORS | [src/middlewares/seguranca.js](src/middlewares/seguranca.js) |

Consulta com JOIN: `listar` em [src/dados/entradas.js](src/dados/entradas.js) junta `entradas`, `alimentos` e `usuarios` para devolver o nome do alimento e de quem registrou.

`POST /api/distribuicoes` recebe `{ "familiaId", "alimentoId", "quantidade" }`. Se a quantidade passa do saldo, a resposta é 409 com a mensagem `Estoque insuficiente de <alimento>: há <saldo> <unidade>, pedido de <quantidade>.` e nada é gravado. Se a família já recebeu 2 distribuições no mês corrente (UTC, como as datas gravadas), a resposta também é 409. `DELETE /api/distribuicoes/:id` cancela: apaga o registro, devolve a quantidade ao estoque e libera a vaga do mês da família.

Consultas com agregação, em [src/dados/relatorios.js](src/dados/relatorios.js):

- `movimentacaoPorAlimento` (`GET /api/relatorios/estoque`): `LEFT JOIN` de `alimentos` com as somas (`SUM` e `GROUP BY`) de `entradas` e de `distribuicoes`. Devolve, por alimento, `saldo`, `total_entradas` e `total_distribuido`.
- `atendimentoPorFamilia` (`GET /api/relatorios/familias`): `LEFT JOIN` de `familias` com `distribuicoes` do mês, com `COUNT` e `GROUP BY`. Devolve `{ "mes", "familias": [...] }`, cada família com `distribuicoes` e `alimentos_distintos`; quem não recebeu nada aparece com zero. Sem `?mes=`, vale o mês corrente (UTC, como as datas gravadas).
