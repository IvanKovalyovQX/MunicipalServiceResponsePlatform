import { defineConfig } from 'vitest/config';

export default defineConfig({
  // `src/main.test.ts` is an entry point, not a test.
  test: {
    include: ['**/*.spec.ts'],
    coverage: { include: ['src/domain/**'], thresholds: { branches: 90 } },
  },
});
