/**
 * Formatação de tempos e etiquetas mostradas nos ecrãs.
 */

/** Converte milissegundos em "m:ss", arredondando para cima para o último segundo só acabar quando chega a zero. */
export function formatSeconds(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return m + ':' + s;
}

/** Nome da dificuldade em pt-PT, a partir do valor guardado no banco de perguntas. */
export const DIFFICULTY_LABEL = { facil: 'Fácil', intermedia: 'Intermédia', dificil: 'Difícil' };
