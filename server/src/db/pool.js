/**
 * Ligação ao PostgreSQL: cria o Pool do driver `pg` a partir da configuração e trata os erros
 * sem nunca mostrar o DATABASE_URL, que pode conter a palavra-passe da base de dados.
 */
import pg from 'pg';

/** Erro de base de dados já limpo: a mensagem nunca contém o DATABASE_URL nem credenciais. */
export class DatabaseError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'DatabaseError';
    if (code) this.code = code;
  }
}

/**
 * Lê o utilizador e a palavra-passe de um URL de ligação, descodificados, para os poder esconder
 * caso apareçam numa mensagem de erro. Devolve uma lista vazia se o URL não for válido.
 */
function credentialsFromUrl(connectionString) {
  try {
    const url = new URL(connectionString);
    return [url.username, url.password]
      .filter(Boolean)
      .flatMap((value) => {
        try {
          return [value, decodeURIComponent(value)];
        } catch {
          return [value];
        }
      });
  } catch {
    return [];
  }
}

/**
 * Devolve a mensagem de um erro sem o URL de ligação, sem credenciais e sem URLs postgres:// soltos.
 * Usar sempre antes de registar um erro da base de dados.
 */
export function safeDbErrorMessage(err, connectionString = '') {
  let message = String(err?.message || 'erro desconhecido');
  if (connectionString) message = message.split(connectionString).join('[DATABASE_URL oculto]');
  for (const secret of credentialsFromUrl(connectionString)) {
    if (secret.length >= 3) message = message.split(secret).join('[oculto]');
  }
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, '[DATABASE_URL oculto]');
}

/**
 * Cria o Pool de ligações. Exige DATABASE_URL. Com SSL ativo, o certificado do servidor é verificado
 * (rejectUnauthorized: true), para a ligação não poder ser intercetada.
 */
export function createPool({ databaseUrl, databaseSsl = false } = {}) {
  if (typeof databaseUrl !== 'string' || databaseUrl.trim() === '') {
    throw new DatabaseError('DATABASE_URL não está definida. Define-a no ambiente ou no ficheiro .env.');
  }
  const connectionString = databaseUrl.trim();
  const pool = new pg.Pool({
    connectionString,
    ssl: databaseSsl ? { rejectUnauthorized: true } : undefined,
    // Poucas ligações chegam: o arranque lê o banco oficial e, com o pool persistente, as rotas de baralhos.
    max: 5,
    connectionTimeoutMillis: 10_000,
  });
  // Um erro numa ligação inativa não pode derrubar o processo nem mostrar o URL.
  pool.on('error', (err) => {
    console.error('[db] erro numa ligação inativa:', safeDbErrorMessage(err, connectionString));
  });
  return pool;
}
