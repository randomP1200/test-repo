import { defineConfig } from 'vite';

// Relative paths so the build works on GitHub Pages and inside an Android app (Capacitor).
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
});
