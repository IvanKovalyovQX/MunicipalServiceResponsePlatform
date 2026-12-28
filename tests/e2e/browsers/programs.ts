import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HTTPS_PORTS, HTTPS_SWITCH, innerUrl } from 'api-tests/stack';
import { makeCertificate, type Certificate } from './certificate.ts';
import { startProxy, type Route } from './proxy.ts';
import type { Report, Tools } from './run.ts';

const here = fileURLToPath(new URL('..', import.meta.url));

/** What the programs of the run get. Only Node trusts the certificate, and only in this run. */
export const childEnv = (base: NodeJS.ProcessEnv, certificate?: Certificate) => ({
  ...base,
  [HTTPS_SWITCH]: 'true',
  ...(certificate && { NODE_EXTRA_CA_CERTS: certificate.cert }),
});

export const routes = (storage: string): Route[] => [
  { port: HTTPS_PORTS.citizenWeb, target: innerUrl('citizenWeb') },
  { port: HTTPS_PORTS.servicePortal, target: innerUrl('servicePortal') },
  { port: HTTPS_PORTS.adminPanel, target: innerUrl('adminPanel') },
  { port: HTTPS_PORTS.storage, target: storage },
];

/** In a group of its own, so Ctrl+C reaches it once, from here, and it can end its servers. */
function run(command: string, args: string[], env: NodeJS.ProcessEnv, stop: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    const child = spawn(command, args, { cwd: here, env, stdio: 'inherit', detached: true });
    const end = () => child.kill('SIGINT');
    stop.addEventListener('abort', end);
    child.on('error', reject);
    child.on('close', (code) => {
      stop.removeEventListener('abort', end);
      resolve(code ?? 1);
    });
  });
}

export const programs = (): Tools => ({
  certificate: () => makeCertificate(),
  browser: async () => {
    const { webkit } = await import('@playwright/test');
    const browser = await webkit.launch();
    const version = browser.version();
    await browser.close();
    return version;
  },
  proxy: (certificate) => {
    const storage = process.env.S3_ENDPOINT;
    if (!storage) throw new Error('S3_ENDPOINT is not set in .env');
    return startProxy(routes(storage), certificate);
  },
  prepare: async (stop) => {
    const args = ['--filter', 'api-tests', 'prepare:stack'];
    const code = await run('pnpm', args, childEnv(process.env), stop);
    if (code !== 0) throw new Error('The test stack was not prepared. Is `pnpm infra:up` done?');
  },
  journeys: async (certificate, stop) => {
    const file = join(dirname(certificate.cert), 'report.json');
    rmSync(file, { force: true });
    const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
    const args = [cli, 'test', '--config', 'webkit.config.ts'];
    const env = { ...childEnv(process.env, certificate), PLAYWRIGHT_JSON_OUTPUT_FILE: file };
    await run(process.execPath, args, env, stop);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Report) : undefined;
  },
});
