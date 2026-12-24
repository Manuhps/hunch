<!--
  Página /regras: as mesmas regras do pop-up, em página inteira.
  Serve quem abre o endereço diretamente ou o partilha. O texto vem só de RulesContent.vue.
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import RulesContent from './RulesContent.vue';
import { onLinkClick } from '../router.js';

// Se a página foi aberta num novo separador a partir do jogo, «Voltar ao jogo» fecha esse separador,
// para não abrir uma segunda ligação ao jogo que tiraria o jogador da sala no separador original.
function back(event) {
  if (window.opener) {
    event.preventDefault();
    window.close();
    return;
  }
  onLinkClick(event, '/');
}
</script>

<template>
  <article class="screen info">
    <header class="info__head">
      <a href="/" class="info__back" @click="back($event)">Voltar ao jogo</a>
    </header>
    <LogoHunch />
    <h2>Regras do jogo</h2>
    <RulesContent />
    <a href="/" class="btn" @click="back($event)">Voltar ao jogo</a>
  </article>
</template>
