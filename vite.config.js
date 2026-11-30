import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Served from https://henryai-stack.github.io/report-os/
// report.html = chart renderer used by the email report job (no data, no login).
export default defineConfig({
  plugins: [react()],
  base: '/report-os/',
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), report: resolve(__dirname, 'report.html') } },
  },
});
