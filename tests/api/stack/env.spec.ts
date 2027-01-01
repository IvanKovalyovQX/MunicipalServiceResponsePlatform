import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertSeparate, HTTPS_SWITCH, PORTS, stackEnv, url } from './env.ts';
import { services, webApps } from './services.ts';

const example = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
const lines = example.split('\n').filter((line) => /^[A-Z_]+=/.test(line));
const development = new Map(
  lines.map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
);
/** Test databases belong to other suites. The map tiles are only read. */
const isStackSetting = (name: string) =>
  /(_DATABASE_URL|_SERVICE_URL|_SERVICE_PORT|GATEWAY_PORT|^MEDIA_.*BUCKET)$/.test(name) &&
  !/_TEST_/.test(name);

void test('stage1-catalog AC-32 DF-16: no database, address or port of development is used', () => {
  for (const [name, value] of development) {
    if (
      /^(GEO|IDENTITY|NOTIFICATION|CATALOG|MEDIA|COMPLAINT|ANALYTICS)_DATABASE_URL$|^RABBITMQ_URL$|^REDIS_URL$/.test(
        name,
      )
    ) {
      process.env[name] = value.replaceAll(/\$\{?\w+\}?/g, 'x').replace(/@.*?\//, '@localhost/');
    }
  }
  const stack: Record<string, string> = stackEnv();
  const names = [...development.keys()].filter(isStackSetting);
  assert.ok(names.includes('CATALOG_DATABASE_URL') && names.length >= 20, names.join());
  for (const name of [
    'MEDIA_DATABASE_URL',
    'COMPLAINT_DATABASE_URL',
    'ANALYTICS_DATABASE_URL',
    'ANALYTICS_SERVICE_PORT',
    'MEDIA_BUCKET',
    'MEDIA_UPLOAD_BUCKET',
  ]) {
    assert.ok(names.includes(name), name);
  }
  for (const name of names) {
    assert.ok(stack[name], `${name} is not set for the stack`);
    assert.notEqual(stack[name], development.get(name), name);
    if (name.endsWith('_DATABASE_URL')) assert.match(stack[name], /_api$/, name);
  }
});

void test('stage3-map-prepare G-2 D-10: map data comes from the stand-in only', () => {
  const stack: Record<string, string> = stackEnv();
  const source = new URL(stack.OVERPASS_URL ?? '');
  assert.equal(source.hostname, '127.0.0.1');
  assert.equal(source.port, String(PORTS.overpass));
  assert.equal(stack.OVERPASS_DOUBLE_PORT, source.port);
  assert.ok(development.get('OVERPASS_URL'));
  assert.notEqual(stack.OVERPASS_URL, development.get('OVERPASS_URL'));
  // It is cleaned, so it must be a folder of the tests.
  assert.match(stack.MAP_UPDATE_DIR ?? '', /\/tests\/api\/test-results\/map-updates\/$/);
  const commands = services().map(({ command }) => command.split(' >')[0]);
  assert.ok(commands.includes('pnpm --filter geo-service start:import'));
  assert.ok(commands.includes('pnpm --filter overpass-double start'));
});

void test('stage1-media AC-64 DF-16: a stack that names something of development is refused', () => {
  const stack = { MEDIA_UPLOAD_BUCKET: 'uploads-api', MEDIA_BUCKET: 'files-api', X_URL: 'same' };
  const development = { MEDIA_UPLOAD_BUCKET: 'uploads', MEDIA_BUCKET: 'files', X_URL: 'same' };
  assert.doesNotThrow(() => assertSeparate(stack, development));
  for (const [changed, original] of [
    [stack, { ...development, MEDIA_BUCKET: 'files-api' }],
    [stack, { ...development, MEDIA_UPLOAD_BUCKET: 'files-api' }],
    [stack, { ...development, TILES_BUCKET: 'uploads-api' }],
    [{ ...stack, MEDIA_BUCKET: 'files' }, development],
    [
      { ...stack, MEDIA_DATABASE_URL: 'x' },
      { ...development, MEDIA_DATABASE_URL: 'x' },
    ],
  ] as const) {
    assert.throws(() => assertSeparate(changed, original), /MEDIA_/);
  }
});

/** Every address with and without the switch, and nothing of it left behind. */
function addresses(isHttps: boolean) {
  process.env.TILES_PUBLIC_URL = 'http://localhost:9000/map-tiles';
  if (isHttps) process.env[HTTPS_SWITCH] = 'true';
  try {
    const names = Object.keys(PORTS) as (keyof typeof PORTS)[];
    return {
      env: stackEnv() as Record<string, string>,
      urls: Object.fromEntries(names.map((name) => [name, url(name)])),
      web: webApps().map((app) => [app.command.split(' >')[0], app.url]),
    };
  } finally {
    delete process.env[HTTPS_SWITCH];
  }
}

void test('stage1-browsers AC-07: without the switch every address is http, as before', () => {
  const { env, urls, web } = addresses(false);
  assert.deepEqual(
    urls,
    Object.fromEntries(
      Object.entries(PORTS).map(([name, port]) => [name, `http://localhost:${port}`]),
    ),
  );
  assert.equal(env.CITIZEN_WEB_URL, 'http://localhost:5273');
  assert.equal(env.ALLOWED_ORIGINS, 'http://localhost:5273,http://localhost:5274');
  assert.equal(env.GOOGLE_CALLBACK_URL, 'http://localhost:5273/api/v1/auth/google/callback');
  assert.ok(!('S3_PUBLIC_ENDPOINT' in env) && !('TILES_PUBLIC_URL' in env));
  assert.ok(!JSON.stringify([env, web]).includes('https:'));
});

void test('stage1-browsers AC-02 AC-07: the switch changes what a browser sees and nothing else', () => {
  const [off, on] = [addresses(false), addresses(true)];
  const changed = Object.keys(on.env).filter((name) => on.env[name] !== off.env[name]);
  assert.deepEqual(Object.fromEntries(changed.sort().map((name) => [name, on.env[name]])), {
    ADMIN_PANEL_URL: 'https://localhost:5375',
    ALLOWED_ORIGINS: 'https://localhost:5373,https://localhost:5374',
    CITIZEN_WEB_URL: 'https://localhost:5373',
    GOOGLE_CALLBACK_URL: 'https://localhost:5373/api/v1/auth/google/callback',
    S3_PUBLIC_ENDPOINT: 'https://localhost:5379',
    SERVICE_PORTAL_URL: 'https://localhost:5374',
    TILES_PUBLIC_URL: 'https://localhost:5379/map-tiles',
    VITE_SERVICE_PORTAL_URL: 'https://localhost:5374',
  });
  assert.deepEqual(on.urls, {
    ...off.urls,
    citizenWeb: 'https://localhost:5373',
    servicePortal: 'https://localhost:5374',
    adminPanel: 'https://localhost:5375',
  });
  assert.deepEqual(on.web, off.web);
});
