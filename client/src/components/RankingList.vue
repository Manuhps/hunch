<!--
  Lista da classificação, usada em vários ecrãs. Destaca o próprio jogador, eleva a linha de quem
  carregou primeiro durante a ronda, anima a subida dos pontos e esbate quem está desligado.
-->
<script setup>
import AnimatedScore from './AnimatedScore.vue';
import KickButton from './KickButton.vue';

defineProps({
  ranking: { type: Array, required: true },
  you: { type: String, default: '' },
  buzzedBy: { type: String, default: '' },
  /** Quando indicado (ex.: fim da ronda), anima o +1 do vencedor ao montar a lista. */
  winnerId: { type: String, default: '' },
  compact: { type: Boolean, default: false },
  /** Verdadeiro para o anfitrião: mostra «Expulsar» nas linhas dos outros jogadores durante a partida. */
  kickable: { type: Boolean, default: false },
});
</script>

<template>
  <ol class="ranking" :class="{ 'ranking--compact': compact }">
    <li
      v-for="(p, i) in ranking"
      :key="p.id"
      :class="{ me: p.id === you, off: !p.connected, 'is-first': buzzedBy && p.id === buzzedBy }"
    >
      <span class="ranking__pos">{{ i + 1 }}.</span>
      <span class="ranking__name">
        {{ p.name }}
        <span v-if="buzzedBy && p.id === buzzedBy" class="ranking__buzz">a responder</span>
      </span>
      <span class="ranking__score">
        <AnimatedScore
          :value="p.score"
          :animate-from="winnerId && p.id === winnerId && p.score > 0 ? p.score - 1 : null"
          suffix=" pt"
        />
      </span>
      <KickButton v-if="kickable && p.id !== you" :target-id="p.id" :name="p.name" />
    </li>
  </ol>
</template>
