import { defineConfig } from 'vite';
export default defineConfig({
  build: { outDir: 'dist', target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } }
});
