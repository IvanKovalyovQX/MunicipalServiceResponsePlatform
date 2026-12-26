import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Every file has its own database and pools, and the server has 100 connections for all.
    fileParallelism: !process.argv.some((argument) => argument.includes('test/integration')),
  },
});
