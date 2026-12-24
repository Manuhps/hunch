<!--
  Folha de pontos no fim da partida: uma linha por jogador, uma coluna por ronda (R1 até ao total da partida) e o total. As linhas dos vencedores ficam a amarelo e a etiqueta diz quem venceu.
-->
<script setup>
import RulesLink from './RulesLink.vue';
import { computed } from 'vue';
import { actions, store } from '../store.js';
import { podiumLevel } from '../podium.js';
import AnimatedScore from './AnimatedScore.vue';

// Folha de pontos: uma linha por jogador, uma coluna por ronda e o total.
const s = computed(() => store.state);
const rounds = computed(() => Array.from({ length: s.value.totalRounds }, (_, i) => i + 1));
// Ronda para jogador que a ganhou, a partir do histórico enviado pelo servidor (as rondas fechadas não têm vencedor).
const wonBy = computed(() => new Map(s.value.roundHistory.filter((h) => h.winnerId).map((h) => [h.round, h.winnerId])));

// Mesma pontuação, mesma posição ("1, 2, 2, 4").
const rows = computed(() =>
  s.value.ranking.map((p, i, all) => ({ ...p, pos: all.findIndex((o) => o.score === p.score) + 1 })),
);
const topScore = computed(() => s.value.ranking[0]?.score ?? 0);
// Vencedores: todos os que têm a pontuação mais alta, se alguém tiver pontos.
const winners = computed(() => (topScore.value > 0 ? s.value.ranking.filter((p) => p.score === topScore.value) : []));
// Destaque de cada linha: 'win' (1.º, amarelo cheio), 'podium' (2.º e 3.º, com 5 ou mais jogadores) ou null.
const level = (p) => podiumLevel(p.pos, rows.value.length, p.score);
// Classe CSS da linha conforme o destaque.
const rowClass = (p) => ({ sheet__win: level(p) === 'win', 'sheet__podium': level(p) === 'podium' });
const winnerLabel = computed(() => winners.value.map((p) => p.name).join(' e '));
</script>

<template>
  <section class="screen">
    <header class="round-header">
      <span>Fim da partida</span>
      <span>{{ s.totalRounds }} de {{ s.totalRounds }}</span>
          <RulesLink />
    </header>
    <h2>Folha de pontos</h2>
    <!-- Indica o tema jogado na partida quando foi escolhido um tema específico. -->
    <p v-if="s.theme && s.theme !== 'geral'" class="muted small">Tema da partida: {{ s.themeLabel }}</p>

    <div class="tabwrap">
      <span v-if="winners.length" class="tab">Vencedor: {{ winnerLabel }}</span>
      <!-- Contentor com scroll horizontal próprio: com 12 ou 18 rondas a tabela desliza sem alargar a página. -->
      <div class="sheet-scroll">
      <table class="sheet">
        <thead>
          <tr>
            <th class="sheet__name">Jogador</th>
            <th v-for="r in rounds" :key="r">R{{ r }}</th>
            <th class="sheet__total">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.id" :class="rowClass(p)">
            <td class="sheet__name">{{ p.pos }} <u v-if="p.id === s.you">{{ p.name }} (tu)</u><template v-else>{{ p.name }}</template><span v-if="level(p) === 'podium'" class="ptag">{{ p.pos }}.º</span></td>
            <td v-for="r in rounds" :key="r" class="sheet__cell">
              <span v-if="wonBy.get(r) === p.id" class="mk" aria-label="ronda ganha">1</span>
              <span v-else class="dot" aria-label="sem ponto">·</span>
            </td>
            <td class="sheet__total"><AnimatedScore :value="p.score" /></td>
          </tr>
        </tbody>
      </table>
      </div>
    </div>
    <p class="small muted legend"><span class="mk">1</span> ronda ganha <span class="dot">·</span> sem ponto</p>

    <button v-if="s.isHost" class="btn btn--primary" @click="actions.newMatch()">Nova partida</button>
    <p v-else class="muted small center">À espera que o anfitrião comece uma nova partida.</p>
    <button class="btn btn--ghost" @click="actions.leaveRoom()">Sair da sala</button>
  </section>
</template>
