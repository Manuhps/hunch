<!--
  Contagem dos 3 s para responder, mostrada em todos os ecrãs enquanto alguém está a responder. Desaparece quando os 3 s acabam, porque a resposta passa a esperar pela avaliação.
-->
<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { store } from '../store.js';

// O servidor é a autoridade: envia os milissegundos que faltam em cada mudança de estado
// e em cada sinal de contagem. Entre atualizações o telemóvel conta localmente, para os
// 3 s se verem sem esperar pelo sinal seguinte.
const base = ref(null); // milissegundos que faltavam na última atualização do servidor
const baseAt = ref(0); // hora local dessa atualização
const now = ref(Date.now());
let interval = null;

/** Lê do estado do servidor o tempo que falta e guarda a hora local em que o recebeu. */
function sync() {
  const s = store.state;
  const fromTimer = store.timer?.answerRemainingMs;
  const value = fromTimer !== undefined ? fromTimer : s?.question?.answerRemainingMs;
  base.value = s?.phase === 'question' && s.question?.buzzedBy && typeof value === 'number' ? value : null;
  baseAt.value = Date.now();
  now.value = baseAt.value;
}

watch(() => [store.state, store.timer], sync, { immediate: true });

watch(
  () => base.value !== null,
  (running) => {
    if (running && !interval) interval = setInterval(() => (now.value = Date.now()), 100);
    if (!running && interval) {
      clearInterval(interval);
      interval = null;
    }
  },
  { immediate: true },
);
onUnmounted(() => interval && clearInterval(interval));

const remainingMs = computed(() =>
  base.value === null ? null : Math.max(0, base.value - (now.value - baseAt.value)),
);
const seconds = computed(() => (remainingMs.value === null ? null : Math.ceil(remainingMs.value / 1000)));
const totalSeconds = computed(() => Math.round((store.state?.question?.answerMs ?? 3000) / 1000));
const progress = computed(() => {
  const total = store.state?.question?.answerMs ?? 3000;
  return remainingMs.value === null ? 0 : Math.min(100, (remainingMs.value / total) * 100);
});

// Texto conforme quem vê: o apresentador, quem está a responder ou outro jogador.
const who = computed(() => {
  const s = store.state;
  if (s.isPresenter) return s.question.buzzedByName + ' está a responder';
  if (s.question.buzzedBy === s.you) return 'Tens ' + totalSeconds.value + ' segundos para responder';
  return s.question.buzzedByName + ' está a responder';
});
</script>

<template>
  <div v-if="seconds !== null" class="answer-timer" role="timer" aria-live="off">
    <div class="answer-timer__row">
      <span>{{ who }}</span>
      <strong class="answer-timer__seconds">{{ seconds }} s</strong>
    </div>
    <div class="answer-timer__bar" aria-hidden="true">
      <div class="answer-timer__fill" :style="{ width: progress + '%' }"></div>
    </div>
  </div>
</template>
