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

Requisito: Node.js 20 ou superior.

```bash
npm install
cp .env.example .env   # preencha os valores (PORTA=3000, por exemplo)
npm start
```

Com o servidor no ar, `GET http://localhost:3000/api/saude` responde
`{"status":"ok"}`.

## Testes

```bash
npm test
```

## Contrato da API (parcial)

| Método | Rota | Status | Papel |
| --- | --- | --- | --- |
| GET | `/api/saude` | 200 | público |

Erros saem sempre no formato `{ "erro": "mensagem" }`.
