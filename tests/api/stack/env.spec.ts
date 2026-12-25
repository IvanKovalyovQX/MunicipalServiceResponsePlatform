import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertSeparate, stackEnv } from './env.ts';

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
      /^(GEO|IDENTITY|NOTIFICATION|CATALOG|MEDIA|COMPLAINT)_DATABASE_URL$|^RABBITMQ_URL$|^REDIS_URL$/.test(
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
