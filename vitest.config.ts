import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // SQLite integration tests need process isolation. CI's test-shard runner
    // starts a fresh Vitest process for every test file to avoid long-lived
    // fork teardown crashes and to isolate any leaked handles.
    pool: 'forks',
    isolate: true,
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
