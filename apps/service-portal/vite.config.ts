import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const envDir = '../..';

export default defineConfig(({ mode }) => ({
  envDir,
  plugins: [react()],
  worker: { format: 'es' },
  build: {
    // MapLibre is large on its own, and only the page of one complaint loads it.
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'map', test: /node_modules.*maplibre/ }] } },
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api': loadEnv(mode, envDir, 'VITE_').VITE_API_PROXY_TARGET ?? '' },
  },
}));
