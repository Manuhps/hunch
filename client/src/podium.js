/**
 * Regra do pódio na folha de pontos.
 *
 * A posição conta os empates (mesma pontuação, mesma posição: 1, 1, 3). Com 5 ou mais jogadores
 * destacam-se as posições 1 a 3 (um empate no 3.º lugar entra todo no pódio); com 4 ou menos, só o 1.º.
 * Se ninguém tiver pontos, não há pódio, como antes.
 */

/** Número mínimo de jogadores para haver pódio com 2.º e 3.º lugar. */
export const PODIUM_MIN_PLAYERS = 5;

/**
 * Diz que destaque tem uma linha da folha de pontos.
 * @param {number} pos posição do jogador (1 = primeiro)
 * @param {number} playerCount número de jogadores na folha
 * @param {number} score pontos do jogador
 * @returns {'win' | 'podium' | null} 'win' para o 1.º, 'podium' para o 2.º e 3.º, null sem destaque
 */
export function podiumLevel(pos, playerCount, score) {
  if (score <= 0) return null;
  if (pos === 1) return 'win';
  if (playerCount >= PODIUM_MIN_PLAYERS && pos <= 3) return 'podium';
  return null;
}
