<!--
  Logótipo do Hunch: o símbolo (um H geométrico com o botão de resposta laranja na barra do meio) e o nome "Hunch".
  O conjunto é anunciado como uma só imagem com o nome "Hunch".
-->
<script setup>
// Com "semNome", mostra só o símbolo, maior e centrado (usado no ecrã inicial).
defineProps({ semNome: { type: Boolean, default: false } });
</script>

<template>
  <h1 class="logo logo-lockup" :class="{ 'logo-lockup--so-simbolo': semNome }" role="img" aria-label="Hunch">
    <!-- Símbolo: duas hastes claras e o botão laranja com sombra ao centro. -->
    <svg class="logo-lockup__mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect x="3" y="5" width="14" height="54" rx="3" fill="#E8E6E3" />
      <rect x="47" y="5" width="14" height="54" rx="3" fill="#E8E6E3" />
      <circle cx="32" cy="35" r="14" fill="#7E491B" />
      <!-- Botão laranja: na introdução faz um pequeno toque de mola de boas-vindas (CSS). -->
      <circle class="logo-lockup__buzz" cx="32" cy="31" r="14" fill="#E99449" />
    </svg>
    <span v-if="!semNome" class="logo-lockup__name" aria-hidden="true">Hunch</span>
  </h1>
</template>
