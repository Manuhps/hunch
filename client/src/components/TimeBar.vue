<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { store } from '../store.js';
import { formatSeconds } from '../format.js';

// Segmented time bar: 24 blocks of 5 s up to 120 s, with marks at P1 (60 s), P2 (90 s) and P3 (120 s).
// The number counts UP the total elapsed time, in steps of 5 s. The server sends the elapsed time with
// every tick; between ticks the phone counts locally. The motion is plain CSS (see style.css).
const BLOCK_MS = 5000;
const BLOCKS = 24;
const MARKS = [
  { label: 'P1', at: 60000 },
  { label: 'P2', at: 90000 },
  { label: 'P3', at: 120000 },
];

const base = ref(0); // elapsed ms at the last server update
const baseAt = ref(Date.now());
const now = ref(Date.now());
let interval = null;

const started = computed(() => Boolean(store.state?.question?.started));
const hintsUnlocked = computed(() => store.state?.question?.hintsUnlocked ?? 0);

watch(
  () => store.timer,
  (t) => {
    base.value = t ? t.elapsedMs : 0;
    baseAt.value = Date.now();
    now.value = baseAt.value;
  },
  { immediate: true },
);
watch(
  started,
  (on) => {
    clearInterval(interval);
    interval = on ? setInterval(() => (now.value = Date.now()), 250) : null;
  },
  { immediate: true },
);
onBeforeUnmount(() => clearInterval(interval));

const elapsed = computed(() => (started.value ? base.value + (now.value - baseAt.value) : 0));
const current = computed(() => Math.min(BLOCKS, Math.floor(elapsed.value / BLOCK_MS)));
const shownMs = computed(() => current.value * BLOCK_MS + (elapsed.value >= BLOCKS * BLOCK_MS ? Math.floor((elapsed.value - BLOCKS * BLOCK_MS) / BLOCK_MS) * BLOCK_MS : 0));
const display = computed(() => formatSeconds(shownMs.value).replace(/^(\d):/, '0$1:'));

// Where inside the running block we were when it started, so the CSS fill is in step with real time.
const offset = ref(0);
watch(current, () => (offset.value = elapsed.value % BLOCK_MS), { immediate: true });

const status = computed(() => {
  if (hintsUnlocked.value >= 3) return { text: 'Pistas todas dadas', done: true };
  if (hintsUnlocked.value >= 1) return { text: 'Pista ' + hintsUnlocked.value + ' desbloqueada', done: true };
  return { text: 'Ainda sem pista', done: false };
});
</script>

<template>
  <div class="timebar">
    <div class="timebar__row">
      <div :key="display" class="timebar__num" role="timer" aria-live="off">{{ display }}</div>
      <div class="timebar__bar">
        <div class="timebar__status" :class="{ 'timebar__status--on': status.done }">{{ status.text }}</div>
        <div class="timebar__blocks" aria-hidden="true">
          <i
            v-for="n in BLOCKS"
            :key="n"
            :class="{ on: n <= current, cur: n === current + 1 && started }"
            :style="n === current + 1 && started ? { '--offset': -offset + 'ms' } : null"
          ></i>
        </div>
        <div class="timebar__marks" aria-hidden="true">
          <span v-for="m in MARKS" :key="m.label" :class="{ lit: elapsed >= m.at }" :style="{ left: (m.at / (BLOCKS * BLOCK_MS)) * 100 + '%' }">{{ m.label }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
