<!--
  Pop-up das regras: abre por cima do ecrã atual, sem sair da sala nem perder a sessão.
  Fecha com o botão Fechar, com Escape e com um clique fora do painel.
  O foco fica preso no diálogo e volta ao link que o abriu. O texto vem só de RulesContent.vue.
-->
<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import RulesContent from './RulesContent.vue';
import { clearRulesOpener, closeRules, rulesOpener, rulesOpen } from '../rulesDialog.js';
import { FOCUSABLE_SELECTOR, wrapFocusIndex } from '../rulesFocus.js';

const panel = ref(null);
const closeBtn = ref(null);

/** Controlos focáveis visíveis dentro do painel, pela ordem do documento. */
function focusable() {
  if (!panel.value) return [];
  return [...panel.value.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  );
}

/** Impede o fundo de receber foco e de fazer scroll enquanto o pop-up está aberto. */
function lockBackground(lock) {
  const app = document.getElementById('app');
  if (lock) {
    document.body.classList.add('rules-dialog-open');
    if (app) app.setAttribute('inert', '');
  } else {
    document.body.classList.remove('rules-dialog-open');
    if (app) app.removeAttribute('inert');
  }
}

/** Devolve o foco ao link que abriu o pop-up, se ainda estiver na página. */
function restoreFocus() {
  const el = rulesOpener();
  clearRulesOpener();
  if (el && typeof el.focus === 'function' && document.contains(el)) el.focus();
}

function onKeydown(event) {
  if (!rulesOpen.value) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeRules();
    return;
  }
  if (event.key !== 'Tab') return;
  const items = focusable();
  event.preventDefault();
  if (!items.length) {
    panel.value?.focus();
    return;
  }
  // O Tab circula só dentro do painel: no último volta ao primeiro, e o inverso com Shift.
  const current = items.indexOf(document.activeElement);
  const next = wrapFocusIndex(current, items.length, event.shiftKey);
  items[next].focus();
}

watch(rulesOpen, async (open) => {
  if (open) {
    lockBackground(true);
    await nextTick();
    closeBtn.value?.focus();
  } else {
    lockBackground(false);
    await nextTick();
    restoreFocus();
  }
});

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  if (rulesOpen.value) {
    lockBackground(true);
    nextTick(() => closeBtn.value?.focus());
  }
});

onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown);
  lockBackground(false);
});
</script>

<template>
  <Teleport to="body">
    <div v-if="rulesOpen" class="rules-overlay" @click.self="closeRules">
      <div
        ref="panel"
        class="rules-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="regras-titulo"
        tabindex="-1"
      >
        <header class="rules-dialog__head">
          <h2 id="regras-titulo">Regras do jogo</h2>
          <button ref="closeBtn" type="button" class="btn btn--small rules-dialog__close" @click="closeRules">Fechar</button>
        </header>
        <!-- O texto longo faz scroll dentro do painel, sem mexer no ecrã de trás. -->
        <div class="rules-dialog__body info" tabindex="0" role="region" aria-label="Texto das regras">
          <RulesContent />
        </div>
      </div>
    </div>
  </Teleport>
</template>
