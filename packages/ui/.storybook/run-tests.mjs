// Serves the built Storybook on a free port and runs the test runner against it, once per language.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAll } from './run-result.mjs';

const root = fileURLToPath(new URL('../storybook-static', import.meta.url));
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = join(root, normalize(pathname === '/' ? '/index.html' : pathname));
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
const reports = await mkdtemp(join(tmpdir(), 'msrp-stories-'));

async function runIn(locale) {
  console.log(`\nStories in ${locale}`);
  const file = join(reports, `${locale}.json`);
  // Arguments choose story files, as the runner takes them.
  const args = ['--url', url, '--json', '--outputFile', file, ...process.argv.slice(2)];
  const runner = spawn('test-storybook', args, {
    stdio: 'inherit',
    env: { ...process.env, STORY_LOCALE: locale },
  });
  const code = await new Promise((resolve) => {
    runner.on('error', () => resolve(1));
    runner.on('exit', (value) => resolve(value ?? 1));
  });
  const report = await readFile(file, 'utf8').then(JSON.parse, () => undefined);
  return { code, report };
}

try {
  process.exitCode = await runAll(runIn);
} finally {
  server.close();
  await rm(reports, { recursive: true, force: true });
}
