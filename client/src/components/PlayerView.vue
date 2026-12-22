<!--
  Ecrã de quem joga (não é o apresentador) durante a pergunta: botão para carregar, estado de quem carregou primeiro, tentativas seguidas e classificação. A resposta e as pistas nunca chegam a este ecrã.
-->
<script setup>
import RulesLink from './RulesLink.vue';
import { computed, watch } from 'vue';
import { actions, store } from '../store.js';
import TimerBadge from './TimerBadge.vue';
import AnswerCountdown from './AnswerCountdown.vue';
import RankingList from './RankingList.vue';
import PresenterAway from './PresenterAway.vue';
import AttemptPips from './AttemptPips.vue';

const s = computed(() => store.state);
const q = computed(() => s.value.question);
const me = computed(() => q.value.attempts.find((a) => a.id === s.value.you));
const myScore = computed(() => s.value.ranking.find((p) => p.id === s.value.you)?.score ?? 0);

// Estado do botão, por esta ordem de prioridade: fui o primeiro, estou bloqueado, outro carregou, botão aberto, à espera do apresentador.
const mode = computed(() => {
  // Aviso de resposta errada (2 s, com os botões fechados): quem errou vê "Errada", os outros veem quem errou.
  if (q.value.wrongBy) return q.value.wrongBy === s.value.you ? 'wrongMe' : 'wrongOther';
  if (q.value.buzzedBy === s.value.you) return 'first';
  if (q.value.youBlocked) return 'blocked';
  // Errou a última resposta: nesta ronda tem de esperar que outro jogador tente primeiro.
  if (q.value.youWaitingTurn) return 'waitTurn';
  if (q.value.buzzedBy) return 'other';
  if (q.value.buzzOpen) return 'open';
  return 'waiting';
});

// Vibração curta quando se é o primeiro, para se notar mesmo sem olhar para o ecrã.
watch(mode, (m) => {
  if (m === 'first' && navigator.vibrate) navigator.vibrate(200);
});

/** Carregar no botão. Usa pointerdown para reagir logo ao toque, sem esperar pelo clique. */
function press() {
  if (mode.value === 'open') actions.buzz();
}
</script>

<template>
  <section class="screen player" :class="'player--' + mode">
    <header class="round-header">
      <span>Ronda {{ s.round }} de {{ s.totalRounds }}</span>
      <span class="count"><i></i>{{ myScore }} pts</span>
          <RulesLink />
    </header>
    <span class="tag tag--accent tag--block">Apresenta: {{ s.presenterName }}</span>

    <PresenterAway />

    <p class="muted center small">Tema: {{ q.temaLabel || q.tema }}</p>
    <TimerBadge />
    <AnswerCountdown />
    <p v-if="q.hintsUnlocked > 0" class="center small">
      O apresentador já tem {{ ['', 'uma pista', 'duas pistas', 'três pistas'][q.hintsUnlocked] || q.hintsUnlocked + ' pistas' }} para ler.
    </p>

    <!-- Botão de resposta: o texto muda conforme o estado -->
    <button class="buzzer" :disabled="mode !== 'open'" @pointerdown.prevent="press" @contextmenu.prevent>
      <template v-if="mode === 'wrongMe'">Errada<br /><small>Os botões voltam a abrir</small></template>
      <template v-else-if="mode === 'wrongOther'">{{ q.wrongByName }} errou<br /><small>Botões abertos</small></template>
      <template v-else-if="mode === 'open'">Carregar</template>
      <template v-else-if="mode === 'first' && q.awaitingJudgement">Tempo de<br />resposta acabou</template>
      <template v-else-if="mode === 'first'">És o primeiro!<br /><small>Responde!</small></template>
      <template v-else-if="mode === 'other'">{{ q.buzzedByName }}<br /><small>carregou primeiro</small></template>
      <template v-else-if="mode === 'blocked'">Bloqueado<br /><small>até ao fim da pergunta</small></template>
      <template v-else-if="mode === 'waitTurn'">Espera a tua vez<br /><small>Outro jogador tem de tentar primeiro</small></template>
      <template v-else>Aguarda<br /><small>o apresentador</small></template>
    </button>

    <p v-if="mode === 'first' && q.awaitingJudgement" class="center small muted await-note">à espera da avaliação do apresentador</p>
    <p v-else-if="mode === 'other'" class="center small muted await-note">a aguardar avaliação do apresentador</p>

    <p v-if="mode === 'open'" class="center muted">Carrega quando souberes.</p>
    <!-- Tentativas seguidas: no máximo 3; a contagem reinicia quando outro jogador responde -->
    <div v-if="mode !== 'blocked'" class="center small attempts">
      <p class="attempts__line">
        <span>Seguidas: {{ me?.consecutive ?? 0 }} de {{ s.maxConsecutiveAttempts }}</span>
        <AttemptPips :used="me?.consecutive ?? 0" :max="s.maxConsecutiveAttempts" />
      </p>
      <p class="attempts__note muted">reinicia quando outro responde</p>
    </div>
    <p v-if="mode === 'open'" class="status status--open">Botões abertos</p>

    <!-- Passa quem carregou primeiro para destacar suavemente a sua linha na classificação. -->
    <RankingList :ranking="s.ranking" :you="s.you" :buzzed-by="q.buzzedBy || ''" :kickable="s.isHost" compact />
  </section>
</template>
