<!--
  Quadrados das tentativas seguidas: os cheios são as tentativas que restam e os tracejados as já usadas.
-->
<script setup>
import { computed } from 'vue';

// Quadrados das tentativas seguidas: cheio = tentativas que restam, tracejado = usadas.
const props = defineProps({
  used: { type: Number, required: true },
  max: { type: Number, required: true },
});
const label = computed(() => 'Seguidas: ' + props.used + ' de ' + props.max);
</script>

<template>
  <span class="pips" role="img" :aria-label="label">
    <i v-for="n in max" :key="n" :class="{ used: n > max - used }"></i>
  </span>
</template>
