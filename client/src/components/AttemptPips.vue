<script setup>
import { computed } from 'vue';

// Squares for the attempts in a row: filled = attempts left, dashed = used.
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
