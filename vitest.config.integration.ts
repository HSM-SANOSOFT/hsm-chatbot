import { defineConfig } from 'vitest/config';

// Needs real Postgres and Valkey: DATABASE_URL and VALKEY_URL (the compose services provide both).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    testTimeout: 20_000,
    fileParallelism: false,
  },
});
