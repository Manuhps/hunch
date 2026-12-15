<script setup>
import { computed } from 'vue';
import { actions, store } from '../store.js';
import { DIFFICULTY_LABEL } from '../format.js';
import TimerBadge from './TimerBadge.vue';
import AnswerCountdown from './AnswerCountdown.vue';
import RankingList from './RankingList.vue';

const s = computed(() => store.state);
const q = computed(() => s.value.question);
const waitingToOpen = computed(() => !q.value.buzzOpen && !q.value.buzzedBy);

function close() {
  if (confirm('Fechar a pergunta sem dar pontos?')) actions.closeQuestion();
}
</script>

<template>
  <section class="screen presenter">
    <header class="round-header">
      <span>Ronda {{ s.round }}/{{ s.totalRounds }}</span>
      <span class="tag tag--accent">És o apresentador</span>
    </header>

    <div class="card">
      <p class="muted small">{{ q.tema }} · {{ DIFFICULTY_LABEL[q.dificuldade] || q.dificuldade }}</p>
      <p class="question">{{ q.pergunta }}</p>
      <p class="answer"><span class="muted small">Resposta:</span> {{ q.resposta }}</p>
    </div>

    <TimerBadge />

    <AnswerCountdown />
    <p v-if="q.lastJudgement?.timedOut && !q.buzzedBy" class="timeout-notice">
      <strong>Tempo esgotado</strong> para {{ q.lastJudgement.playerName }}: conta como resposta errada.
    </p>

    <div v-for="(hint, i) in q.hints" :key="i" class="card card--hint">
      <strong>Pista {{ i + 1 }}</strong> (lê em voz alta): {{ hint }}
    </div>

    <button v-if="waitingToOpen" class="btn btn--primary btn--huge" @click="actions.openBuzz()">Iniciar resposta</button>
    <div v-else-if="q.buzzOpen" class="status">À espera que alguém carregue…</div>
    <div v-else class="card card--buzzed">
      <p class="big"><strong>{{ q.buzzedByName }}</strong> carregou primeiro!</p>
      <div class="row">
        <button class="btn btn--ok" @click="actions.judge(true)">Correta</button>
        <button class="btn btn--bad" @click="actions.judge(false)">Errada</button>
      </div>
    </div>

    <h3>Tentativas seguidas</h3>
    <ul class="list list--compact">
      <li v-for="a in q.attempts" :key="a.id" class="list__item">
        <span>{{ a.name }}</span>
        <span v-if="a.blocked" class="bad">bloqueado até ao fim da pergunta</span>
        <span v-else class="muted">seguidas: {{ a.consecutive }} de {{ s.maxConsecutiveAttempts }}</span>
      </li>
    </ul>

    <button class="btn btn--ghost" @click="close">Fechar pergunta</button>

    <h3>Classificação</h3>
    <RankingList :ranking="s.ranking" :you="s.you" compact />
  </section>
</template>
