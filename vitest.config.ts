import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // The suite starts many independent Node/SQLite servers. Bound concurrency to avoid
    // worker crashes, ECONNRESETs and cross-test resource exhaustion on CI runners.
    pool: 'threads',
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
