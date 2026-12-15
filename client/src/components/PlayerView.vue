<script setup>
import { computed, watch } from 'vue';
import { actions, store } from '../store.js';
import TimerBadge from './TimerBadge.vue';
import AnswerCountdown from './AnswerCountdown.vue';
import RankingList from './RankingList.vue';
import PresenterAway from './PresenterAway.vue';

const s = computed(() => store.state);
const q = computed(() => s.value.question);
const me = computed(() => q.value.attempts.find((a) => a.id === s.value.you));

const mode = computed(() => {
  if (q.value.buzzedBy === s.value.you) return 'first';
  if (q.value.youBlocked) return 'blocked';
  if (q.value.buzzedBy) return 'other';
  if (q.value.buzzOpen) return 'open';
  return 'waiting';
});

watch(mode, (m) => {
  if (m === 'first' && navigator.vibrate) navigator.vibrate(200);
});

function press() {
  if (mode.value === 'open') actions.buzz();
}
</script>

<template>
  <section class="screen player" :class="'player--' + mode">
    <header class="round-header">
      <span>Ronda {{ s.round }}/{{ s.totalRounds }}</span>
      <span class="muted small">Apresenta: {{ s.presenterName }}</span>
    </header>

    <PresenterAway />

    <p class="muted center small">Tema: {{ q.tema }}</p>
    <TimerBadge />
    <AnswerCountdown />
    <p v-if="q.lastJudgement?.timedOut && !q.buzzedBy" class="timeout-notice">
      <strong>Tempo esgotado</strong>
      <template v-if="q.lastJudgement.playerId === s.you"> para ti</template>
      <template v-else> para {{ q.lastJudgement.playerName }}</template>: conta como resposta errada.
    </p>
    <p v-if="q.hintsUnlocked > 0" class="center small">
      O apresentador já tem {{ q.hintsUnlocked === 1 ? 'uma pista' : 'duas pistas' }} para ler.
    </p>

    <button class="buzzer" :disabled="mode !== 'open'" @pointerdown.prevent="press" @contextmenu.prevent>
      <template v-if="mode === 'open'">CARREGA!</template>
      <template v-else-if="mode === 'first'">És o primeiro!<br /><small>Responde!</small></template>
      <template v-else-if="mode === 'other'">{{ q.buzzedByName }}<br /><small>carregou primeiro</small></template>
      <template v-else-if="mode === 'blocked'">Bloqueado<br /><small>{{ s.maxConsecutiveAttempts }} tentativas seguidas erradas</small></template>
      <template v-else>Aguarda<br /><small>o apresentador</small></template>
    </button>

    <p v-if="me && me.total > 0 && mode !== 'blocked'" class="center small muted">
      Tentativas nesta pergunta: {{ me.total }}
      <template v-if="me.consecutive > 0"> · seguidas erradas: {{ me.consecutive }}/{{ s.maxConsecutiveAttempts }}</template>
    </p>

    <RankingList :ranking="s.ranking" :you="s.you" compact />
  </section>
</template>
