import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    coverage: { include: ['src/domain/**'], thresholds: { branches: 90 } },
  },
});
