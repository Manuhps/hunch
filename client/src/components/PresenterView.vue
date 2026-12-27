<!--
  Ecrã do apresentador: pergunta, resposta, barra de tempo com as pistas aos 10, 15 e 20 s, e os botões para abrir as respostas, avaliar (Correta ou Errada) e fechar a pergunta.
-->
<script setup>
import RulesLink from './RulesLink.vue';
import { computed } from 'vue';
import { actions, store } from '../store.js';
import { DIFFICULTY_LABEL, formatSeconds } from '../format.js';
import TimeBar from './TimeBar.vue';
import AnswerCountdown from './AnswerCountdown.vue';
import AttemptPips from './AttemptPips.vue';
import RankingList from './RankingList.vue';

const s = computed(() => store.state);
const q = computed(() => s.value.question);
// Verdadeiro antes de o apresentador carregar em "Iniciar resposta".
const waitingToOpen = computed(() => !q.value.buzzOpen && !q.value.buzzedBy);
// Hora a que a pista i abre, no formato mm:ss, para as pistas ainda bloqueadas.
// Número de pistas da pergunta (3 no banco oficial; 0 a 3 nas perguntas do grupo).
const hintSlots = computed(() => q.value?.hintCount ?? 3);
const unlockAt = (i) => formatSeconds(s.value.hintAtMs[i]).replace(/^(\d):/, '0$1:');

/** Fechar a pergunta sem pontos, com confirmação porque não se pode desfazer. */
function close() {
  if (confirm('Fechar a pergunta sem dar pontos?')) actions.closeQuestion();
}
</script>

<template>
  <section class="screen presenter">
    <header class="round-header">
      <span>Ronda {{ s.round }} de {{ s.totalRounds }}</span>
      <span class="count"><i></i>{{ s.players.length }} na sala</span>
          <RulesLink />
    </header>

    <div class="tabwrap">
      <span class="tab">Apresentador</span>
      <div class="card">
        <!-- Perguntas do grupo não têm dificuldade: mostra só o tema. -->
        <p class="muted small">
          {{ q.temaLabel || q.tema }}<template v-if="DIFFICULTY_LABEL[q.dificuldade]"> · {{ DIFFICULTY_LABEL[q.dificuldade] }}</template>
        </p>
        <p class="muted small label">Pergunta</p>
        <p class="question">{{ q.pergunta }}</p>
        <p class="muted small label">Resposta</p>
        <p class="answer"><span class="answer__tag">{{ q.resposta }}</span></p>
      </div>
    </div>

    <!-- Barra de tempo segmentada -->
    <TimeBar />

    <!-- Pistas: as desbloqueadas a amarelo, as bloqueadas com contorno tracejado -->
    <!-- Só aparecem as pistas que a pergunta tem: as perguntas do grupo podem ter menos de 3. -->
    <h3 v-if="hintSlots > 0">Pistas</h3>
    <div v-if="hintSlots > 0" class="hints">
      <div v-for="i in hintSlots" :key="i" class="hint" :class="i <= q.hints.length ? 'hint--open' : 'hint--locked'">
        <span class="hint__label">Pista {{ i }}</span>
        <span v-if="i <= q.hints.length" class="hint__text">{{ q.hints[i - 1] }}</span>
        <span v-else class="hint__text">Desbloqueia aos {{ unlockAt(i - 1) }}</span>
      </div>
    </div>

    <AnswerCountdown />

    <!-- Confirmação breve depois de marcar "Errada", enquanto os botões estão fechados (2 s). -->
    <div v-if="q.wrongBy" class="status wrong-note" role="status"><strong>{{ q.wrongByName }}</strong>: Errada. Os botões voltam a abrir.</div>
    <button v-else-if="waitingToOpen" class="btn btn--primary btn--huge" @click="actions.openBuzz()">Iniciar resposta</button>
    <div v-else-if="q.buzzOpen" class="status">À espera que alguém carregue…</div>
    <template v-else>
      <div class="ban-first"><span class="tag tag--first">Primeiro</span> <strong>{{ q.buzzedByName }}</strong> carregou primeiro</div>
      <p v-if="q.awaitingJudgement" class="judge-note"><strong>Tempo de resposta acabou, avalia a resposta</strong></p>
      <div class="row">
        <button class="btn btn--ok" @click="actions.judge(true)">Correta</button>
        <button class="btn btn--bad" @click="actions.judge(false)"><span>Errada</span></button>
      </div>
    </template>

    <h3>Tentativas seguidas</h3>
    <ul class="list list--compact">
      <li v-for="a in q.attempts" :key="a.id" class="list__item">
        <span class="who__name">{{ a.name }}</span>
        <span v-if="a.blocked" class="bad">bloqueado até ao fim da pergunta</span>
        <span v-else class="muted attempts__row">{{ a.consecutive }} de {{ s.maxConsecutiveAttempts }} <AttemptPips :used="a.consecutive" :max="s.maxConsecutiveAttempts" /></span>
      </li>
    </ul>
    <p class="muted small center attempts__note">reinicia quando outro responde</p>

    <!-- Botão discreto para trocar a pergunta (1 por ronda, orçamento 1/2/3 por partida, enquanto ninguém carregou). -->
    <div class="row presenter-secondary">
      <button v-if="q.canSwap" type="button" class="btn btn--ghost" @click="actions.swapQuestion()">Trocar pergunta ({{ q.swapsLeft }} {{ q.swapsLeft === 1 ? 'restante' : 'restantes' }})</button>
      <button type="button" class="btn btn--ghost" @click="close">Fechar pergunta</button>
    </div>

    <h3>Classificação</h3>
    <!-- Passa quem carregou primeiro para destacar suavemente a sua linha na classificação. -->
    <RankingList :ranking="s.ranking" :you="s.you" :buzzed-by="q.buzzedBy || ''" :kickable="s.isHost" compact />
  </section>
</template>
