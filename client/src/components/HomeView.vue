<script setup>
import { ref } from 'vue';
import { actions, store } from '../store.js';

const params = new URLSearchParams(location.search);
const linkCode = (params.get('sala') || '').toUpperCase();

const name = ref(store.savedName);
const code = ref(linkCode);
const busy = ref(false);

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
    <h1 class="logo">Quiz<span>Buzzer</span></h1>
    <p class="muted">Perguntas, um apresentador e um botão. Quem carregar primeiro responde.</p>

    <label class="field">
      <span>O teu nome</span>
      <input v-model="name" maxlength="20" autocomplete="nickname" placeholder="Ex.: Manuel" @keyup.enter="linkCode ? join() : null" />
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
  </section>
</template>
