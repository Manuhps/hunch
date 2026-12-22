<!--
  Fim de uma ronda: mostra quem acertou (ou que a pergunta foi fechada sem pontos), a pergunta e a resposta, e a classificação. Dura alguns segundos e passa sozinho à ronda seguinte.
-->
<script setup>
import RulesLink from './RulesLink.vue';
import { computed } from 'vue';
import { store } from '../store.js';
import RankingList from './RankingList.vue';

const s = computed(() => store.state);
const r = computed(() => s.value.lastResult);
const isLast = computed(() => s.value.round >= s.value.totalRounds);
</script>

<template>
  <section class="screen center">
    <header class="round-header">
      <span>Ronda {{ s.round }} de {{ s.totalRounds }}</span>
      <span class="count"><i></i>fim da ronda</span>
          <RulesLink />
    </header>
    <h2 v-if="r.reason === 'correct'">{{ r.winnerId === s.you ? 'Acertaste!' : r.winnerName + ' acertou!' }} <span class="plus">+1</span></h2>
    <h2 v-else>Pergunta fechada sem pontos</h2>

    <div class="tabwrap">
      <span class="tab" :class="{ 'tab--first': r.reason === 'correct' }">{{ r.reason === 'correct' ? 'Resposta certa' : 'Sem pontos' }}</span>
      <div class="card tcard">
        <p class="question">{{ r.pergunta }}</p>
        <p class="answer"><span class="answer__tag">{{ r.resposta }}</span></p>
      </div>
    </div>

    <!-- Passa quem ganhou a ronda para animar o +1 na tabela de classificação. -->
    <RankingList :ranking="s.ranking" :you="s.you" :winner-id="r?.winnerId || ''" :kickable="s.isHost" />
    <p class="muted small">{{ isLast ? 'A calcular o pódio…' : 'A próxima ronda vai começar…' }}</p>
  </section>
</template>
