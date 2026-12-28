// A production build of one application from its present source, without any .env file.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [name, outDir] = process.argv.slice(2);
if (!name || !outDir) throw new Error('The application or the folder for the build is missing');
const root = fileURLToPath(new URL(`../../../apps/${name}/`, import.meta.url));
const { build } = await import(
  pathToFileURL(createRequire(`${root}package.json`).resolve('vite')).href
);
await build({ root, envDir: false, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
