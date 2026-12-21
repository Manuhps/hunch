<!--
  Mostra uma pontuação e anima brevemente o número quando sobe.
  A animação é interrompível (se chegar outro valor a meio, cancela a anterior) e é instantânea
  quando o utilizador tem prefers-reduced-motion ativo.
-->
<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { prefersReducedMotion, scoreStepValue } from '../motion.js';

const props = defineProps({
  value: { type: Number, required: true },
  suffix: { type: String, default: '' },
  /** Valor inicial opcional na montagem (usado no fim da ronda para animar o +1 do vencedor). */
  animateFrom: { type: Number, default: null },
});

const shown = ref(
  props.animateFrom !== null && props.animateFrom !== props.value && !prefersReducedMotion()
    ? props.animateFrom
    : props.value,
);
const bumping = ref(false);
let rafId = null;
let bumpTimer = null;

/** Cancela qualquer animação de contagem em curso. */
function stop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (bumpTimer !== null) {
    clearTimeout(bumpTimer);
    bumpTimer = null;
  }
}

/** Anima a contagem desde o valor atual até "next". */
function animateTo(next, prev) {
  stop();
  if (prev === undefined || next === prev || prefersReducedMotion()) {
    shown.value = next;
    bumping.value = false;
    return;
  }
  const startVal = shown.value;
  const duration = 260;
  const startTime = performance.now();
  // Destaque subtil só quando os pontos aumentam.
  if (next > prev) {
    bumping.value = true;
    bumpTimer = setTimeout(() => {
      bumping.value = false;
      bumpTimer = null;
    }, 280);
  }
  function tick(now) {
    const progress = (now - startTime) / duration;
    shown.value = scoreStepValue(startVal, next, progress);
    if (progress < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      shown.value = next;
      rafId = null;
    }
  }
  rafId = requestAnimationFrame(tick);
}

onMounted(() => {
  if (props.animateFrom !== null && props.animateFrom !== props.value) {
    animateTo(props.value, props.animateFrom);
  }
});

watch(
  () => props.value,
  (next, prev) => animateTo(next, prev),
);

onBeforeUnmount(stop);
</script>

<template>
  <span class="score-val" :class="{ 'score-val--bump': bumping }">{{ shown }}{{ suffix }}</span>
</template>
