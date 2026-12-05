# Roteiro de entregas

Como o projeto é construído até a entrega da AP2 (07/12/2026, 23h59).

## Método

- Toda mudança nasce em uma branch `feature/...` (ou `fix/...`, `docs/...`)
  criada a partir da `develop` e volta para a `develop` por Pull Request.
  Nada é enviado direto para a `develop` nem para a `main`.
- Cada PR faz uma coisa só e fica pequeno (meta: menos de 300 linhas).
- Cada PR leva o seu teste: `npm test` precisa passar antes de mesclar.
- O PR é mesclado na `develop` assim que o teste passa, para o trabalho não
  ficar parado fora dela.
- Commits no padrão Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`,
  `refactor:`, `chore:`).
- Comentários, cabeçalho de arquivo e JSDoc são escritos junto com o código;
  o README é atualizado no mesmo PR que muda o que ele descreve.
- Ritmo: pelo menos 4 PRs por dia, até 06/12. O dia 07/12 fica só para a
  conferência final e a entrega.
- A `main` só recebe a versão final, por PR `develop` → `main`, seguida da tag
  `ap2-entrega`.

## Domínio

| Papel | O que faz |
| --- | --- |
| Voluntário | registra entradas de doação e distribuições; vê só as distribuições que ele mesmo registrou |
| Coordenador | tudo o que o voluntário faz, mais o cadastro de alimentos, a visão de todas as distribuições e os relatórios |

Regras que o servidor garante:

1. Não se distribui mais do que há em estoque (verificação e baixa na mesma
   transação, com `CHECK (quantidade >= 0)` no banco como última barreira).
2. Cada família recebe no máximo 2 distribuições por mês.
3. Um voluntário não lê nem cancela a distribuição registrada por outro.

## Entregas

Marcadas conforme são mescladas na `develop`.

### Quinta, 03/12

- [x] 01 `chore`: esqueleto do projeto (`package.json`, `.env.example`, README inicial, este roteiro)
- [x] 02 `feat`: servidor Express, rota de saúde, tratamento centralizado de erros e primeiro teste

### Sexta, 04/12

- [x] 03 `feat(banco)`: conexão SQLite e esquema (PK, FK, NOT NULL, UNIQUE, CHECK)
- [x] 04 `feat(banco)`: script de seed com dados de demonstração
- [x] 05 `feat(auth)`: cadastro com senha em hash (bcrypt) e validação de entrada
- [x] 06 `feat(auth)`: login com JWT e middlewares de autenticação e de papel
- [x] 07 `feat(alimentos)`: CRUD completo (rota → serviço → dados)

### Sábado, 05/12

- [x] 08 `feat(familias)`: cadastro e listagem de famílias
- [x] 09 `feat(entradas)`: registro de doação recebida, somando ao estoque
- [x] 10 `feat(distribuicoes)`: regra 1, estoque insuficiente responde 409
- [ ] 11 `feat(distribuicoes)`: regra 2 (limite mensal) e proteção contra IDOR
- [x] 12 `feat(relatorios)`: consultas com JOIN e agregação
- [x] 13 `feat(seguranca)`: helmet, limite de tentativas no login e CORS restrito

### Domingo, 06/12

Convenções das telas (valem para os itens 14 a 17 e são conferidas em `test/front.test.js`):

- HTML, CSS e JS puros em `public/`; nenhum script dentro do HTML, porque a CSP do helmet só executa arquivo do próprio servidor; estilo também só em arquivo, para ficar em um lugar só.
- Toda chamada à API passa por `chamarApi`, de `public/js/api.js`; formulário usa `ligarFormulario`, que desliga o botão durante o envio.
- Dado vindo da API entra na página com `textContent`, nunca `innerHTML`.
- Tela que busca dados mostra os quatro estados: carregando, vazio, erro e sucesso.
- Página que exige login confere o token ao abrir e, em resposta 401, chama `sair()`.

- [x] 14 `feat(front)`: telas de login e cadastro
- [ ] 15 `feat(front)`: tela de estoque com os quatro estados
- [ ] 16 `feat(front)`: tela de distribuições, com proteção contra clique duplo
- [ ] 17 `feat(front)`: painel do coordenador (relatórios)
- [ ] 18 `docs`: README completo (contrato da API, modelo de dados, regras, segurança)
- [ ] 19 `chore`: conferência do checklist do enunciado e PR `develop` → `main`

### Segunda, 07/12

- [ ] Tag `ap2-entrega`, conferência do repositório em janela anônima e formulário do AVA
