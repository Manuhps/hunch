<script setup>
import { computed } from 'vue';
import { actions, store } from '../store.js';
import RankingList from './RankingList.vue';

const s = computed(() => store.state);
const podium = computed(() => s.value.ranking.slice(0, 3));
</script>

<template>
  <section class="screen center">
    <h2>Fim da partida!</h2>
    <div class="podium">
      <div v-for="(p, i) in podium" :key="p.id" class="podium__step" :class="'podium__step--' + (i + 1)">
        <span class="podium__place">{{ i + 1 }}.º</span>
        <span class="podium__name">{{ p.name }}</span>
        <span class="podium__score">{{ p.score }} pt</span>
      </div>
    </div>

    <h3>Classificação final</h3>
    <RankingList :ranking="s.ranking" :you="s.you" />

    <button v-if="s.isHost" class="btn btn--accent" @click="actions.newMatch()">Nova partida</button>
    <p v-else class="muted small">À espera que o anfitrião comece uma nova partida.</p>
    <button class="btn btn--ghost" @click="actions.leaveRoom()">Sair da sala</button>
  </section>
</template>
