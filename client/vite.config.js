import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const serverPort = process.env.PORT || 3000;

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true, // reachable from phones on the same Wi-Fi during development
    port: 5173,
    proxy: {
      '/socket.io': { target: 'http://localhost:' + serverPort, ws: true },
      '/api': { target: 'http://localhost:' + serverPort },
    },
  },
});
