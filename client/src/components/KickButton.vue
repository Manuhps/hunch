<!--
  Botão discreto para o anfitrião expulsar um jogador, com confirmação em dois toques:
  «Expulsar» passa a «Confirmar»; um toque fora ou 4 s sem confirmar cancelam. Evita expulsões por engano no iPhone.
-->
<script setup>
import { onBeforeUnmount, ref } from 'vue';
import { actions } from '../store.js';

const props = defineProps({
  targetId: { type: String, required: true },
  name: { type: String, required: true },
});

const confirming = ref(false);
const root = ref(null);
let timer = null;

/** Volta ao estado inicial e deixa de ouvir toques fora do botão. */
function cancel() {
  confirming.value = false;
  clearTimeout(timer);
  timer = null;
  document.removeEventListener('pointerdown', onOutside, true);
}

/** Um toque fora do botão cancela a confirmação. */
function onOutside(event) {
  if (root.value && !root.value.contains(event.target)) cancel();
}

/** 1.º toque pede confirmação; 2.º toque expulsa. */
function tap() {
  if (!confirming.value) {
    confirming.value = true;
    timer = setTimeout(cancel, 4000);
    document.addEventListener('pointerdown', onOutside, true);
    return;
  }
  cancel();
  actions.kickPlayer(props.targetId);
}

onBeforeUnmount(cancel);
</script>

<template>
  <button
    ref="root"
    type="button"
    class="kick"
    :class="{ 'kick--confirm': confirming }"
    :aria-label="confirming ? 'Confirmar expulsão de ' + name : 'Expulsar ' + name"
    @click="tap"
  >{{ confirming ? 'Confirmar' : 'Expulsar' }}</button>
</template>
