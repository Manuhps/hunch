/**
 * Estado do pop-up das regras. O texto vive só em RulesContent.vue;
 * o endereço /regras continua a ser a página completa, para partilhar ou abrir direto.
 */
import { ref } from 'vue';
import { isPlainLeftClick } from './rulesFocus.js';

/** Verdadeiro enquanto o pop-up está visível por cima do ecrã atual. */
export const rulesOpen = ref(false);

// Elemento que abriu o pop-up, para lhe devolver o foco ao fechar.
let opener = null;

/** Abre o pop-up e guarda quem o pediu. */
export function openRules(fromEl) {
  opener = fromEl instanceof HTMLElement ? fromEl : document.activeElement;
  rulesOpen.value = true;
}

/** Fecha o pop-up. O diálogo devolve o foco ao abrir. */
export function closeRules() {
  rulesOpen.value = false;
}

/** Elemento a focar depois de fechar, ou null se já não existir. */
export function rulesOpener() {
  return opener;
}

/** Esquece o abridor depois de o foco ter sido devolvido. */
export function clearRulesOpener() {
  opener = null;
}

/**
 * Clique em «Regras» ou «Regras do jogo»: abre o pop-up no mesmo ecrã.
 * Com teclas modificadoras ou noutro botão, o href="/regras" segue o caminho normal.
 */
export function onRulesLinkClick(event) {
  if (!isPlainLeftClick(event)) return;
  event.preventDefault();
  openRules(event.currentTarget);
}
