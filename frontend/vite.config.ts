import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const backend = (path: string) => fileURLToPath(new URL(`../backend/src/${path}`, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Схемы и типы API — общие с backend
      '@contracts': backend('contracts/index.ts'),
      // Предметная логика (разбор сметы, акты) — та же, что на сервере (docs/PLAN.md, раздел 2)
      '@core': backend('core/index.ts'),
    },
  },
  build: {
    chunkSizeWarningLimit: 600,
  },
  server: {
    port: 5175,
    strictPort: true,
    // API ходит через тот же origin — cookie сессии работают без CORS
    proxy: { '/api': 'http://localhost:3001' },
  },
});
