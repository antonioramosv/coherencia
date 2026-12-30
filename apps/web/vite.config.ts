import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: Number(process.env.PUERTO_WEB ?? 5173), strictPort: true, proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' } },
  test: { include: ['test/**/*.test.ts'] },
});
