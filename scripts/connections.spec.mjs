import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

/** What `pg` opens when a pool names no size. */
const DEFAULT = 10;
/** A backup reads its six databases beside the services. */
const BACKUP = 8;

/** Every pool that a service opens: where, with which function, how often, and how large. */
const POOLS = [
  ...[
    ['geo-service/src/main.ts', 'openPool', 1, 10],
    // Called for the search and for the objects nearby.
    ['geo-service/src/main.ts', 'openLimitedPool', 2, 10],
    ['geo-service/src/main.ts', 'openAdminPool', 1, 2],
    ['geo-service/src/main.ts', 'openChangesPool', 1, 1],
    ['geo-service/src/import-main.ts', 'openImportPool', 1, 2],
    ['identity-service/src/start.ts', 'openDatabase', 1, 20],
    ['notification-service/src/app.ts', 'createPool', 2, 10],
    ['catalog-service/src/main.ts', 'openReadPool', 1, 10],
    ['catalog-service/src/main.ts', 'openAdminPool', 1, 4],
    ['catalog-service/src/main.ts', 'openWritePool', 1, 1],
    ['media-service/src/start.ts', 'openPool', 1, 10],
    ['complaint-service/src/start.ts', 'openPool', 1, 10],
    ['analytics-service/src/start.ts', 'openPool', 1, 7],
  ].map(([file, opener, times, size]) => ({ file: `services/${file}`, opener, times, size })),
];
/** One map update runs at a time on the whole platform, over one connection without a pool. */
const JOB = 1;
/** Not beside the others for long: migrations, and commands that a person runs. */
const isShort = (path) =>
  /\/migrate(-cli)?\.ts$|\/rebuild-cli\.ts$|\/cli\/|\/application\/restore\.ts$/.test(path);

const sources = readdirSync(new URL('services/', root)).flatMap((service) =>
  readdirSync(new URL(`services/${service}/src/`, root), { recursive: true })
    .map((name) => `services/${service}/src/${name}`)
    .filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts') && !isShort(path)),
);
const texts = new Map(sources.map((path) => [path, read(path)]));

/** The functions of a service that make a pool, with their text. */
function openersOf(service) {
  const found = new Map();
  for (const [path, text] of texts) {
    if (!path.startsWith(`services/${service}/`) || !text.includes('new pg.Pool(')) continue;
    for (const part of text.split(/^(?=export )/m)) {
      const name = /^export (?:const|function) (\w+)/.exec(part)?.[1];
      if (name && /new pg\.Pool\(|\bopen\(/.test(part)) found.set(name, part);
    }
  }
  return found;
}
const calls = (text, name) =>
  [...text.matchAll(new RegExp(`(?<!function )\\b${name}\\(`, 'g'))].length;

/** The size in the text that makes the pool. A name is looked up in the same file. */
function sizeIn(text, whole) {
  const value = /\bmax(?::| =) (\w+)/.exec(text)?.[1];
  if (value === undefined) return DEFAULT;
  if (/^\d+$/.test(value)) return Number(value);
  return Number(new RegExp(`\\b${value} = (\\d+)`).exec(whole)?.[1]);
}

test('stage2-facts AC-NFR-03 (its table): every pool of every service is counted', () => {
  const services = new Set(sources.map((path) => path.split('/')[1]));
  assert.ok(services.size >= 8, [...services].join());
  for (const service of services) {
    const openers = openersOf(service);
    for (const [path, text] of texts) {
      if (!path.startsWith(`services/${service}/`)) continue;
      for (const name of openers.keys()) {
        const counted = POOLS.find(({ file, opener }) => file === path && opener === name);
        const isSpread = service === 'geo-service' && name === 'openLimitedPool';
        // `limited()` in geo-service calls it for each of its uses.
        const times = isSpread ? calls(text, 'limited') : calls(text, name);
        assert.equal(times, counted?.times ?? 0, `${path}: ${name}`);
      }
    }
    // A pool that no function above makes.
    const own = [...texts].filter(([path]) => path.startsWith(`services/${service}/`));
    const made = own.reduce((sum, [, text]) => sum + text.split('new pg.Pool(').length - 1, 0);
    const known = service === 'api-gateway' ? 0 : 1;
    assert.equal(made, known, `${service} makes pools in ${made} places`);
  }
});

test('stage2-facts AC-NFR-03 (its table): the sizes are those of the code', () => {
  for (const { file, opener, size } of POOLS) {
    const service = file.split('/')[1];
    const own = [...texts].filter(([path]) => path.startsWith(`services/${service}/`));
    const [, whole] = own.find(([, text]) =>
      new RegExp(`export (const|function) ${opener}\\b`).test(text),
    );
    assert.equal(sizeIn(openersOf(service).get(opener), whole), size, `${file}: ${opener}`);
  }
});

test('stage3-map-prepare AC-NFR-01 stage3-map-publish AC-NFR-01 (its connections only) ADM-01: a service holds no connection without a pool but that of the job', () => {
  const clients = [...texts].flatMap(([path, text]) =>
    Array(text.split('new pg.Client(').length - 1).fill(path),
  );
  assert.deepEqual(clients, [
    'services/geo-service/src/import-job.ts',
    // Instead of the first one: the supervisor starts one job at a time.
    'services/geo-service/src/publish-job.ts',
    // The import command, which a person runs.
    'services/geo-service/src/map-import/import-city.ts',
  ]);
  const pools = texts.get('services/geo-service/src/infrastructure/pools.ts');
  assert.match(pools, new RegExp(`JOB_CONNECTIONS = ${JOB};`));
});

test('stage2-facts AC-NFR-03 stage2-threshold-state AC-NFR-02 D-14 stage3-cities O-6 stage3-map-prepare AC-NFR-01: PostgreSQL has room for all of them and a backup', () => {
  const compose = read('infra/compose/docker-compose.yml');
  const limit = Number(/max_connections=(\d+)/.exec(compose)?.[1] ?? 100);
  const sum = POOLS.reduce((total, { times, size }) => total + times * size, BACKUP + JOB);
  assert.equal(limit, 200);
  // stage3-boundary-preview AC-NFR-02: one more for what a draft of boundaries would change.
  assert.equal(sum, 126);
  assert.ok(sum <= limit, `${sum} of ${limit}`);
});
