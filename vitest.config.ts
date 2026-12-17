import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // SQLite integration tests need process isolation. CI's test-shard runner
    // restarts Vitest every five files to avoid long-lived fork teardown crashes.
    // Keep concurrency serial within each small batch.
    pool: 'forks',
    isolate: true,
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
