<!--
  Ecrã de entrada, mostrado quando a app abre: o logótipo do Hunch e uma breve explicação do jogo.
  Fica visível até o servidor estar ligado e durante pelo menos 1,2 s, para não piscar; depois mostra o botão
  "Continuar". Se a ligação falhar, mostra uma mensagem calma e a opção de tentar de novo.
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { retryConnection, store } from '../store.js';

const emit = defineEmits(['continue']);

// Tempo mínimo em que o ecrã fica visível, mesmo que a ligação seja imediata.
const MIN_MS = 1200;
const minPassed = ref(false);
let timer;
onMounted(() => {
  timer = setTimeout(() => {
    minPassed.value = true;
  }, MIN_MS);
});
onUnmounted(() => clearTimeout(timer));

// O botão só aparece depois do tempo mínimo e com o servidor ligado.
const canContinue = computed(() => minPassed.value && store.everConnected);
// Falhou e ainda nunca ligou: mostra a mensagem e "Tentar de novo".
const failed = computed(() => store.connectFailed && !store.everConnected);
</script>

<template>
  <section class="screen intro">
    <LogoHunch />
    <!-- Como se joga, em 3 passos numerados que entram em cascata (só CSS). -->
    <ol class="intro__steps">
      <li class="intro__step"><span class="intro__num" aria-hidden="true">01</span><p>Em cada ronda, um jogador é sorteado para apresentar e lê uma pergunta em voz alta.</p></li>
      <li class="intro__step"><span class="intro__num" aria-hidden="true">02</span><p>Os outros carregam no botão para responder e têm 3 segundos para dizer a resposta.</p></li>
      <li class="intro__step"><span class="intro__num" aria-hidden="true">03</span><p>O apresentador decide se está certa: quem acertar ganha 1 ponto, em 5 rondas.</p></li>
    </ol>

    <div class="intro__action" aria-live="polite">
      <template v-if="failed">
        <p class="muted">Não foi possível ligar ao servidor. Verifica a ligação à internet.</p>
        <button class="btn" @click="retryConnection()">Tentar de novo</button>
      </template>
      <button v-else-if="canContinue" class="btn btn--primary intro__fade intro__continue" @click="emit('continue')">Continuar</button>
      <p v-else class="muted intro__status"><span class="intro__bar" aria-hidden="true"></span>A ligar ao servidor…</p>
    </div>
  </section>
</template>
