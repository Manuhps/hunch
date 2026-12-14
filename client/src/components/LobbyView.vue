<script setup>
import { computed, ref } from 'vue';
import { actions, shareLink, store } from '../store.js';

const s = computed(() => store.state);
const me = computed(() => s.value.players.find((p) => p.id === s.value.you));
const link = computed(() => shareLink(s.value.code));
const copied = ref(false);

/** Works on plain HTTP too, where navigator.clipboard is not available. */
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

async function share() {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Quiz Buzzer', text: 'Entra na minha sala do Quiz Buzzer!', url: link.value });
      return;
    } catch {
      // cancelled: fall through to copying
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
    <header class="room-header">
      <span class="muted">Sala</span>
      <span class="code code--big">{{ s.code }}</span>
    </header>

    <div class="card share">
      <p class="muted small">Partilha este link com quem vai jogar:</p>
      <p class="link">{{ link }}</p>
      <button class="btn btn--small" @click="share">{{ copied ? 'Link copiado!' : 'Partilhar link' }}</button>
    </div>

    <h2>Jogadores ({{ s.players.length }})</h2>
    <ul class="list">
      <li v-for="p in s.players" :key="p.id" class="list__item">
        <span>
          {{ p.name }}
          <small v-if="p.id === s.hostId" class="tag">anfitrião</small>
          <small v-if="p.id === s.you" class="tag tag--me">tu</small>
        </span>
        <span :class="p.ready ? 'ok' : 'muted'">{{ p.ready ? 'Pronto' : 'À espera' }}</span>
      </li>
    </ul>

    <button class="btn" :class="me?.ready ? '' : 'btn--primary'" @click="actions.setReady(!me?.ready)">
      {{ me?.ready ? 'Já não estou pronto' : 'Pronto' }}
    </button>

    <template v-if="s.isHost">
      <button class="btn btn--accent" :disabled="!s.canStart" @click="actions.startMatch()">Começar partida</button>
      <p v-if="!s.canStart" class="muted small center">
        São precisos pelo menos {{ s.minPlayers }} jogadores prontos ({{ s.readyCount }}/{{ s.minPlayers }}).
      </p>
    </template>
    <p v-else class="muted small center">À espera que o anfitrião comece a partida.</p>

    <button class="btn btn--ghost" @click="actions.leaveRoom()">Sair da sala</button>
  </section>
</template>
