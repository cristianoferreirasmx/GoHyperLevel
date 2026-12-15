import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // Node's experimental SQLite bindings can crash the Vitest worker thread
    // after the long integration suite. Run files serially in a child process
    // so native SQLite state is isolated from the Vitest coordinator.
    pool: 'forks',
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
  },
});
