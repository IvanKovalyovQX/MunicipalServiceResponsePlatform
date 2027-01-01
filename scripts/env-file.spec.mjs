import assert from 'node:assert/strict';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { completeEnv, parseEnv } from './env-file.mjs';

const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const SECRETS = [...parseEnv(example)].filter(([, v]) => v === '<generate>').map(([name]) => name);
const old = 'POSTGRES_USER=msrp\nPOSTGRES_PASSWORD=p@ss/word\nPOSTGRES_PORT=6543\n# mine\nX=1';

test('AC-NFR-12: an existing file keeps every line and gets the missing variables', () => {
  const { text } = completeEnv(example, old);
  assert.ok(text.startsWith(`${old}\n`));
  const values = parseEnv(text);
  assert.deepEqual(
    [...parseEnv(example).keys()].filter((name) => !values.has(name)),
    [],
  );
  assert.equal(
    values.get('IDENTITY_DATABASE_URL'),
    'postgres://msrp:p%40ss%2Fword@localhost:6543/identity',
  );
});

test('AC-NFR-12: a complete file is not changed', () => {
  const { text } = completeEnv(example, '');
  assert.deepEqual(completeEnv(example, text), { text, added: 0 });
});

test('AC-NFR-12: secrets differ between installations and none is in the example', () => {
  const [one, two] = [1, 2].map(() => parseEnv(completeEnv(example, '').text));
  assert.ok(SECRETS.length >= 8);
  for (const name of SECRETS) {
    assert.ok(one.get(name).length >= 32, name);
    assert.notEqual(one.get(name), two.get(name), name);
  }
});

test('stage3-new-city-catalog AC-01 (the file only) D-01: an installation gets the credential for the cities that are not open', () => {
  assert.ok(
    example.includes(
      'GEO_COMPLAINT_TOKEN=<generate>\n' +
        '# For catalog-service: cities that have a map and are not open yet, with their districts.\n' +
        'GEO_CATALOG_TOKEN=<generate>\n',
    ),
  );
  const before = completeEnv(example, '').text.replace(/^GEO_CATALOG_TOKEN=.*\n/m, '');
  const values = parseEnv(completeEnv(example, before).text);
  const geo = [...values].filter(([name]) => /^GEO_\w+_TOKEN$/.test(name)).map(([, it]) => it);
  assert.equal(geo.length, 5);
  assert.equal(new Set(geo).size, 5);
});

test('the generated public key belongs to the private key', () => {
  const values = parseEnv(completeEnv(example, '').text);
  const der = Buffer.from(values.get('ASSERTION_PRIVATE_KEY'), 'base64');
  const derived = createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }));
  const publicDer = derived.export({ format: 'der', type: 'spki' }).toString('base64');
  assert.equal(values.get('ASSERTION_PUBLIC_KEY'), publicDer);
});

test('half of a key pair is an error, not a silent replacement', () => {
  assert.throws(() => completeEnv(example, `${old}\nASSERTION_PUBLIC_KEY=abc`), /without/);
});

test('AC-NFR-12: quotes around an existing value are not part of it', () => {
  const quoted = 'POSTGRES_USER=\'msrp\'\nPOSTGRES_PASSWORD="p@ss"\nPOSTGRES_PORT=6543';
  const values = parseEnv(completeEnv(example, quoted).text);
  assert.equal(
    values.get('IDENTITY_DATABASE_URL'),
    'postgres://msrp:p%40ss@localhost:6543/identity',
  );
});

test('AC-NFR-12: Windows line endings and comments do not hide existing values', () => {
  const windows =
    'POSTGRES_USER=msrp\r\nPOSTGRES_PASSWORD="p@ss" # local\r\nPOSTGRES_PORT=6543\r\n';
  const values = parseEnv(completeEnv(example, windows).text);
  assert.equal(
    values.get('IDENTITY_DATABASE_URL'),
    'postgres://msrp:p%40ss@localhost:6543/identity',
  );
});

test('stage1-catalog AC-30: an older installation gets everything catalog-service needs', () => {
  const values = parseEnv(completeEnv(example, old).text);
  assert.equal(
    values.get('CATALOG_DATABASE_URL'),
    'postgres://msrp:p%40ss%2Fword@localhost:6543/catalog',
  );
  assert.equal(values.get('CATALOG_SERVICE_PORT'), '3005');
  assert.equal(values.get('CATALOG_SERVICE_URL'), 'http://localhost:3005');
  const tokens = ['CATALOG_GATEWAY_TOKEN', 'CATALOG_IDENTITY_TOKEN'];
  for (const name of tokens) assert.ok(SECRETS.includes(name), name);
  assert.notEqual(...tokens.map((name) => values.get(name)));
});

test('stage1-media AC-63 DF-16: an older installation gets everything media-service needs', () => {
  const values = parseEnv(completeEnv(example, `${old}\nS3_ENDPOINT=http://localhost:9100`).text);
  assert.equal(
    values.get('MEDIA_DATABASE_URL'),
    'postgres://msrp:p%40ss%2Fword@localhost:6543/media',
  );
  assert.equal(values.get('MEDIA_SERVICE_PORT'), '3006');
  assert.equal(values.get('MEDIA_SERVICE_URL'), 'http://localhost:3006');
  assert.equal(values.get('S3_PUBLIC_ENDPOINT'), 'http://localhost:9100');
  const buckets = ['MEDIA_UPLOAD_BUCKET', 'MEDIA_BUCKET', 'TILES_BUCKET'];
  assert.equal(new Set(buckets.map((name) => values.get(name))).size, 3);
  const tokens = ['CATALOG_MEDIA_TOKEN', 'MEDIA_GATEWAY_TOKEN', 'MEDIA_COMPLAINT_TOKEN'];
  for (const name of tokens) assert.ok(SECRETS.includes(name), name);
  assert.equal(new Set(tokens.map((name) => values.get(name))).size, 3);
});

test('stage1-queue AC-46: an older installation gets the credential for the names of staff', () => {
  const values = parseEnv(completeEnv(example, old).text);
  assert.equal(values.get('IDENTITY_SERVICE_URL'), 'http://localhost:3003');
  const tokens = ['GATEWAY', 'NOTIFICATION', 'COMPLAINT'].map((name) => `IDENTITY_${name}_TOKEN`);
  for (const name of tokens) assert.ok(SECRETS.includes(name), name);
  assert.equal(new Set(tokens.map((name) => values.get(name))).size, 3);
});

test('stage1-complaints AC-56: an older installation gets everything complaint-service needs', () => {
  const values = parseEnv(completeEnv(example, old).text);
  assert.equal(
    values.get('COMPLAINT_DATABASE_URL'),
    'postgres://msrp:p%40ss%2Fword@localhost:6543/complaint',
  );
  assert.equal(values.get('COMPLAINT_SERVICE_PORT'), '3007');
  assert.equal(values.get('COMPLAINT_SERVICE_URL'), 'http://localhost:3007');
  assert.equal(values.get('COMPLAINT_RECOVERY_SECONDS'), '30');
  assert.equal(values.get('COMPLAINT_RECOVERY_AFTER_SECONDS'), '120');
  assert.equal(values.get('COMPLAINT_CITY_SYNC_SECONDS'), '60');
  // stage2-facts 5.6, instead of the 300 of stage1-deadline 5.3
  assert.equal(values.get('COMPLAINT_OVERDUE_SECONDS'), '60');
  // Only for tests: a service that could change its own time must not be configured by default.
  assert.equal(values.has('COMPLAINT_TEST_CLOCK_PORT'), false);
  const tokens = ['CATALOG_COMPLAINT_TOKEN', 'COMPLAINT_GATEWAY_TOKEN', 'MEDIA_COMPLAINT_TOKEN'];
  // stage1-emails 5.5: equal ones would stop complaint-service at its start.
  tokens.push('COMPLAINT_NOTIFICATION_TOKEN');
  for (const name of tokens) assert.ok(SECRETS.includes(name), name);
  assert.equal(new Set(tokens.map((name) => values.get(name))).size, 4);
});

test('stage1-admin-categories AC-01 D-22: an older installation gets what the panel needs', () => {
  const origins = 'ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174';
  const { text } = completeEnv(example, `${old}\n${origins}`);
  // The line stays as it is: the gateway adds the origin of the panel itself.
  assert.ok(text.includes(`\n${origins}\n`));
  const values = parseEnv(text);
  assert.equal(values.get('ADMIN_PANEL_URL'), 'http://localhost:5175');
  assert.equal(values.get('VITE_SERVICE_PORTAL_URL'), 'http://localhost:5174');
  assert.ok(SECRETS.includes('COMPLAINT_CATALOG_TOKEN'));
  // Equal ones would stop complaint-service at its start.
  const tokens = ['GATEWAY', 'NOTIFICATION', 'CATALOG'].map((name) => `COMPLAINT_${name}_TOKEN`);
  assert.equal(new Set(tokens.map((name) => values.get(name))).size, 3);
});

test('stage2-facts AC-09 (settings only): an older installation gets everything analytics-service needs', () => {
  const { text } = completeEnv(example, `${old}\nCOMPLAINT_OVERDUE_SECONDS=300`);
  // A line that is there never changes. The service itself uses 240 then.
  assert.equal(
    text.match(/^COMPLAINT_OVERDUE_SECONDS=.*$/gm)?.join(),
    'COMPLAINT_OVERDUE_SECONDS=300',
  );
  const values = parseEnv(text);
  assert.equal(
    values.get('ANALYTICS_DATABASE_URL'),
    'postgres://msrp:p%40ss%2Fword@localhost:6543/analytics',
  );
  assert.equal(values.get('ANALYTICS_SERVICE_PORT'), '3008');
  assert.ok(SECRETS.includes('COMPLAINT_ANALYTICS_TOKEN'));
  // Equal ones would stop complaint-service at its start.
  const callers = ['GATEWAY', 'NOTIFICATION', 'CATALOG', 'ANALYTICS', 'GEO'];
  const tokens = callers.map((name) => values.get(`COMPLAINT_${name}_TOKEN`));
  assert.equal(new Set(tokens).size, 5);
});

test('stage3-map-publish AC-01 AC-NFR-01 (env file only) ADM-01: an older installation can publish a map from the panel', () => {
  const values = parseEnv(
    completeEnv(example, `${old}\nS3_ACCESS_KEY=key\nS3_SECRET_KEY=secret`).text,
  );
  assert.ok(SECRETS.includes('COMPLAINT_GEO_TOKEN'));
  // In development it is the key that is there.
  assert.equal(values.get('MAP_S3_ACCESS_KEY'), 'key');
  assert.equal(values.get('MAP_S3_SECRET_KEY'), 'secret');
});

test('stage2-city-statistics spec 5.3: an older installation gets what the gateway needs for statistics', () => {
  const values = parseEnv(completeEnv(example, `${old}\nANALYTICS_SERVICE_PORT=3008`).text);
  assert.equal(values.get('ANALYTICS_SERVICE_URL'), 'http://localhost:3008');
  assert.ok(SECRETS.includes('ANALYTICS_GATEWAY_TOKEN'));
  assert.notEqual(values.get('ANALYTICS_GATEWAY_TOKEN'), values.get('COMPLAINT_ANALYTICS_TOKEN'));
});

test('stage2-statistics-breakdown AC-07 (env file only): an older installation gets the new credential and keeps the rest', () => {
  const complete = completeEnv(example, '').text;
  const older = complete.replace(/^CATALOG_ANALYTICS_TOKEN=.*\n/m, '');
  assert.notEqual(older, complete);
  const { text, added } = completeEnv(example, older);
  assert.equal(added, 1);
  assert.ok(text.startsWith(older));
  const [before, after] = [older, text].map(parseEnv);
  assert.deepEqual(
    [...after].filter(([name]) => name !== 'CATALOG_ANALYTICS_TOKEN'),
    [...before],
  );
  // Equal ones would stop catalog-service, and analytics-service, at the start.
  const callers = ['GATEWAY', 'IDENTITY', 'MEDIA', 'COMPLAINT', 'ANALYTICS'];
  const tokens = callers.map((name) => after.get(`CATALOG_${name}_TOKEN`));
  assert.equal(new Set(tokens).size, 5);
  assert.ok(tokens.at(-1).length >= 32);
});

test('stage2-threshold-email AC-10 (env file only): an older installation gets the credential of the emails and keeps the rest', () => {
  const name = 'CATALOG_NOTIFICATION_TOKEN';
  const complete = completeEnv(example, '').text;
  const older = complete.replace(new RegExp(`^${name}=.*\\n`, 'm'), '');
  assert.notEqual(older, complete);
  const { text, added } = completeEnv(example, older);
  assert.equal(added, 1);
  assert.ok(text.startsWith(older));
  const [before, after] = [older, text].map(parseEnv);
  assert.deepEqual(
    [...after].filter(([key]) => key !== name),
    [...before],
  );
  assert.ok(SECRETS.includes(name));
  // Equal ones would stop catalog-service at its start.
  const callers = ['GATEWAY', 'IDENTITY', 'MEDIA', 'COMPLAINT', 'ANALYTICS', 'NOTIFICATION'];
  const tokens = callers.map((caller) => after.get(`CATALOG_${caller}_TOKEN`));
  assert.equal(new Set(tokens).size, 6);
  assert.ok(tokens.at(-1).length >= 32);
});

test('stage3-disabled-city AC-NFR-01 (env file only) E-09: an older installation gets three credentials for the cities and keeps the rest', () => {
  const names = ['ANALYTICS', 'IDENTITY', 'COMPLAINT'].map((caller) => `GEO_${caller}_TOKEN`);
  const complete = completeEnv(example, '').text;
  const older = complete.replace(/^GEO_(ANALYTICS|IDENTITY|COMPLAINT)_TOKEN=.*\n/gm, '');
  assert.notEqual(older, complete);
  const { text, added } = completeEnv(example, older);
  assert.equal(added, 3);
  assert.ok(text.startsWith(older));
  const [before, after] = [older, text].map(parseEnv);
  assert.deepEqual(
    [...after].filter(([name]) => !names.includes(name)),
    [...before],
  );
  for (const name of names) assert.ok(SECRETS.includes(name), name);
  // Equal ones would stop the services at their start.
  const tokens = [...after].filter(([name]) => name.endsWith('_TOKEN')).map(([, value]) => value);
  assert.equal(new Set(tokens).size, tokens.length);
  for (const name of names) assert.ok(after.get(name).length >= 32, name);
});
