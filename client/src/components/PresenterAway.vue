<!--
  Aviso mostrado quando o apresentador se desligou: permite esperar que volte ou sortear outro apresentador, com uma pergunta nova.
-->
<script setup>
import { actions, store } from '../store.js';
</script>

<template>
  <div v-if="store.state.presenterAway" class="card card--warn">
    <p><span class="tag tag--wait">Ausente</span> <strong>{{ store.state.presenterName }}</strong> (apresentador) desligou-se.</p>
    <p class="muted small">Podem esperar que volte ou sortear outro apresentador (com uma pergunta nova).</p>
    <button class="btn btn--primary" @click="actions.redraw()">Sortear novo apresentador</button>
  </div>
</template>
