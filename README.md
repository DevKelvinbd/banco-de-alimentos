# Banco de Alimentos

Aplicação web para um banco de alimentos comunitário: registra as doações que
entram no estoque e as distribuições feitas às famílias cadastradas.

Projeto individual da AP2 de Linguagens e Tecnologias para Desenvolvimento Web
(UniCatólica de Quixadá, 2026.2).

**Regra principal:** não se distribui mais do que há em estoque.

## Estado do projeto

Concluído. A versão de entrega está na `main`, marcada com a tag
`ap2-entrega`. O trabalho foi feito em Pull Requests pequenos para a
`develop`; a ordem das entregas está em [docs/ROTEIRO.md](docs/ROTEIRO.md).

## Atores

| Ator | Como entra | O que faz |
| --- | --- | --- |
| Voluntário | cadastro público na tela de cadastro | consulta o estoque, cadastra famílias, registra doações recebidas e distribuições; lê e cancela só as distribuições que ele mesmo registrou |
| Coordenador | criado pelo seed (não há cadastro público de coordenador) | tudo o que o voluntário faz, e ainda cria, altera e apaga alimentos, vê e cancela as distribuições de todos e lê os relatórios |

O papel é conferido no servidor em toda requisição; a tela só esconde o que
a pessoa não pode usar.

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

Variáveis do `.env` (modelo em [.env.example](.env.example); o `.env` não é
versionado):

| Variável | Para que serve | Se ficar vazia |
| --- | --- | --- |
| `PORTA` | porta em que o Express escuta | 3000 |
| `BANCO_ARQUIVO` | caminho do arquivo SQLite | `banco.db` na pasta do projeto |
| `JWT_SEGREDO` | segredo que assina os tokens | o login responde 500 |
| `JWT_EXPIRA_EM` | validade do token | 2h |
| `CORS_ORIGEM` | única origem de fora autorizada a ler a API | CORS desligado |
| `LOGIN_MAX_TENTATIVAS` | logins errados por IP a cada 15 minutos | 10 |

## Arquitetura

Cada requisição atravessa três camadas, sempre na mesma direção:

```
rota (src/rotas)  →  serviço (src/servicos)  →  dados (src/dados)  →  SQLite
```

| Camada | Pasta | Responsabilidade |
| --- | --- | --- |
| Rotas | [src/rotas/](src/rotas/) | só HTTP: lê a requisição, chama o serviço e devolve o status. Nenhum SQL |
| Middlewares | [src/middlewares/](src/middlewares/) | autenticação e papel, defesas extras e o tratamento central de erros |
| Serviços | [src/servicos/](src/servicos/) | validação de entrada e regras de negócio; recusa com `ErroHttp` ([src/erros.js](src/erros.js)) e não conhece `req` nem `res` |
| Dados | [src/dados/](src/dados/) | só SQL, sempre com parâmetros `?` |
| Banco | [src/banco/](src/banco/) | conexão, esquema, transação (`emTransacao`) e seed |

A separação existe para cada regra ter um lugar só: trocar uma regra não mexe
em SQL nem em HTTP, e os testes conseguem chamar a aplicação inteira com um
banco em memória. [src/app.js](src/app.js) monta a aplicação e
[src/servidor.js](src/servidor.js) abre a porta.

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

```mermaid
erDiagram
  usuarios ||--o{ entradas : registra
  usuarios ||--o{ distribuicoes : registra
  alimentos ||--o{ entradas : recebe
  alimentos ||--o{ distribuicoes : sai_em
  familias ||--o{ distribuicoes : recebe
```

Colunas (toda tabela tem `id INTEGER PRIMARY KEY AUTOINCREMENT`; as demais são
`NOT NULL`, menos `entradas.doador`, vazio na doação anônima):

| Tabela | Colunas |
| --- | --- |
| `usuarios` | `nome`, `email` (único), `senha_hash`, `papel`, `criado_em` |
| `alimentos` | `nome` (único), `categoria`, `unidade`, `quantidade` (saldo, inteiro) |
| `familias` | `responsavel`, `bairro`, `integrantes`, `criado_em` |
| `entradas` | `alimento_id`, `quantidade`, `doador`, `registrado_por`, `registrado_em` |
| `distribuicoes` | `familia_id`, `alimento_id`, `quantidade`, `registrado_por`, `registrado_em` |

As datas são gravadas em UTC por `datetime('now')`. As chaves estrangeiras só
valem porque [src/banco/conexao.js](src/banco/conexao.js) liga
`PRAGMA foreign_keys = ON` ao abrir o banco. O índice
`idx_distribuicoes_familia_data` atende a contagem do limite mensal.

Restrições que protegem regras:

| Restrição | Regra protegida |
| --- | --- |
| `CHECK (quantidade >= 0)` em `alimentos` | não se distribui mais do que há em estoque |
| `UNIQUE (email)` em `usuarios` | um cadastro por e-mail, mesmo com requisições simultâneas |
| `CHECK (papel IN (...))` em `usuarios` | só existem os papéis voluntário e coordenador |
| `CHECK (quantidade > 0)` em `entradas` e `distribuicoes` | não se registra movimentação vazia ou negativa |
| `CHECK (unidade IN (...))` em `alimentos` | só existem as unidades `kg`, `litro`, `unidade` e `pacote` |
| `CHECK (integrantes > 0)` em `familias` | não existe família sem ninguém |
| `REFERENCES` em `entradas` e `distribuicoes` | não se apaga alimento, família ou usuário que tem movimentação |

## Testes

```bash
npm test
```

Os testes estão em [test/](test/) e usam o `node:test`, que já vem com o Node.
Cada arquivo abre um banco em memória (`abrirBanco(':memory:')`) e, para as
rotas, sobe a aplicação em uma porta livre e chama com `fetch`, como um
cliente de verdade. Cobrem o caminho feliz e cada recusa (400, 401, 403, 404,
409, 413, 415 e 429). As telas são conferidas pelo texto dos arquivos de `public/`,
porque o projeto não usa navegador nos testes, e
[test/readme.test.js](test/readme.test.js) confere este README contra o código.

O GitHub Actions ([.github/workflows/testes.yml](.github/workflows/testes.yml))
roda `npm test` em todo Pull Request; o PR só é mesclado com o check `testes`
verde.

## Contrato da API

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

Erros saem sempre no formato `{ "erro": "mensagem" }`. Além dos status da
tabela: rota inexistente em `/api` responde 404, corpo que não é JSON válido
ou endereço com `%` mal codificado responde 400 e falha inesperada responde
500 com texto genérico. O corpo das
requisições é JSON de até 10 kB; acima disso a resposta é 413. Corpo em
charset ou compactação que o servidor não lê responde 415.

Status usados: 200 leitura ou alteração, 201 criação, 204 sucesso sem corpo,
400 entrada inválida, 401 sem token ou token inválido, 403 papel sem permissão
ou recurso de outro usuário, 404 inexistente, 409 regra de negócio ou
duplicidade, 413 corpo acima de 10 kB, 415 charset ou compactação não
aceitos, 429 excesso de tentativas de login.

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

`POST /api/familias` recebe `{ "responsavel", "bairro", "integrantes" }`
(integrantes: inteiro de 1 a 30) e devolve
`{ "id", "responsavel", "bairro", "integrantes", "criado_em" }`. Responsável e
bairro repetidos, sem diferenciar maiúsculas, respondem 409.

`POST /api/entradas` recebe `{ "alimentoId", "quantidade", "doador" }`
(quantidade: inteiro de 1 a 10000; `doador` é opcional) e devolve
`{ "id", "quantidade", "doador", "registrado_em", "alimento_id", "alimento", "unidade", "registrado_por" }`,
o mesmo formato de cada item do `GET`.

`POST /api/distribuicoes` recebe `{ "familiaId", "alimentoId", "quantidade" }`. Se a quantidade passa do saldo, a resposta é 409 com a mensagem `Estoque insuficiente de <alimento>: há <saldo> <unidade>, pedido de <quantidade>.` e nada é gravado. Se a família já recebeu 2 distribuições no mês corrente (UTC, como as datas gravadas), a resposta também é 409. `DELETE /api/distribuicoes/:id` cancela: apaga o registro, devolve a quantidade ao estoque e libera a vaga do mês da família. Cada distribuição é devolvida como
`{ "id", "quantidade", "registrado_em", "familia_id", "familia", "alimento_id", "alimento", "unidade", "registrado_por_id", "registrado_por" }`.

`GET /api/relatorios/estoque` devolve uma lista de
`{ "id", "nome", "categoria", "unidade", "saldo", "total_entradas", "total_distribuido" }`.
`GET /api/relatorios/familias` devolve `{ "mes", "familias": [...] }`, cada
família com `{ "id", "responsavel", "bairro", "integrantes", "distribuicoes", "alimentos_distintos" }`.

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
| Validação de tipo, formato e tamanho de toda entrada no servidor | [src/servicos/auth.js](src/servicos/auth.js), [src/servicos/alimentos.js](src/servicos/alimentos.js), [src/servicos/familias.js](src/servicos/familias.js), [src/servicos/entradas.js](src/servicos/entradas.js), [src/servicos/distribuicoes.js](src/servicos/distribuicoes.js), [src/servicos/relatorios.js](src/servicos/relatorios.js) |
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

## Consultas com JOIN e agregação

Com JOIN:

- `listar` em [src/dados/entradas.js](src/dados/entradas.js) junta `entradas`, `alimentos` e `usuarios` para devolver o nome do alimento e de quem registrou.
- `listar` e `buscarPorId` em [src/dados/distribuicoes.js](src/dados/distribuicoes.js) juntam `distribuicoes`, `familias`, `alimentos` e `usuarios`.

Com agregação, em [src/dados/relatorios.js](src/dados/relatorios.js):

- `movimentacaoPorAlimento` (`GET /api/relatorios/estoque`): `LEFT JOIN` de `alimentos` com as somas (`SUM` e `GROUP BY`) de `entradas` e de `distribuicoes`. Devolve, por alimento, `saldo`, `total_entradas` e `total_distribuido`.
- `atendimentoPorFamilia` (`GET /api/relatorios/familias`): `LEFT JOIN` de `familias` com `distribuicoes` do mês, com `COUNT` e `GROUP BY`. Devolve `{ "mes", "familias": [...] }`, cada família com `distribuicoes` e `alimentos_distintos`; quem não recebeu nada aparece com zero. Sem `?mes=`, vale o mês corrente (UTC, como as datas gravadas).

## Limitações conhecidas

- Coordenador só nasce pelo seed: não há tela nem rota para promover um voluntário.
- Não há troca nem recuperação de senha.
- O token JWT vale até expirar (`JWT_EXPIRA_EM`): sair apaga o token do navegador, mas o servidor não tem lista de tokens cancelados.
- O token fica em `sessionStorage`, ao alcance de um script que rode na página; a CSP do helmet e o uso de `textContent` reduzem esse risco, mas não o eliminam.
- O limite de tentativas de login é contado na memória do processo e por IP: zera quando o servidor reinicia e não é compartilhado entre várias instâncias.
- Famílias não podem ser alteradas nem apagadas, e uma entrada de doação lançada errada não pode ser corrigida nem cancelada pela aplicação.
- O mês do limite de distribuições e dos relatórios é contado em UTC, como as datas gravadas pelo SQLite; perto da virada do mês isso difere do horário local.
- SQLite em arquivo único: serve para um servidor só, sem réplica nem backup automático.
