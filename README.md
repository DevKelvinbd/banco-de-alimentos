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
cp .env.example .env   # preencha os valores (PORTA=3000, por exemplo)
npm run seed           # cria o banco e grava os dados de demonstração
npm start
```

Com o servidor no ar, `GET http://localhost:3000/api/saude` responde
`{"status":"ok"}`.

## Usuários de teste

Criados pelo `npm run seed` (que apaga os dados e grava tudo de novo).

| Papel | E-mail | Senha |
| --- | --- | --- |
| Coordenador | `coordenadora@banco.local` | `coordenadora123` |
| Voluntário | `vitor@banco.local` | `voluntario123` |
| Voluntário | `vera@banco.local` | `voluntaria123` |

O cadastro já funciona (`POST /api/auth/cadastro`); o login chega na entrega 06 do roteiro.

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

Erros saem sempre no formato `{ "erro": "mensagem" }`.

`POST /api/auth/cadastro` recebe `{ "nome", "email", "senha" }` e devolve
`{ "id", "nome", "email", "papel" }`. Todo cadastro nasce com o papel
`voluntario`.

## Regras de negócio

| Regra | Onde é verificada | Resposta |
| --- | --- | --- |
| Um cadastro por e-mail | `cadastrar` em [src/servicos/auth.js](src/servicos/auth.js), garantida pelo `UNIQUE` de `usuarios.email` | 409 |

## Segurança

| Medida | Arquivo |
| --- | --- |
| Senha guardada em hash (bcrypt), nunca em texto puro | [src/servicos/auth.js](src/servicos/auth.js) |
| Papel nunca é lido do corpo da requisição no cadastro | [src/servicos/auth.js](src/servicos/auth.js) |
| Validação de tipo, formato e tamanho de toda entrada no servidor | [src/servicos/auth.js](src/servicos/auth.js) |
| Consultas parametrizadas, sem concatenar valor no SQL | [src/dados/usuarios.js](src/dados/usuarios.js) |
| Erro interno responde 500 genérico, sem expor detalhe | [src/middlewares/erros.js](src/middlewares/erros.js) |
