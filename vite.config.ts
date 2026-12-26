import { defineConfig } from 'vite';

export default defineConfig({
  appType: 'mpa',
  build: {
    outDir: 'dist/public',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: { input: { pad: 'index.html', host: 'host.html' } },
  },
});
