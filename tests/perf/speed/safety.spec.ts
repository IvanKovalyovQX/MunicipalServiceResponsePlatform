import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { checkMapFiles, REPOSITORY } from './checks.ts';
import { FOLDER, plainEnv } from './programs.ts';
import { json, standIn } from './stand-in.ts';

const PROBE = pathToFileURL(join(REPOSITORY, 'tools/backup/test/support/probe.mjs')).href;
let folder = '';
let own: Awaited<ReturnType<typeof standIn>>;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'speed-spec-'));
  own = await standIn(json({}, 500));
});
afterAll(async () => {
  await own.close();
  await rm(folder, { recursive: true, force: true });
});

/** Starts a program of this folder, and tells where it has connected. */
async function start(file: string, env: Record<string, string>) {
  const probe = join(folder, 'probe');
  await writeFile(probe, '');
  const args = ['--import', 'tsx', '--import', PROBE, join(FOLDER, file)];
  const child = spawn(process.execPath, args, {
    ...{ cwd: FOLDER, env: { ...plainEnv(), BKTEST_PROBE: probe, ...env } },
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (text: string) => (output += text));
  }
  const [code] = (await once(child, 'close')) as [number];
  const ports = [...(await readFile(probe, 'utf8')).matchAll(/"port":"?(\d+)/g)].map(
    ([, it]) => it,
  );
  return { code, output, ports };
}

const OTHER = {
  ...{ WEB_ORIGIN: 'http://127.0.0.1:1', PORTAL_ORIGIN: 'http://127.0.0.1:1', OBJECT_ID: 'x' },
  ...{ STAFF_COOKIES: '{"portalAdmin":"x"}', RESIDENT_COOKIES: '["a","b","c","d","e"]' },
  ...{ MEDIA_COMPLAINT_TOKEN: 'x', CITY_ID: '11111111-1111-4111-8111-111111111111' },
  BUILD_DIR: '/nowhere',
};
const addressesOf = {
  'media-reads.mjs': { GATEWAY_URL: '', MEDIA_SERVICE_URL: '', MEDIA_DATABASE_URL: 'media' },
  'complaint-moderation-reads.mjs': { GATEWAY_URL: '', COMPLAINT_DATABASE_URL: 'complaint_api' },
  'map-open.mjs': { GATEWAY_URL: '', STORAGE_URL: '' },
} as const;
const cases = Object.entries(addressesOf).flatMap(([file, settings]) =>
  Object.entries(settings).flatMap(([name, database]) =>
    [
      ['no address', undefined],
      [
        'the shared port',
        database ? `postgres://x:x@127.0.0.1:5432/${database}` : 'http://127.0.0.1:3000',
      ],
      [
        'localhost',
        database ? `postgres://x:x@localhost:5432/${database}` : 'http://localhost:3000',
      ],
      [
        'another host',
        database ? `postgres://x:x@db.example.test:9/${database}` : 'http://example.test',
      ],
    ].map(([what, value]) => ({ file, settings, name, what, value })),
  ),
);

test.concurrent.each(cases.map((it) => [it.file, it.name, it.what, it] as const))(
  'stage1-speed AC-02 %s refuses %s with %s before any request or write',
  { timeout: 60_000 },
  async (file, name, _what, { settings, value }) => {
    const healthy = Object.fromEntries(
      Object.entries(settings).map(([it, database]) => [
        it,
        database ? `postgres://x:x@127.0.0.1:${own.port}/${database}` : own.url,
      ]),
    );
    const env: Record<string, string> = { ...OTHER, TILES_PORT: String(own.port), ...healthy };
    if (value === undefined) delete env[name];
    else env[name] = value;
    const { code, output } = await start(file, env);
    expect(code).not.toBe(0);
    expect(output).toMatch(new RegExp(`${name} is not set|address in ${name}`));
  },
);

test('stage1-speed AC-02 with addresses of a disposable system the same programs do connect', async () => {
  for (const file of ['media-reads.mjs', 'complaint-moderation-reads.mjs']) {
    const database = `postgres://x:x@127.0.0.1:${own.port}/x`;
    const env = { MEDIA_DATABASE_URL: database, COMPLAINT_DATABASE_URL: database };
    const urls = { GATEWAY_URL: own.url, MEDIA_SERVICE_URL: own.url };
    const { ports } = await start(file, { ...OTHER, ...env, ...urls });
    expect(ports).toContain(String(own.port));
  }
}, 60_000);

test('stage1-speed AC-02 nothing of the caller reaches a measuring program or the build', () => {
  const caller = {
    ...{ PATH: '/bin', HOME: '/h', GATEWAY_URL: 'http://localhost:3000', TOTAL: '10' },
    ...{ COMPLAINT_DATABASE_URL: 'x', VITE_DEFAULT_CITY_ID: 'x' },
  };
  expect(plainEnv(caller)).toEqual({ PATH: '/bin', HOME: '/h' });
});

test('stage1-speed AC-02 the build does not read .env, and the development server does', async () => {
  const vite = await import('vite');
  const loadEnv = vi.fn(() => ({ VITE_API_PROXY_TARGET: 'http://proxy.test' }));
  vi.doMock('vite', () => ({ ...vite, loadEnv }));
  const file = join(REPOSITORY, 'apps/citizen-web/vite.config.ts');
  const { default: config } = (await import(file)) as {
    default: (at: { mode: string; command: string }) => { server: { proxy?: object } };
  };
  expect(config({ mode: 'production', command: 'build' }).server.proxy).toBeUndefined();
  expect(loadEnv).not.toHaveBeenCalled();
  expect(config({ mode: 'development', command: 'serve' }).server.proxy).toBeDefined();
  expect(await readFile(join(FOLDER, 'build-app.mjs'), 'utf8')).toContain('envDir: false');
});

test('stage1-speed AC-02 a missing or empty map file is named', async () => {
  const from = join(folder, 'kyiv');
  await mkdir(from);
  const ids = Array.from({ length: 10 }, (_, index) => index + 1);
  const elements = ids.map((id) => ({ type: 'relation', id, tags: { admin_level: '10' } }));
  const names = ['areas.json', 'streets.json', ...ids.map((id) => `buildings-${id}.json`)];
  for (const name of names) await writeFile(join(from, name), '{}');
  await writeFile(join(from, 'districts.json'), JSON.stringify({ elements }));
  expect(await checkMapFiles(from)).toEqual([]);
  for (const name of [...names, 'districts.json']) {
    const copy = join(folder, `without-${name}`);
    await cp(from, copy, { recursive: true });
    await rm(join(copy, name));
    expect(await checkMapFiles(copy)).toEqual([
      `the map file ${name} is missing in .cache/osm/kyiv`,
    ]);
    await writeFile(join(copy, name), '');
    expect(await checkMapFiles(copy)).toHaveLength(1);
  }
});

test('stage1-speed AC-02 AC-07 the command drops the settings of the caller and refuses a wrong part', async () => {
  // A copy of the starter beside a program that prints what it was given.
  const copy = join(folder, 'copy');
  await mkdir(join(copy, 'speed'), { recursive: true });
  const text = (await readFile(join(FOLDER, 'bin.mjs'), 'utf8')).replace(
    "import.meta.resolve('tsx')",
    JSON.stringify(import.meta.resolve('tsx')),
  );
  await writeFile(join(copy, 'bin.mjs'), text);
  await writeFile(
    join(copy, 'speed/cli.ts'),
    'console.log(JSON.stringify(process.env)); process.exit(2);',
  );
  const run = async (file: string, ...args: string[]) => {
    const caller = { GATEWAY_URL: 'http://localhost:3000', TOTAL: '10', VITE_X: 'x' };
    const child = spawn(process.execPath, [file, ...args], { env: { ...plainEnv(), ...caller } });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (it: string) => (output += it));
    const [code] = (await once(child, 'close')) as [number];
    return { code, output };
  };
  const given = await run(join(copy, 'bin.mjs'));
  expect(given.code).toBe(2);
  expect(given.output).toContain('"PATH"');
  expect(given.output).not.toMatch(/GATEWAY_URL|TOTAL|VITE_X/);

  const refused = await run(join(FOLDER, 'bin.mjs'), '--only', 'maps');
  expect(refused.code).toBe(1);
  expect(refused.output.trim().split('\n').at(-1)).toBe('SPEED: FAILED');
}, 60_000);
