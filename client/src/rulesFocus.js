/**
 * Funções puras do pop-up das regras: ciclo do foco e clique simples.
 * Ficam sem Vue para poderem ser testadas com node:test, como o motion.js.
 */

/** Seletor dos controlos que entram no ciclo de Tab dentro do diálogo. */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Índice do próximo elemento no ciclo de Tab.
 * No último, Tab volta ao primeiro; no primeiro, Shift+Tab vai ao último.
 */
export function wrapFocusIndex(currentIndex, length, shiftKey) {
  if (length <= 0) return -1;
  if (currentIndex < 0) return shiftKey ? length - 1 : 0;
  if (shiftKey) return currentIndex <= 0 ? length - 1 : currentIndex - 1;
  return currentIndex >= length - 1 ? 0 : currentIndex + 1;
}

/**
 * Clique esquerdo sem teclas modificadoras: o pop-up trata disto.
 * Ctrl, Cmd, Shift, Alt ou outro botão deixam o browser abrir /regras.
 */
export function isPlainLeftClick(event) {
  if (!event || event.defaultPrevented) return false;
  if (event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  return true;
}
