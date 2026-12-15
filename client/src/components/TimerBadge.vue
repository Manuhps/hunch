<!--
  Etiqueta de tempo no ecrã do jogador: diz quanto falta para a próxima pista, ou o tempo decorrido quando as três pistas já foram dadas.
-->
<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { formatSeconds } from '../format.js';

const label = computed(() => {
  const t = store.timer;
  if (!t) return store.state?.question?.started ? '' : 'O tempo começa quando o apresentador abrir as respostas';
  if (t.nextHintInMs !== null) return 'Pista ' + t.nextHint + ' em ' + formatSeconds(t.nextHintInMs);
  return 'Tempo: ' + formatSeconds(t.elapsedMs) + ' · pistas todas dadas';
});
</script>

<template>
  <div v-if="label" class="timer" :class="{ 'timer--soon': store.timer && store.timer.nextHintInMs !== null && store.timer.nextHintInMs <= 10000 }">
    {{ label }}
  </div>
</template>
