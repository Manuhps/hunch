/**
 * Estado do pop-up das regras. O texto vive só em RulesContent.vue;
 * o endereço /regras continua a ser a página completa, para partilhar ou abrir direto.
 * Abrir o pop-up acrescenta uma entrada no histórico com o mesmo URL, para o botão
 * Voltar do browser (e o gesto no telemóvel) fecharem o pop-up sem sair da sala.
 */
import { ref } from 'vue';
import { isPlainLeftClick } from './rulesFocus.js';

/** Verdadeiro enquanto o pop-up está visível por cima do ecrã atual. */
export const rulesOpen = ref(false);

// Marca no history.state a entrada criada ao abrir o pop-up.
const HISTORY_KEY = 'hunchRules';

// Elemento que abriu o pop-up, para lhe devolver o foco ao fechar.
let opener = null;

/** Abre o pop-up e guarda quem o pediu. */
export function openRules(fromEl) {
  opener = fromEl instanceof HTMLElement ? fromEl : document.activeElement;
  if (!rulesOpen.value) {
    history.pushState({ [HISTORY_KEY]: true }, '', location.href);
  }
  rulesOpen.value = true;
}

/** Fecha o pop-up. Se a entrada do histórico ainda estiver ativa, recua-a. */
export function closeRules() {
  if (!rulesOpen.value) return;
  if (history.state && history.state[HISTORY_KEY]) {
    history.back();
    return;
  }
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

// Voltar ou avançar no browser: se o pop-up estava aberto, fecha-o e mantém o ecrã atual.
window.addEventListener('popstate', () => {
  if (rulesOpen.value && !(history.state && history.state[HISTORY_KEY])) {
    rulesOpen.value = false;
  }
});
