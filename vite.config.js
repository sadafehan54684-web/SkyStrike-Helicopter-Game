import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 3000, allowedHosts: true },
  build: { target: 'es2019', outDir: 'dist', chunkSizeWarningLimit: 1200 }
});
