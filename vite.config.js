import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://henryai-stack.github.io/report-os/
export default defineConfig({
  plugins: [react()],
  base: '/report-os/',
  build: { chunkSizeWarningLimit: 1000 },
});
