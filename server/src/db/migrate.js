/**
 * Executor de migrações SQL: aplica por ordem os ficheiros .sql de ./migrations que ainda não foram
 * aplicados, cada um dentro de uma transação, e regista-os em schema_migrations. Correr duas vezes
 * não repete nada. Uso: npm run db:migrate
 */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from '../config.js';
import { DatabaseError, createPool, safeDbErrorMessage } from './pool.js';

const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations', import.meta.url));

/** Nome aceite para um ficheiro de migração: número de ordem, underscore e nome, terminado em .sql. */
const MIGRATION_FILE = /^\d{3}_[a-z0-9_]+\.sql$/;

/** Chave fixa do cadeado consultivo, para duas migrações em simultâneo não se atropelarem. */
const MIGRATION_LOCK_KEY = 727_001;

/** Lista os ficheiros de migração por ordem alfabética (que é a ordem numérica, pelo prefixo 001, 002...). */
export async function listMigrationFiles(dir = MIGRATIONS_DIR) {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (!MIGRATION_FILE.test(file)) {
      throw new DatabaseError('Nome de migração inválido: ' + file + ' (esperado, por exemplo, 001_initial_schema.sql).');
    }
  }
  return files;
}

/**
 * Aplica as migrações pendentes. Devolve { applied, skipped } com os nomes dos ficheiros aplicados agora
 * e dos que já estavam aplicados.
 */
export async function runMigrations(pool, { dir = MIGRATIONS_DIR } = {}) {
  const files = await listMigrationFiles(dir);
  const client = await pool.connect();
  const applied = [];
  const skipped = [];
  try {
    // Cadeado ao nível da sessão: outra execução espera aqui até esta terminar.
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    // A tabela de controlo pode ainda não existir na primeira execução.
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    const done = new Set((await client.query('SELECT version FROM schema_migrations')).rows.map((r) => r.version));

    for (const file of files) {
      if (done.has(file)) {
        skipped.push(file);
        continue;
      }
      const sql = await readFile(dir + '/' + file, 'utf8');
      // Cada migração é atómica: se falhar a meio, nada dela fica aplicado.
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new DatabaseError('A migração ' + file + ' falhou: ' + (err?.message || 'erro desconhecido'), err?.code);
      }
    }
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    } catch {
      // Se a ligação caiu, o cadeado é libertado pelo próprio PostgreSQL.
    }
    client.release();
  }
  return { applied, skipped };
}

/** Entrada de linha de comandos: lê a configuração, aplica as migrações e fecha o Pool. */
async function main() {
  const config = loadConfig();
  const pool = createPool(config);
  try {
    const { applied, skipped } = await runMigrations(pool);
    console.log('[db] migrações aplicadas: ' + (applied.length ? applied.join(', ') : 'nenhuma'));
    console.log('[db] migrações já aplicadas antes: ' + (skipped.length ? skipped.join(', ') : 'nenhuma'));
  } finally {
    await pool.end();
  }
}

// Só corre a linha de comandos quando este ficheiro é executado diretamente.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('[db] erro nas migrações:', safeDbErrorMessage(err, loadConfig().databaseUrl));
    process.exitCode = 1;
  });
}
