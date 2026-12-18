import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.js',
    setupFiles: ['./tests/setup.js'],
    // Integration files share one database (CR-18).
    fileParallelism: false,
    env: { LOG_LEVEL: 'silent' },
    hookTimeout: 60_000,
  },
});
