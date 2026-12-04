-- Esquema do banco de alimentos.
-- Camada: dados. Aplicado por src/banco/conexao.js toda vez que o banco abre;
-- o IF NOT EXISTS torna a aplicação repetível sem apagar o que já existe.

-- Quem usa o sistema. O papel decide o que a pessoa pode fazer.
CREATE TABLE IF NOT EXISTS usuarios (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nome       TEXT    NOT NULL,
  -- UNIQUE: dois cadastros simultâneos com o mesmo e-mail não passam, mesmo
  -- que a verificação do serviço deixe escapar.
  email      TEXT    NOT NULL UNIQUE,
  -- Só o hash do bcrypt é guardado, nunca a senha.
  senha_hash TEXT    NOT NULL,
  papel      TEXT    NOT NULL CHECK (papel IN ('voluntario', 'coordenador')),
  criado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Itens do estoque. A quantidade é o saldo atual.
CREATE TABLE IF NOT EXISTS alimentos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nome       TEXT    NOT NULL UNIQUE,
  categoria  TEXT    NOT NULL,
  unidade    TEXT    NOT NULL CHECK (unidade IN ('kg', 'litro', 'unidade', 'pacote')),
  -- Regra principal: não se distribui mais do que há em estoque. O serviço
  -- confere antes de baixar, e este CHECK é a última barreira: um saldo
  -- negativo é recusado pelo próprio banco.
  quantidade INTEGER NOT NULL DEFAULT 0 CHECK (quantidade >= 0)
);

-- Famílias atendidas.
CREATE TABLE IF NOT EXISTS familias (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  responsavel TEXT    NOT NULL,
  bairro      TEXT    NOT NULL,
  integrantes INTEGER NOT NULL CHECK (integrantes > 0),
  criado_em   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Doações que entram no estoque.
CREATE TABLE IF NOT EXISTS entradas (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  alimento_id    INTEGER NOT NULL REFERENCES alimentos (id),
  quantidade     INTEGER NOT NULL CHECK (quantidade > 0),
  doador         TEXT,
  registrado_por INTEGER NOT NULL REFERENCES usuarios (id),
  registrado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Saídas do estoque para uma família.
CREATE TABLE IF NOT EXISTS distribuicoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  familia_id     INTEGER NOT NULL REFERENCES familias (id),
  alimento_id    INTEGER NOT NULL REFERENCES alimentos (id),
  quantidade     INTEGER NOT NULL CHECK (quantidade > 0),
  -- Guarda quem registrou: é por esta coluna que o serviço impede um
  -- voluntário de ver ou cancelar a distribuição de outro.
  registrado_por INTEGER NOT NULL REFERENCES usuarios (id),
  registrado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- A regra do limite mensal conta distribuições por família e por data.
CREATE INDEX IF NOT EXISTS idx_distribuicoes_familia_data
  ON distribuicoes (familia_id, registrado_em);
