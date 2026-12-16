import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // SQLite integration tests need process isolation, but a single shared fork
    // can exit during Vitest teardown after thousands of tests (tinypool #11912).
    // Keep concurrency serial while giving each test file a fresh child process.
    pool: 'forks',
    isolate: true,
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
