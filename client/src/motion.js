/**
 * Utilitários de movimento para microinterações:
 * - leitura segura de prefers-reduced-motion;
 * - interpolação de números de pontos (curta e interrompível).
 */

/**
 * Devolve verdadeiro quando o utilizador pediu movimento reduzido no sistema operativo.
 * Aceita matchMedia opcional para poder ser testado sem browser.
 */
export function prefersReducedMotion(matchMediaFn = typeof window !== 'undefined' ? window.matchMedia : null) {
  if (typeof matchMediaFn !== 'function') return false;
  try {
    return Boolean(matchMediaFn('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

/**
 * Calcula o valor inteiro a mostrar num instante da contagem animada entre "from" e "to".
 * Usa uma curva ease-out cúbica; devolve exatamente "to" quando progress >= 1.
 */
export function scoreStepValue(from, to, progress) {
  if (from === to) return to;
  const clamped = Math.max(0, Math.min(1, progress));
  if (clamped >= 1) return to;
  const eased = 1 - Math.pow(1 - clamped, 3);
  return Math.round(from + (to - from) * eased);
}
