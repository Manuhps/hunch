/**
 * Arranque da app Vue. As fontes são importadas do pacote @fontsource, por isso ficam alojadas
 * no próprio servidor e não dependem de um CDN externo.
 */
import { createApp } from 'vue';
import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import App from './App.vue';
import './style.css';

createApp(App).mount('#app');
