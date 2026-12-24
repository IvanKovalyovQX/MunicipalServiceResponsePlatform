import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only *.spec.ts: src/main.test.ts is the test entry point of the service, not a test.
    include: ['{src,test}/**/*.spec.ts'],
    // The integration files share one database, which one of them makes unavailable.
    fileParallelism: !process.argv.some((argument) => argument.includes('test/integration')),
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
