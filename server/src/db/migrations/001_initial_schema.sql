-- Migração 001: esquema inicial do Hunch em PostgreSQL (temas, perguntas, pistas e baralhos personalizados).
-- Esquema aprovado pelo Manuel. Não inclui histórico de partidas.
-- O executor de migrações (migrate.js) corre este ficheiro dentro de uma transação e regista a versão em schema_migrations.

-- Controlo de migrações já aplicadas, para o arranque ser repetível sem erros.
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Temas oficiais (e futuros temas personalizados). O tema «geral» continua virtual e não é guardado aqui.
CREATE TABLE themes (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'official' CHECK (kind IN ('official', 'custom')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Donos de baralhos sem contas nem dados pessoais: guarda-se só o hash do código de edição.
CREATE TABLE deck_owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Banco de perguntas (oficiais com owner_id NULL; personalizadas com owner_id preenchido).
CREATE TABLE questions (
  id BIGSERIAL PRIMARY KEY,
  legacy_id INTEGER UNIQUE,
  theme_id BIGINT REFERENCES themes(id) ON DELETE RESTRICT,
  owner_id UUID REFERENCES deck_owners(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL CHECK (char_length(btrim(prompt)) BETWEEN 1 AND 240),
  answer TEXT NOT NULL CHECK (char_length(btrim(answer)) BETWEEN 1 AND 120),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('facil', 'intermedia', 'dificil')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Perguntas oficiais têm sempre tema; perguntas de um dono podem existir só num baralho.
  CHECK (owner_id IS NOT NULL OR theme_id IS NOT NULL)
);

-- Índice para filtrar rapidamente perguntas oficiais por tema e dificuldade.
CREATE INDEX idx_questions_theme_difficulty ON questions (theme_id, difficulty)
  WHERE owner_id IS NULL;

-- Três pistas normalizadas por pergunta, sempre nas posições 1, 2 e 3.
CREATE TABLE question_hints (
  question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 3),
  text TEXT NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 200),
  PRIMARY KEY (question_id, position)
);

-- Baralhos personalizados criados pelos jogadores.
CREATE TABLE decks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Za-z0-9_-]{6,16}$'),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  owner_id UUID NOT NULL REFERENCES deck_owners(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ligação muitos-para-muitos: um baralho pode misturar perguntas oficiais e próprias.
CREATE TABLE deck_questions (
  deck_id UUID NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 1),
  PRIMARY KEY (deck_id, question_id),
  UNIQUE (deck_id, position)
);
