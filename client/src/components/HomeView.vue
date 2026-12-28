<!--
  Ecrã inicial: escrever o nome e criar uma sala ou entrar numa pelo código. Se a página foi aberta por um link de convite (?sala=CODIGO), mostra só o botão para entrar nessa sala.
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import { onMounted, ref } from 'vue';
import { actions, store } from '../store.js';
import { onRulesLinkClick } from '../rulesDialog.js';
import { onLinkClick } from '../router.js';

// Código da sala vindo do link de convite (?sala=XXXX), preservado mesmo após a introdução.
const linkCode = store.pendingRoomCode || (new URLSearchParams(location.search).get('sala') || '').trim().toUpperCase();

const name = ref(store.savedName);
const code = ref(linkCode);
const nameInput = ref(null);

// Quando chega por link de convite, foca logo o campo do nome para entrar num toque.
onMounted(() => {
  if (linkCode && nameInput.value) nameInput.value.focus();
});
const busy = ref(false);

/** Valida o nome e executa a ação, bloqueando os botões enquanto o servidor responde. */
async function run(action) {
  if (!name.value.trim()) {
    store.error = 'Escreve o teu nome.';
    return;
  }
  busy.value = true;
  await action();
  busy.value = false;
}

const create = () => run(() => actions.createRoom(name.value.trim()));
const join = () => run(() => actions.joinRoom(code.value.trim(), name.value.trim()));
</script>

<template>
  <section class="screen home">
    <!-- No início fica só o símbolo, sem a palavra "Hunch". -->
    <LogoHunch sem-nome />
    <p class="muted">Perguntas, um apresentador e um botão. Quem carregar primeiro responde.</p>

    <label class="field">
      <span>O teu nome</span>
      <input ref="nameInput" v-model="name" maxlength="20" autocomplete="nickname" placeholder="Ex.: Manuel" @keyup.enter="linkCode ? join() : null" />
    </label>

    <template v-if="linkCode">
      <p>Foste convidado para a sala <strong class="code">{{ linkCode }}</strong>.</p>
      <button class="btn btn--primary" :disabled="busy" @click="join">Entrar na sala</button>
    </template>

    <template v-else>
      <button class="btn btn--primary" :disabled="busy" @click="create">Criar sala</button>
      <div class="divider">ou entra numa sala</div>
      <label class="field">
        <span>Código da sala</span>
        <input v-model="code" class="code-input" maxlength="6" autocapitalize="characters" placeholder="ABCD" @keyup.enter="join" />
      </label>
      <button class="btn" :disabled="busy || !code.trim()" @click="join">Entrar</button>
    </template>
      <!-- Rodapé: as regras abrem em pop-up; Baralhos, Privacidade e Termos são páginas próprias. -->
    <footer class="home-links">
      <a href="/regras" @click="onRulesLinkClick">Regras do jogo</a>
      <a href="/baralhos" @click="onLinkClick($event, '/baralhos')">Baralhos</a>
      <a href="/privacidade">Privacidade</a>
      <a href="/termos">Termos</a>
    </footer>
  </section>
</template>
