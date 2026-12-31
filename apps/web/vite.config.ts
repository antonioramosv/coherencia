import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import vercel from '../../vercel.json' with { type: 'json' };

const servidor = { port: Number(process.env.PUERTO_WEB ?? 5173), strictPort: true, proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' } };
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Las imágenes pequeñas y las fuentes van en su archivo: así no hace falta permitirlas dentro del CSS
  build: { assetsInlineLimit: 0 },
  server: servidor,
  // Con las mismas cabeceras que publicada: las pruebas del navegador comprueban que nada las incumple
  preview: { ...servidor, headers: Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value])) },
  test: { include: ['test/**/*.test.ts'] },
});
