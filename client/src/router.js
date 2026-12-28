/**
 * Navegação simples com o histórico do browser (URLs reais como /regras), sem biblioteca extra.
 * /privacidade e /termos continuam a ser páginas próprias. /regras também abre em página inteira
 * quando se visita o endereço; na app, um clique simples em «Regras» abre um pop-up e não muda de página.
 * /baralhos é o ecrã para criar, editar e apagar baralhos personalizados.
 */
import { ref } from 'vue';

// Páginas com URL próprio, servidas pela app.
export const INFO_PATHS = ['/regras', '/privacidade', '/termos', '/baralhos'];

/** Caminho atual, normalizado sem barra final (exceto a raiz). */
function currentPath() {
  const p = location.pathname.replace(/\/+$/, '');
  return p || '/';
}

export const route = ref(currentPath());

// Botões "voltar" e "avançar" do browser.
window.addEventListener('popstate', () => {
  route.value = currentPath();
});

/** Muda de página no mesmo separador, sem recarregar. */
export function navigate(path) {
  history.pushState(null, '', path);
  route.value = currentPath();
  window.scrollTo(0, 0);
}

/**
 * Clique num link interno: usa a navegação sem recarregar, exceto se abrir em novo separador
 * ou se for um clique com teclas modificadoras (o browser trata disso).
 */
export function onLinkClick(event, path) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (event.currentTarget.target === '_blank') return;
  event.preventDefault();
  navigate(path);
}
