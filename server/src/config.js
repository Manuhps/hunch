/**
 * Configuração em tempo de execução. Todos os valores podem ser substituídos por uma
 * variável de ambiente, que é como o teste de fumo encurta os tempos.
 */
/** Lê um número não negativo de uma variável de ambiente; se faltar ou for inválido usa o valor por omissão. */
function readNumber(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Lê uma lista separada por vírgulas de origens permitidas (normalizadas em minúsculas). */
function readOrigins(env, name) {
  const raw = env[name];
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Junta todos os valores configuráveis do jogo e das proteções do servidor. */
export function loadConfig(env = process.env) {
  return {
    port: readNumber(env, 'PORT', 3000),
    // Por defeito as rondas adaptam-se ao tamanho da sala (6, 12 ou 18); se ROUNDS for definido, fica fixo.
    rounds: readNumber(env, 'ROUNDS', 6),
    autoRounds: env.ROUNDS === undefined || env.ROUNDS === '',
    minPlayers: readNumber(env, 'MIN_PLAYERS', 2),
    maxPlayers: readNumber(env, 'MAX_PLAYERS', 16),
    maxConsecutiveAttempts: readNumber(env, 'MAX_CONSECUTIVE_ATTEMPTS', 3),
    // A pista 1 aparece HINT1_MS depois de as respostas abrirem pela primeira vez (10 s); a pista 2 aparece
    // HINT2_MS depois da pista 1 (15 s no total) e a pista 3 aparece HINT3_MS depois da pista 2 (20 s no total).
    hint1Ms: readNumber(env, 'HINT1_MS', 10_000),
    hint2Ms: readNumber(env, 'HINT2_MS', 5_000),
    hint3Ms: readNumber(env, 'HINT3_MS', 5_000),
    drawMs: readNumber(env, 'DRAW_MS', 3_500),
    // Tempo que o jogador tem para responder depois de carregar no botão (3 s). Quando acaba, nada é dado como
    // errado: a resposta fica à espera da avaliação do apresentador, que avalia sem limite de tempo.
    answerMs: readNumber(env, 'ANSWER_MS', 3_000),
    roundEndMs: readNumber(env, 'ROUND_END_MS', 6_000),
    // Tempo em que se mostra "Errada" antes de os botões voltarem a abrir (WRONG_FEEDBACK_MS).
    wrongFeedbackMs: readNumber(env, 'WRONG_FEEDBACK_MS', 2_000),
    roomTtlMs: readNumber(env, 'ROOM_TTL_MS', 10 * 60_000),

    // Limites de segurança e proteção contra abuso (configuráveis por variável de ambiente).
    maxRooms: readNumber(env, 'MAX_ROOMS', 500),
    maxConnectionsPerIp: readNumber(env, 'MAX_CONNECTIONS_PER_IP', 20),
    httpRateLimitMax: readNumber(env, 'HTTP_RATE_LIMIT_MAX', 120),
    httpRateLimitWindowMs: readNumber(env, 'HTTP_RATE_LIMIT_WINDOW_MS', 60_000),
    createRoomRateLimitMax: readNumber(env, 'CREATE_ROOM_RATE_LIMIT_MAX', 10),
    createRoomRateLimitWindowMs: readNumber(env, 'CREATE_ROOM_RATE_LIMIT_WINDOW_MS', 60_000),
    socketEventRateLimitMax: readNumber(env, 'SOCKET_EVENT_RATE_LIMIT_MAX', 40),
    socketEventRateLimitWindowMs: readNumber(env, 'SOCKET_EVENT_RATE_LIMIT_WINDOW_MS', 10_000),
    maxHttpBufferSize: readNumber(env, 'MAX_HTTP_BUFFER_SIZE', 16 * 1024),
    allowedOrigins: readOrigins(env, 'ALLOWED_ORIGINS'),

    // Limites de escrita dos baralhos personalizados (por IP). POST é mais apertado do que PUT/DELETE.
    deckCreateRateLimitMax: readNumber(env, 'DECK_CREATE_RATE_LIMIT_MAX', 10),
    deckCreateRateLimitWindowMs: readNumber(env, 'DECK_CREATE_RATE_LIMIT_WINDOW_MS', 60 * 60_000),
    deckWriteRateLimitMax: readNumber(env, 'DECK_WRITE_RATE_LIMIT_MAX', 30),
    deckWriteRateLimitWindowMs: readNumber(env, 'DECK_WRITE_RATE_LIMIT_WINDOW_MS', 60 * 60_000),

    // Ligação opcional ao PostgreSQL. Com DATABASE_URL, o arranque lê o banco oficial da base;
    // sem ela, ou se a base falhar, o servidor usa server/data/perguntas.json.
    // Nunca registar este valor em logs, porque pode conter a palavra-passe da base de dados.
    databaseUrl: typeof env.DATABASE_URL === 'string' ? env.DATABASE_URL.trim() : '',
    // SSL da ligação: ativo com DATABASE_SSL igual a 'true', '1' ou 'require' (sem distinguir maiúsculas).
    databaseSsl: ['true', '1', 'require'].includes(String(env.DATABASE_SSL ?? '').trim().toLowerCase()),
  };
}
