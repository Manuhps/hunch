<!--
  Sala de espera: código da sala em 4 quadrados, lista de jogadores com o estado "Pronto" e botão para começar. Só o anfitrião vê "Começar partida".
-->
<script setup>
import RulesLink from './RulesLink.vue';
import { computed, ref } from 'vue';
import { actions, shareLink, store } from '../store.js';

const s = computed(() => store.state);
const me = computed(() => s.value.players.find((p) => p.id === s.value.you));
const link = computed(() => shareLink(s.value.code));
const copied = ref(false);

/** Copia texto mesmo em HTTP simples, onde navigator.clipboard não está disponível. */
function copyText(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

/**
 * Partilha o link da sala: usa a partilha nativa do telemóvel quando existe e, se não existir ou for
 * cancelada, copia o link para a área de transferência.
 */
async function share() {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Hunch', text: 'Entra na minha sala do Hunch!', url: link.value });
      return;
    } catch {
      // cancelado: passa a copiar
    }
  }
  if (copyText(link.value)) {
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  } else {
    store.error = 'Não foi possível copiar. Mantém o dedo sobre o link para o copiar.';
  }
}
</script>

<template>
  <section class="screen">
    <!-- Cabeçalho e código da sala -->
    <header class="round-header">
      <span>Sala</span>
      <span class="count"><i></i>{{ s.players.length }} na sala</span>
          <RulesLink />
    </header>

    <div class="tabwrap">
      <span class="tab">Código da sala</span>
      <div class="card share">
        <div class="code-tiles" role="img" :aria-label="'Código da sala: ' + s.code.split('').join(' ')">
          <span v-for="(ch, i) in s.code.split('')" :key="i" class="code-tile">{{ ch }}</span>
        </div>
        <button class="btn btn--small" @click="share">{{ copied ? 'Link copiado!' : 'Copiar link' }}</button>
      </div>
    </div>

    <!-- Escolha de tema: o anfitrião escolhe no lobby; os outros jogadores veem o tema escolhido em tempo real. -->
    <h3>Tema</h3>
    <div v-if="s.isHost" class="themes" role="radiogroup" aria-label="Tema da partida">
      <button
        v-for="t in s.themes"
        :key="t.id"
        type="button"
        role="radio"
        class="theme-chip"
        :class="{ 'theme-chip--active': s.theme === t.id }"
        :aria-checked="s.theme === t.id"
        @click="actions.setTheme(t.id)"
      >
        <span>{{ t.label }}</span>
        <small class="theme-chip__count">{{ t.count }}</small>
      </button>
    </div>
    <div v-else class="theme-readonly">
      <span class="theme-readonly__label">{{ s.themeLabel }}</span>
      <span class="muted small">Escolhido pelo anfitrião</span>
    </div>

    <!-- Lista de jogadores -->
    <h3>Jogadores</h3>
    <ul class="list">
      <li v-for="p in s.players" :key="p.id" class="list__item">
        <span class="avatar" aria-hidden="true">{{ p.name.slice(0, 1).toUpperCase() }}</span>
        <span class="who">
          <span class="who__name">{{ p.name }}<small v-if="p.id === s.you" class="tag tag--me">tu</small></span>
          <small v-if="p.id === s.hostId" class="muted">Anfitrião</small>
        </span>
        <span class="tag" :class="p.ready ? '' : 'tag--wait'">{{ p.ready ? 'Pronto' : 'À espera' }}</span>
      </li>
    </ul>

    <button class="btn" @click="actions.setReady(!me?.ready)">
      {{ me?.ready ? 'Já não estou pronto' : 'Pronto' }}
    </button>

    <template v-if="s.isHost">
      <button class="btn btn--primary" :disabled="!s.canStart" @click="actions.startMatch()">Começar partida</button>
      <p v-if="!s.canStart" class="muted small center">
        São precisos pelo menos {{ s.minPlayers }} jogadores prontos ({{ s.readyCount }}/{{ s.minPlayers }}).
      </p>
      <p v-else class="muted small center">{{ s.totalRounds }} rondas · 1 pergunta por ronda</p>
    </template>
    <p v-else class="muted small center">À espera que o anfitrião comece a partida.</p>

    <button class="btn btn--ghost" @click="actions.leaveRoom()">Sair da sala</button>
  </section>
</template>
