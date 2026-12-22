<!--
  QR code gerado 100% localmente em SVG a partir da biblioteca qrcode (sem pedidos externos nem v-html).
  Usa módulos escuros (#181717) sobre fundo claro (#E8E6E3) com margem (quiet zone) para leitura rápida no iPhone.
-->
<script setup>
import { computed } from 'vue';
import QRCode from 'qrcode';

const props = defineProps({
  value: { type: String, required: true },
  label: { type: String, default: 'Código QR para entrar na sala' },
});

/** Constrói o caminho SVG (path) de todos os módulos escuros + viewBox com quiet zone de 2 módulos. */
const qr = computed(() => {
  const model = QRCode.create(props.value, { errorCorrectionLevel: 'M' });
  const size = model.modules.size;
  const data = model.modules.data;
  const margin = 2;
  const parts = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y * size + x]) {
        parts.push('M' + (x + margin) + ',' + (y + margin) + 'h1v1h-1z');
      }
    }
  }
  return {
    total: size + margin * 2,
    path: parts.join(''),
  };
});
</script>

<template>
  <svg
    class="qr-svg"
    :viewBox="'0 0 ' + qr.total + ' ' + qr.total"
    role="img"
    :aria-label="label"
    shape-rendering="crispEdges"
  >
    <rect :width="qr.total" :height="qr.total" fill="#E8E6E3" rx="1" />
    <path :d="qr.path" fill="#181717" />
  </svg>
</template>
