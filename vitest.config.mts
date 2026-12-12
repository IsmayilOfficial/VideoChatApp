import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    globals: true,
    environment: 'node',
    environmentMatchGlobs: [['client/src/**/*.test.{ts,tsx}', 'jsdom']],
    setupFiles: ['client/src/test/setup.ts'],
    include: [
      'client/src/**/*.test.{ts,tsx}',
      'backend/tests/**/*.test.ts',
    ],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'client/src'),
    },
  },
});
