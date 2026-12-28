// A production build of the resident application from its present source, without any .env file.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../apps/citizen-web/', import.meta.url));
const { build } = await import(
  pathToFileURL(createRequire(`${root}package.json`).resolve('vite')).href
);
const [outDir] = process.argv.slice(2);
if (!outDir) throw new Error('The folder for the build is missing');
await build({ root, envDir: false, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
