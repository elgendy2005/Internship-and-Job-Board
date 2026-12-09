import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['tests/support/mongo-global-setup.ts'],
          setupFiles: ['tests/support/mongo-per-file.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
          fileParallelism: false,
        },
      },
      {
        test: {
          name: 'api',
          include: ['tests/api/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['tests/support/mongo-global-setup.ts'],
          setupFiles: ['tests/support/mongo-per-file.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
          fileParallelism: false,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['shared/src/**', 'api/src/**'],
      exclude: [
        'api/src/main.ts', // process bootstrap only (load env, connect, listen): no logic, exercised by the E2E stack
      ],
      reporter: ['text-summary', 'html', 'json-summary'],
      // Course requirement: CI fails when coverage drops below 80%.
      thresholds: { statements: 80, lines: 80 },
    },
  },
});
