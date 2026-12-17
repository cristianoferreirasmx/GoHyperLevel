import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // SQLite integration tests need process isolation. CI uses tiny fresh-process
    // batches and splits any failed batch to isolate long-lived fork failures.
    pool: 'forks',
    isolate: true,
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
