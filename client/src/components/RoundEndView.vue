<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import RankingList from './RankingList.vue';

const s = computed(() => store.state);
const r = computed(() => s.value.lastResult);
const isLast = computed(() => s.value.round >= s.value.totalRounds);
</script>

<template>
  <section class="screen center">
    <p class="muted">Ronda {{ s.round }} de {{ s.totalRounds }}</p>
    <h2 v-if="r.reason === 'correct'" class="ok">{{ r.winnerId === s.you ? 'Acertaste!' : r.winnerName + ' acertou!' }} +1</h2>
    <h2 v-else>Pergunta fechada sem pontos</h2>

    <div class="card">
      <p class="question">{{ r.pergunta }}</p>
      <p class="answer">{{ r.resposta }}</p>
    </div>

    <RankingList :ranking="s.ranking" :you="s.you" />
    <p class="muted small">{{ isLast ? 'A calcular o pódio…' : 'A próxima ronda vai começar…' }}</p>
  </section>
</template>
