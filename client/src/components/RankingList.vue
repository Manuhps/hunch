<!--
  Lista da classificação, usada em vários ecrãs. Destaca o próprio jogador e esbate quem está desligado.
-->
<script setup>
defineProps({
  ranking: { type: Array, required: true },
  you: { type: String, default: '' },
  compact: { type: Boolean, default: false },
});
</script>

<template>
  <ol class="ranking" :class="{ 'ranking--compact': compact }">
    <li v-for="(p, i) in ranking" :key="p.id" :class="{ me: p.id === you, off: !p.connected }">
      <span class="ranking__pos">{{ i + 1 }}.</span>
      <span class="ranking__name">{{ p.name }}</span>
      <span class="ranking__score">{{ p.score }} pt</span>
    </li>
  </ol>
</template>
