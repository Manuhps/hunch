<!--
  Ecrã de entrada, mostrado quando a app abre: o logótipo do Hunch e uma breve explicação do jogo.
  Fica visível até o servidor estar ligado e durante pelo menos 1,2 s, para não piscar; depois mostra o botão
  "Entrar". Se a ligação falhar, mostra uma mensagem calma e a opção de tentar de novo.
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { startTextDecode } from '../motion.js';
import { retryConnection, store } from '../store.js';

const emit = defineEmits(['continue']);

// Tempo mínimo em que o ecrã fica visível, mesmo que a ligação seja imediata.
const MIN_MS = 1450; // o botão Entrar aparece logo depois de o passo 3 assentar
const minPassed = ref(false);
let timer;
onMounted(() => {
  timer = setTimeout(() => {
    minPassed.value = true;
  }, MIN_MS);
});
onUnmounted(() => clearTimeout(timer));

// Passos com text decode em sequência: o 1 acaba antes de o 2 começar, e o 2 antes do 3
// (Hunch de 0 a 380 ms; passos aos 380, 720 e 1060 ms, 320 ms cada).
const NUMEROS = ['01', '02', '03'];
const TITULOS = ['Sai o apresentador.', 'Quem for mais rápido carrega.', 'Certa vale 1 ponto.'];
const ATRASOS = [380, 720, 1060];
const numeros = ref([...NUMEROS]);
const titulos = ref([...TITULOS]);
const paragens = [];
onMounted(() => {
  NUMEROS.forEach((n, i) => {
    // Número e título do passo descodificam juntos, com o mesmo atraso.
    paragens.push(
      startTextDecode(n, { duration: 320, delay: ATRASOS[i], onFrame: (txt) => (numeros.value[i] = txt) }),
      startTextDecode(TITULOS[i], { duration: 320, delay: ATRASOS[i], onFrame: (txt) => (titulos.value[i] = txt) }),
    );
  });
});
// Cancela os decodes se o ecrã sair a meio.
onUnmounted(() => paragens.forEach((parar) => parar()));

// O botão só aparece depois do tempo mínimo e com o servidor ligado.
const canContinue = computed(() => minPassed.value && store.everConnected);
// Falhou e ainda nunca ligou: mostra a mensagem e "Tentar de novo".
const failed = computed(() => store.connectFailed && !store.everConnected);
</script>

<template>
  <section class="screen intro">
    <!-- O logótipo faz o decode do nome e o buzz completo 1 vez ao abrir. -->
    <LogoHunch decodificar animar-entrada />
    <!-- Como se joga, em 3 passos numerados que entram em cascata (só CSS). -->
    <ol class="intro__steps">
      <li class="intro__step"><span class="intro__num" aria-hidden="true">{{ numeros[0] }}</span><p><!-- Título com decode: o texto real fica para leitores de ecrã e reserva a largura; o decode é só visual. -->
        <strong class="decode"><span class="decode__reserva">Sai o apresentador.</span><span class="decode__vivo" aria-hidden="true">{{ titulos[0] }}</span></strong> Em cada ronda, um de vocês lê a pergunta em voz alta.</p></li>
      <li class="intro__step"><span class="intro__num" aria-hidden="true">{{ numeros[1] }}</span><p><!-- Título com decode: o texto real fica para leitores de ecrã e reserva a largura; o decode é só visual. -->
        <strong class="decode"><span class="decode__reserva">Quem for mais rápido carrega.</span><span class="decode__vivo" aria-hidden="true">{{ titulos[1] }}</span></strong> Só tens 3 segundos para responder.</p></li>
      <li class="intro__step"><span class="intro__num" aria-hidden="true">{{ numeros[2] }}</span><p><!-- Título com decode: o texto real fica para leitores de ecrã e reserva a largura; o decode é só visual. -->
        <strong class="decode"><span class="decode__reserva">Certa vale 1 ponto.</span><span class="decode__vivo" aria-hidden="true">{{ titulos[2] }}</span></strong> Várias rondas até descobrir quem ganha.</p></li>
    </ol>

    <div class="intro__action" aria-live="polite">
      <template v-if="failed">
        <p class="muted">Não foi possível ligar ao servidor. Verifica a ligação à internet.</p>
        <button class="btn" @click="retryConnection()">Tentar de novo</button>
      </template>
      <button v-else-if="canContinue" class="btn btn--primary intro__fade intro__continue" @click="emit('continue')">Entrar</button>
      <p v-else class="muted intro__status"><span class="intro__bar" aria-hidden="true"></span>A ligar ao servidor…</p>
    </div>
  </section>
</template>
