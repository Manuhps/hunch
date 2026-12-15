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

/** Junta todos os valores configuráveis do jogo. */
export function loadConfig(env = process.env) {
  return {
    port: readNumber(env, 'PORT', 3000),
    rounds: readNumber(env, 'ROUNDS', 5),
    minPlayers: readNumber(env, 'MIN_PLAYERS', 2),
    maxConsecutiveAttempts: readNumber(env, 'MAX_CONSECUTIVE_ATTEMPTS', 3),
    // A pista 1 aparece HINT1_MS depois de as respostas abrirem pela primeira vez (60 s); a pista 2 aparece
    // HINT2_MS depois da pista 1 (90 s) e a pista 3 aparece HINT3_MS depois da pista 2 (120 s).
    hint1Ms: readNumber(env, 'HINT1_MS', 60_000),
    hint2Ms: readNumber(env, 'HINT2_MS', 30_000),
    hint3Ms: readNumber(env, 'HINT3_MS', 30_000),
    drawMs: readNumber(env, 'DRAW_MS', 3_500),
    // Tempo que o jogador tem para responder depois de carregar no botão (3 s). Quando acaba, nada é dado como
    // errado: a resposta fica à espera da avaliação do apresentador, que avalia sem limite de tempo.
    answerMs: readNumber(env, 'ANSWER_MS', 3_000),
    roundEndMs: readNumber(env, 'ROUND_END_MS', 6_000),
    // Tempo em que se mostra "Errada" antes de os botões voltarem a abrir (WRONG_FEEDBACK_MS).
    wrongFeedbackMs: readNumber(env, 'WRONG_FEEDBACK_MS', 2_000),
    roomTtlMs: readNumber(env, 'ROOM_TTL_MS', 10 * 60_000),
  };
}
