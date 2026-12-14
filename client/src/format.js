export function formatSeconds(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return m + ':' + s;
}

export const DIFFICULTY_LABEL = { facil: 'Fácil', intermedia: 'Intermédia', dificil: 'Difícil' };
