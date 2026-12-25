import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const envDir = '../..';

export default defineConfig(({ mode }) => ({
  envDir,
  plugins: [react()],
  worker: { format: 'es' },
  build: {
    // MapLibre is large on its own; the application code stays far below this.
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      // A separate file, so that browsers keep it when only the application changes.
      output: { codeSplitting: { groups: [{ name: 'map', test: /node_modules.*maplibre/ }] } },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': loadEnv(mode, envDir, 'VITE_').VITE_API_PROXY_TARGET ?? '' },
  },
}));
