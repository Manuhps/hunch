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

// ---- Text decode: letras ou dígitos a rodar até assentar no texto final ----

const MAIUSCULAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MINUSCULAS = 'abcdefghijklmnopqrstuvwxyz';
const DIGITOS = '0123456789';

/** Número pseudoaleatório determinístico a partir da posição e do passo (sem Math.random, para ser testável). */
function misturar(i, tick) {
  let h = (i + 1) * 374761393 + (tick + 1) * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return Math.abs(h ^ (h >>> 16));
}

/**
 * Devolve o texto a mostrar num instante do decode.
 * - progress de 0 a 1: os caracteres revelam-se da esquerda para a direita;
 * - dígitos rodam só entre 0 e 9; letras mantêm maiúscula ou minúscula do original;
 * - espaços e outros sinais ficam sempre no lugar, e o comprimento nunca muda;
 * - opts.tick muda os caracteres aleatórios a cada passo da animação.
 */
export function decodeTextFrame(target, progress, opts = {}) {
  const tick = opts.tick ?? 0;
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  if (p >= 1) return target;
  const chars = [...target];
  const revelados = Math.floor(p * chars.length);
  return chars
    .map((ch, i) => {
      if (i < revelados) return ch;
      let conjunto = null;
      if (/[0-9]/.test(ch)) conjunto = DIGITOS;
      else if (/[A-Z]/.test(ch)) conjunto = MAIUSCULAS;
      else if (/[a-z]/.test(ch)) conjunto = MINUSCULAS;
      if (!conjunto) return ch;
      return conjunto[misturar(i, tick) % conjunto.length];
    })
    .join('');
}

/**
 * Corre o decode com requestAnimationFrame e chama onFrame com o texto de cada instante.
 * Devolve uma função para cancelar (usar em onUnmounted ou para interromper).
 * Com movimento reduzido, mostra logo o texto final.
 */
export function startTextDecode(target, { duration = 420, delay = 0, stepMs = 45, onFrame }) {
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    onFrame(target);
    return () => {};
  }
  let rafId = null;
  let inicio = null;
  onFrame(decodeTextFrame(target, 0));
  function passo(agora) {
    if (inicio === null) inicio = agora + delay;
    const decorrido = agora - inicio;
    if (decorrido >= 0) {
      const progress = decorrido / duration;
      onFrame(decodeTextFrame(target, progress, { tick: Math.floor(decorrido / stepMs) }));
      if (progress >= 1) {
        rafId = null;
        return;
      }
    }
    rafId = requestAnimationFrame(passo);
  }
  rafId = requestAnimationFrame(passo);
  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    onFrame(target);
  };
}
