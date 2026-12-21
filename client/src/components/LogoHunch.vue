<!--
  Logótipo do Hunch: o símbolo (um H geométrico com o botão de resposta laranja na barra do meio) e o nome "Hunch".
  O símbolo é um botão: ao tocar, o botão central afunda e fica amarelo, as barras do H recuam para os lados
  com mola e um anel amarelo expande para fora. Tudo em CSS; com movimento reduzido não há movimento.
-->
<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { prefersReducedMotion, startTextDecode } from '../motion.js';

// Com "semNome", mostra só o símbolo, maior e centrado (usado no ecrã inicial).
// Com "decodificar", o nome faz o efeito text decode ao aparecer (só na introdução).
const props = defineProps({ semNome: { type: Boolean, default: false }, decodificar: { type: Boolean, default: false },
  // Com "animarEntrada", o buzz completo do logótipo dispara 1 vez sozinho ao abrir (só na introdução).
  animarEntrada: { type: Boolean, default: false },
});

// Texto mostrado no nome; começa no final e só muda durante o decode.
const nomeVisivel = ref('Hunch');
let pararDecode = () => {};
onMounted(() => {
  if (props.decodificar && !props.semNome) {
    pararDecode = startTextDecode('Hunch', { duration: 380, onFrame: (txt) => (nomeVisivel.value = txt) });
  }
});
// Limpa o decode se o ecrã sair a meio.
onUnmounted(() => pararDecode());

// Número de toques: muda a chave do SVG, o que reinicia a animação de forma limpa a cada toque.
const toques = ref(0);

/** Dispara a animação do logótipo (pode ser repetida a qualquer momento, sem esperar pela anterior). */
function tocar() {
  toques.value += 1;
}

// Buzz automático de entrada: espera 80 ms para o símbolo aparecer no primeiro frame e depois dispara 1 vez,
// só se ninguém tiver tocado entretanto e sem movimento reduzido.
let entradaTimer = null;
onMounted(() => {
  if (!props.animarEntrada || prefersReducedMotion()) return;
  entradaTimer = setTimeout(() => {
    entradaTimer = null;
    if (toques.value === 0) tocar();
  }, 80);
});
// Cancela o buzz automático se o ecrã sair antes de disparar.
onUnmounted(() => clearTimeout(entradaTimer));
</script>

<template>
  <!-- O título tem o nome "Hunch" dado pelo botão; o nome visível fica escondido dos leitores de ecrã para não repetir. -->
  <h1 class="logo logo-lockup" :class="{ 'logo-lockup--so-simbolo': semNome }">
    <button type="button" class="logo-lockup__tap" aria-label="Hunch" @click="tocar">
      <!-- A chave muda a cada toque para recomeçar as animações CSS do zero. -->
      <svg
        :key="toques"
        class="logo-lockup__mark"
        :class="{ 'logo-lockup__mark--tocado': toques > 0 }"
        viewBox="0 0 64 64"
        aria-hidden="true"
        focusable="false"
      >
        <!-- Anel amarelo que expande a partir do botão central (só visível durante a animação). -->
        <circle class="logo-lockup__ring" cx="32" cy="31" r="14" fill="none" stroke="#E6CC41" stroke-width="3" />
        <!-- Barras do H: recuam para os lados ao tocar. -->
        <rect class="logo-lockup__bar logo-lockup__bar--esq" x="3" y="5" width="14" height="54" rx="3" fill="#E8E6E3" />
        <rect class="logo-lockup__bar logo-lockup__bar--dir" x="47" y="5" width="14" height="54" rx="3" fill="#E8E6E3" />
        <circle cx="32" cy="35" r="14" fill="#7E491B" />
        <!-- Botão laranja: na introdução faz um buzz de boas-vindas; ao tocar afunda e fica amarelo. -->
        <circle class="logo-lockup__buzz" cx="32" cy="31" r="14" fill="#E99449" />
      </svg>
    </button>
    <!-- O texto real fica invisível a reservar a largura; o texto em decode sobrepõe-se sem mexer no símbolo. -->
    <span v-if="!semNome" class="logo-lockup__name" aria-hidden="true">
      <span class="decode__reserva">Hunch</span>
      <span class="decode__vivo">{{ nomeVisivel }}</span>
    </span>
  </h1>
</template>
