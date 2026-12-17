import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // SQLite integration tests need process isolation. CI runs small batches
    // in fresh Vitest processes to limit long-lived fork teardown failures.
    pool: 'forks',
    isolate: true,
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
