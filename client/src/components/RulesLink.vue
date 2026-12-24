<!--
  Link discreto para as regras, no cabeçalho das salas e do jogo.
  O href="/regras" é real (partilha, novo separador, teclas modificadoras).
  Um clique simples abre o pop-up por cima do ecrã atual, sem sair da sala.
-->
<script setup>
import { onRulesLinkClick } from '../rulesDialog.js';
</script>

<template>
  <a class="rules-link" href="/regras" @click="onRulesLinkClick">Regras</a>
</template>
