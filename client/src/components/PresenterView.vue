<!--
  Ecrã do apresentador: pergunta e resposta inteiras; o lembrete e «Iniciar resposta» vêm logo a seguir,
  antes do tempo e das pistas, para o botão caber num telemóvel pequeno.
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
// Pistas ainda fechadas: uma linha compacta chega, para o tempo caber depois das ações.
const lockedHintIndexes = computed(() => {
  const open = q.value?.hints?.length ?? 0;
  return Array.from({ length: Math.max(0, hintSlots.value - open) }, (_, i) => open + i);
});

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

    <!-- Ações logo a seguir à pergunta: quem apresenta lê o texto e encontra o botão sem passar pelas pistas. -->
    <div class="presenter-actions">
      <!-- Os 3 s para responder ficam junto da avaliação. -->
      <AnswerCountdown />

      <!-- Confirmação breve depois de marcar "Errada", enquanto os botões estão fechados (2 s). -->
      <div v-if="q.wrongBy" class="status wrong-note" role="status"><strong>{{ q.wrongByName }}</strong>: Errada. Os botões voltam a abrir.</div>
      <template v-else-if="waitingToOpen">
        <!-- Lembrete para quem apresenta pela primeira vez: ler primeiro, só depois abrir os botões. -->
        <p class="presenter-read muted small center">Lê a pergunta em voz alta antes de carregar.</p>
        <button class="btn btn--primary btn--huge" @click="actions.openBuzz()">Iniciar resposta</button>
      </template>
      <div v-else-if="q.buzzOpen" class="status">À espera que alguém carregue…</div>
      <template v-else>
        <!-- Durante os 3 s a contagem já diz quem está a responder; a faixa «Primeiro» só volta quando o tempo acaba. -->
        <div v-if="q.awaitingJudgement" class="ban-first"><span class="tag tag--first">Primeiro</span> <strong>{{ q.buzzedByName }}</strong> carregou primeiro</div>
        <p v-if="q.awaitingJudgement" class="judge-note"><strong>Tempo de resposta acabou, avalia a resposta</strong></p>
        <div class="row">
          <button class="btn btn--ok" @click="actions.judge(true)">Correta</button>
          <button class="btn btn--bad" @click="actions.judge(false)"><span>Errada</span></button>
        </div>
      </template>

      <!-- Trocar e fechar ficam junto das ações principais. -->
      <div class="row presenter-secondary">
        <button v-if="q.canSwap" type="button" class="btn btn--ghost" @click="actions.swapQuestion()">Trocar pergunta ({{ q.swapsLeft }} {{ q.swapsLeft === 1 ? 'restante' : 'restantes' }})</button>
        <button type="button" class="btn btn--ghost" @click="close">Fechar pergunta</button>
      </div>
    </div>

    <!-- Barra de tempo depois das ações: depois de iniciar, continua no ecrã a seguir aos botões. -->
    <TimeBar />

    <!-- Pistas: as desbloqueadas a amarelo, as bloqueadas numa linha compacta com a hora a que abrem. -->
    <!-- Só aparecem as pistas que a pergunta tem: as perguntas do grupo podem ter menos de 3. -->
    <h3 v-if="hintSlots > 0">Pistas</h3>
    <div v-if="hintSlots > 0" class="hints">
      <div v-for="(hint, i) in q.hints" :key="'open-' + i" class="hint hint--open">
        <span class="hint__label">Pista {{ i + 1 }}</span>
        <span class="hint__text">{{ hint }}</span>
      </div>
      <p v-if="lockedHintIndexes.length" class="hints-locked muted small">
        <template v-for="(slot, n) in lockedHintIndexes" :key="'lock-' + slot">
          <span v-if="n > 0"> · </span>P{{ slot + 1 }} aos {{ unlockAt(slot) }}
        </template>
      </p>
    </div>

    <h3>Tentativas seguidas</h3>
    <ul class="list list--compact">
      <li v-for="a in q.attempts" :key="a.id" class="list__item">
        <span class="who__name">{{ a.name }}</span>
        <span v-if="a.blocked" class="bad">bloqueado até ao fim da pergunta</span>
        <span v-else class="muted attempts__row">{{ a.consecutive }} de {{ s.maxConsecutiveAttempts }} <AttemptPips :used="a.consecutive" :max="s.maxConsecutiveAttempts" /></span>
      </li>
    </ul>
    <p class="muted small center attempts__note">reinicia quando outro responde</p>

    <h3>Classificação</h3>
    <!-- Passa quem carregou primeiro para destacar suavemente a sua linha na classificação. -->
    <RankingList :ranking="s.ranking" :you="s.you" :buzzed-by="q.buzzedBy || ''" :kickable="s.isHost" compact />
  </section>
</template>
