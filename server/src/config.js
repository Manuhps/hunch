/**
 * Runtime configuration. Every value can be overridden with an environment
 * variable, which is how the smoke test shortens the timers.
 */
function readNumber(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function loadConfig(env = process.env) {
  return {
    port: readNumber(env, 'PORT', 3000),
    rounds: readNumber(env, 'ROUNDS', 5),
    minPlayers: readNumber(env, 'MIN_PLAYERS', 2),
    maxConsecutiveAttempts: readNumber(env, 'MAX_CONSECUTIVE_ATTEMPTS', 3),
    // Hint 1 appears HINT1_MS after buzzing first opens; hint 2 appears HINT2_MS after hint 1;
    // hint 3 appears HINT3_MS after hint 2.
    hint1Ms: readNumber(env, 'HINT1_MS', 60_000),
    hint2Ms: readNumber(env, 'HINT2_MS', 30_000),
    hint3Ms: readNumber(env, 'HINT3_MS', 30_000),
    drawMs: readNumber(env, 'DRAW_MS', 3_500),
    // Time the presenter has to mark Correta/Errada after a buzz; when it runs out it counts as Errada.
    answerMs: readNumber(env, 'ANSWER_MS', 3_000),
    roundEndMs: readNumber(env, 'ROUND_END_MS', 6_000),
    roomTtlMs: readNumber(env, 'ROOM_TTL_MS', 10 * 60_000),
  };
}
