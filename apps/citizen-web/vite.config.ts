import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const envDir = '../..';

export default defineConfig(({ mode }) => ({
  envDir,
  plugins: [react()],
  worker: { format: 'es' },
  // MapLibre is large on its own; the application code stays far below this.
  build: { chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': loadEnv(mode, envDir, 'VITE_').VITE_API_PROXY_TARGET ?? '' },
  },
}));
