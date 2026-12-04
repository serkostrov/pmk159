import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';

const backend = (path: string) => fileURLToPath(new URL(`../backend/src/${path}`, import.meta.url));

export default defineConfig({
  // Иконки Solar собираются в React-компоненты при сборке: в бандл идут только используемые
  plugins: [react(), tailwindcss(), Icons({ compiler: 'jsx', jsx: 'react', scale: 1 })],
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
    // WEB_PORT и API_PROXY — для второго экземпляра (демо-стенд на отдельной базе)
    port: Number(process.env.WEB_PORT ?? 5175),
    strictPort: true,
    // API ходит через тот же origin — cookie сессии работают без CORS
    proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:3001' },
  },
});
