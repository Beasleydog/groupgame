import { defineConfig } from 'vitest/config';

export default defineConfig({
  appType: 'mpa',
  // Bots play whole rooms in these, and a busy computer is slow.
  test: { testTimeout: 60_000, globalSetup: 'tests/bundle.ts' },
  build: {
    outDir: 'dist/public',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: { input: { pad: 'index.html', host: 'host.html' } },
  },
});
