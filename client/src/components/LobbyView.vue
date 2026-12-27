<!--
  Sala de espera: código da sala em 4 quadrados, lista de jogadores com o estado "Pronto" e botão para começar. Só o anfitrião vê "Começar partida".
-->
<script setup>
import RulesLink from './RulesLink.vue';
import QrCodeSvg from './QrCodeSvg.vue';
import KickButton from './KickButton.vue';
import { computed, ref } from 'vue';
import { actions, shareLink, store } from '../store.js';

const s = computed(() => store.state);
const me = computed(() => s.value.players.find((p) => p.id === s.value.you));
const link = computed(() => shareLink(s.value.code));
const copied = ref(false);
const showQr = ref(false);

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
/** Copia o link direto da sala para a área de transferência (com fallback seguro se clipboard falhar). */
async function copyLink() {
  let ok = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(link.value);
      ok = true;
    } catch {
      ok = copyText(link.value);
    }
  } else {
    ok = copyText(link.value);
  }
  if (ok) {
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  } else {
    store.error = 'Não foi possível copiar. Mostra o QR code para os amigos entrarem.';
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
        <div class="share-actions">
          <button type="button" class="btn btn--small" @click="copyLink">{{ copied ? 'Link copiado' : 'Copiar link' }}</button>
          <button type="button" class="btn btn--small" :aria-expanded="showQr" @click="showQr = !showQr">
            {{ showQr ? 'Fechar QR' : 'QR code' }}
          </button>
        </div>
        <!-- Painel de QR code local: pronto para a câmara do telemóvel, sem pedidos externos. -->
        <div v-if="showQr" class="qr-panel">
          <QrCodeSvg :value="link" :label="'Código QR da sala ' + s.code" />
          <p class="muted small">Aponta a câmara para entrar logo na sala.</p>
        </div>
      </div>
    </div>

    <!-- Número de rondas: sugerido pelo tamanho da sala, mas o anfitrião pode escolher 6, 12 ou 18. -->
    <h3>Rondas</h3>
    <div v-if="s.isHost" class="themes rounds-row" role="radiogroup" aria-label="Número de rondas">
      <button
        v-for="r in s.allowedRounds || [6, 12, 18]"
        :key="r"
        type="button"
        role="radio"
        class="theme-chip"
        :class="{ 'theme-chip--active': s.totalRounds === r }"
        :aria-checked="s.totalRounds === r"
        @click="actions.setRounds(r)"
      >
        <span>{{ r }} rondas</span>
      </button>
    </div>
    <div v-else class="theme-readonly">
      <span class="theme-readonly__label">{{ s.totalRounds }} rondas</span>
      <span class="muted small">Definido pelo anfitrião</span>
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
        <!-- Marcação discreta: tema já jogado nesta sala (continua clicável para repetir). -->
        <small v-if="(s.playedThemes || []).includes(t.id)" class="theme-chip__played">jogado</small>
      </button>
    </div>
    <div v-else class="theme-readonly">
      <span class="theme-readonly__label">{{ s.themeLabel }}</span>
      <small v-if="(s.playedThemes || []).includes(s.theme)" class="theme-chip__played">jogado</small>
      <span class="muted small">Escolhido pelo anfitrião</span>
    </div>

    <!-- Dificuldade: o anfitrião escolhe no lobby; opções sem perguntas suficientes ficam desativadas. -->
    <h3>Dificuldade</h3>
    <div v-if="s.isHost" class="themes" role="radiogroup" aria-label="Dificuldade das perguntas">
      <button
        v-for="d in s.availableDifficulties || []"
        :key="d.id"
        type="button"
        role="radio"
        class="theme-chip"
        :class="{ 'theme-chip--active': s.difficulty === d.id, 'theme-chip--disabled': !d.available }"
        :aria-checked="s.difficulty === d.id"
        :disabled="!d.available"
        @click="actions.setDifficulty(d.id)"
      >
        <span>{{ d.label }}</span>
        <small class="theme-chip__count">{{ d.count }}</small>
        <!-- Aviso discreto quando a opção não chega para o tema e as rondas escolhidos. -->
        <small v-if="!d.available" class="theme-chip__played">indisponível</small>
      </button>
    </div>
    <div v-else class="theme-readonly">
      <span class="theme-readonly__label">{{ s.difficultyLabel || 'Todas' }}</span>
      <span class="muted small">Escolhida pelo anfitrião</span>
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
        <!-- Só o anfitrião vê o botão de expulsar, e nunca na própria linha. -->
        <KickButton v-if="s.isHost && p.id !== s.you" :target-id="p.id" :name="p.name" />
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
