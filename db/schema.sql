-- Circuitos Lab — esquema da base de dados (Neon Postgres)
CREATE TABLE IF NOT EXISTS alunos (
  id         BIGSERIAL PRIMARY KEY,
  nome       TEXT NOT NULL,
  nome_key   TEXT NOT NULL UNIQUE,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS circuitos (
  id          BIGSERIAL PRIMARY KEY,
  aluno_id    BIGINT NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  nome        TEXT NOT NULL,
  dados       JSONB NOT NULL,
  atualizado  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS circuitos_aluno_idx ON circuitos (aluno_id, atualizado DESC);
CREATE TABLE IF NOT EXISTS progresso (
  aluno_id     BIGINT NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  licao        TEXT NOT NULL,
  concluida_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, licao)
);

-- Painel do formador (dez. 2026)
ALTER TABLE alunos ADD COLUMN IF NOT EXISTS turma TEXT;
ALTER TABLE alunos ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE progresso ADD COLUMN IF NOT EXISTS nota INT;
CREATE TABLE IF NOT EXISTS tentativas (id BIGSERIAL PRIMARY KEY, aluno_id BIGINT NOT NULL REFERENCES alunos(id) ON DELETE CASCADE, licao TEXT NOT NULL, ok BOOLEAN NOT NULL, nota INT, em TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS tentativas_aluno_idx ON tentativas (aluno_id, licao);
CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS formador_sessoes (token TEXT PRIMARY KEY, expira TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS formador_falhas (em TIMESTAMPTZ NOT NULL DEFAULT now());

-- Passwords e sessões dos alunos (dez. 2026)
ALTER TABLE alunos ADD COLUMN IF NOT EXISTS pin_hash TEXT;
CREATE TABLE IF NOT EXISTS aluno_sessoes (token TEXT PRIMARY KEY, aluno_id BIGINT NOT NULL REFERENCES alunos(id) ON DELETE CASCADE, expira TIMESTAMPTZ NOT NULL);
CREATE INDEX IF NOT EXISTS aluno_sessoes_aluno_idx ON aluno_sessoes (aluno_id);
CREATE TABLE IF NOT EXISTS aluno_falhas (nome_key TEXT NOT NULL, em TIMESTAMPTZ NOT NULL DEFAULT now());
