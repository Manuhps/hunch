<!--
  Componente principal: escolhe o ecrã a mostrar conforme a fase da sala e o papel do jogador,
  e mostra os avisos de ligação e de erro por cima de qualquer ecrã.
-->
<script setup>
import { computed, ref } from 'vue';
import { store } from './store.js';
import HomeView from './components/HomeView.vue';
import LobbyView from './components/LobbyView.vue';
import DrawView from './components/DrawView.vue';
import PresenterView from './components/PresenterView.vue';
import PlayerView from './components/PlayerView.vue';
import RoundEndView from './components/RoundEndView.vue';
import PodiumView from './components/PodiumView.vue';
import { route } from './router.js';
import RulesView from './components/RulesView.vue';
import PrivacyView from './components/PrivacyView.vue';
import TermsView from './components/TermsView.vue';
import DecksView from './components/DecksView.vue';
import LoadingView from './components/LoadingView.vue';
import RulesDialog from './components/RulesDialog.vue';

// Ecrã de entrada: só aparece no arranque, até o jogador carregar em "Entrar".
const introDone = ref(false);

// Ecrã atual. Na pergunta, o apresentador e os jogadores veem ecrãs diferentes.
const view = computed(() => {
  const s = store.state;
  if (!s) return HomeView;
  switch (s.phase) {
    case 'lobby': return LobbyView;
    case 'draw': return DrawView;
    case 'question': return s.isPresenter ? PresenterView : PlayerView;
    case 'roundEnd': return RoundEndView;
    case 'finished': return PodiumView;
    default: return HomeView;
  }
});
</script>

<template>
  <main class="app">
    <!-- Páginas de informação: têm URL próprio e não dependem da ligação ao jogo. -->
    <RulesView v-if="route === '/regras'" />
    <PrivacyView v-else-if="route === '/privacidade'" />
    <TermsView v-else-if="route === '/termos'" />
    <DecksView v-else-if="route === '/baralhos'" />
    <template v-else>
    <!-- Avisos globais -->
    <!-- Enquanto se volta à sala guardada, mostra só um aviso calmo, sem o ecrã de entrada. -->
    <p v-if="!introDone && store.rejoining" class="banner banner--warn">A voltar à sala…</p>
    <!-- Quem voltou à sala salta o ecrã de entrada e vê logo a sala. -->
    <LoadingView v-else-if="!introDone && !(store.state && store.rejoinChecked)" @continue="introDone = true" />
    <template v-else>
    <div v-if="!store.connected" class="banner banner--warn">A ligar ao servidor…</div>
    <div v-if="store.error" class="banner banner--error" @click="store.error = ''">{{ store.error }}</div>
    <component :is="view" />
    </template>
    </template>
    <!-- Pop-up das regras: fica montado para gerir o foco; só aparece quando alguém o abre. -->
    <RulesDialog />
  </main>
</template>
