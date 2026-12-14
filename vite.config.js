import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages under /<repo>/ and on any host.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', chunkSizeWarningLimit: 900 },
});
