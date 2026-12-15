<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { store } from '../store.js';

const s = computed(() => store.state);
const shown = ref('');
const revealed = ref(false);
let interval = null;
let timeout = null;

// Cycle through names, then reveal the presenter the server already drew.
function animate() {
  clearInterval(interval);
  clearTimeout(timeout);
  revealed.value = false;
  const names = s.value.players.map((p) => p.name);
  let i = 0;
  interval = setInterval(() => {
    shown.value = names[i++ % names.length];
  }, 90);
  timeout = setTimeout(() => {
    clearInterval(interval);
    shown.value = s.value.presenterName;
    revealed.value = true;
  }, Math.max(300, s.value.drawMs - 1200));
}

watch(() => s.value.drawCount, animate, { immediate: true });
onBeforeUnmount(() => {
  clearInterval(interval);
  clearTimeout(timeout);
});
</script>

<template>
  <section class="screen center draw">
    <header class="round-header">
      <span>Ronda {{ s.round }} de {{ s.totalRounds }}</span>
      <span class="count"><i></i>{{ s.players.length }} na sala</span>
    </header>
    <h2>Quem vai apresentar?</h2>
    <div class="draw__name" :class="{ 'draw__name--revealed': revealed }">{{ shown }}</div>
    <p v-if="revealed && s.isPresenter" class="status status--you">És tu! Prepara-te para ler a pergunta.</p>
    <p v-else-if="revealed" class="status">{{ s.presenterName }} vai ler a pergunta.</p>
  </section>
</template>
