/**
 * Importação do banco oficial de perguntas (server/data/perguntas.json) para o PostgreSQL.
 * É idempotente: correr várias vezes atualiza os mesmos registos em vez de os duplicar.
 * Uso: npm run db:seed
 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from '../config.js';
import { loadBank, normalize, validateBank, validateHintStyle } from '../game/questions.js';
import { DatabaseError, createPool, safeDbErrorMessage } from './pool.js';
import { runMigrations } from './migrate.js';

const defaultBankPath = fileURLToPath(new URL('../../data/perguntas.json', import.meta.url));

/**
 * Slug de um tema: minúsculas, sem acentos e com hífens no lugar de espaços ou símbolos.
 * Ex.: "ciência" -> "ciencia", "Portugal" -> "portugal", "Cultura geral" -> "cultura-geral".
 */
export function themeSlug(theme) {
  return normalize(theme)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Importa os temas oficiais, as perguntas e as três pistas de cada uma, tudo numa transação.
 * O banco é validado antes com as mesmas regras do arranque do servidor (questions.js).
 * Devolve as contagens de temas, perguntas e pistas tratadas.
 */
export async function seedOfficialBank(pool, bank) {
  // Mesmas regras de qualidade do arranque do servidor: estrutura, ids únicos, dificuldade e pistas.
  validateHintStyle(validateBank(bank));

  // Temas distintos (nome -> slug). Dois nomes diferentes com o mesmo slug seriam um erro de dados.
  const slugByName = new Map();
  const namesBySlug = new Map();
  for (const q of bank) {
    const slug = themeSlug(q.tema);
    if (!slug) throw new DatabaseError('Tema sem slug válido: ' + JSON.stringify(q.tema));
    const other = namesBySlug.get(slug);
    if (other !== undefined && other !== q.tema) {
      throw new DatabaseError('Dois temas geram o mesmo slug "' + slug + '": ' + other + ' e ' + q.tema);
    }
    namesBySlug.set(slug, q.tema);
    slugByName.set(q.tema, slug);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Upsert de cada tema pelo slug: atualiza o nome se mudou e garante que fica marcado como oficial.
    const themeIdByName = new Map();
    for (const [name, slug] of slugByName) {
      const { rows } = await client.query(
        `INSERT INTO themes (slug, name, kind) VALUES ($1, $2, 'official')
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, kind = 'official', updated_at = NOW()
         RETURNING id`,
        [slug, name],
      );
      themeIdByName.set(name, rows[0].id);
    }

    let hints = 0;
    for (const q of bank) {
      // Upsert pelo id original do JSON (legacy_id), para a importação poder repetir-se sem duplicados.
      // owner_id fica NULL: são perguntas oficiais.
      const { rows } = await client.query(
        `INSERT INTO questions (legacy_id, theme_id, owner_id, prompt, answer, difficulty)
         VALUES ($1, $2, NULL, $3, $4, $5)
         ON CONFLICT (legacy_id) DO UPDATE SET
           theme_id = EXCLUDED.theme_id,
           owner_id = NULL,
           prompt = EXCLUDED.prompt,
           answer = EXCLUDED.answer,
           difficulty = EXCLUDED.difficulty,
           updated_at = NOW()
         RETURNING id`,
        [q.id, themeIdByName.get(q.tema), q.pergunta, q.resposta, q.dificuldade],
      );
      const questionId = rows[0].id;

      // As três pistas ficam nas posições 1, 2 e 3; upsert pela chave (question_id, position).
      const texts = [q.pista1, q.pista2, q.pista3];
      for (let i = 0; i < texts.length; i++) {
        await client.query(
          `INSERT INTO question_hints (question_id, position, text) VALUES ($1, $2, $3)
           ON CONFLICT (question_id, position) DO UPDATE SET text = EXCLUDED.text`,
          [questionId, i + 1, texts[i]],
        );
        hints += 1;
      }
    }

    await client.query('COMMIT');
    return { themes: slugByName.size, questions: bank.length, hints };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Entrada de linha de comandos: aplica migrações pendentes, importa o banco oficial e mostra as contagens. */
async function main() {
  const config = loadConfig();
  // Lê e valida o JSON antes de ligar à base de dados.
  const bank = loadBank(defaultBankPath);
  const pool = createPool(config);
  try {
    await runMigrations(pool);
    const counts = await seedOfficialBank(pool, bank);
    console.log(
      '[db] banco oficial importado: ' + counts.themes + ' temas, ' + counts.questions + ' perguntas, ' + counts.hints + ' pistas.',
    );
  } finally {
    await pool.end();
  }
}

// Só corre a linha de comandos quando este ficheiro é executado diretamente.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('[db] erro na importação:', safeDbErrorMessage(err, loadConfig().databaseUrl));
    process.exitCode = 1;
  });
}
