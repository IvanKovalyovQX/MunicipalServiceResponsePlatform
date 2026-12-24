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
