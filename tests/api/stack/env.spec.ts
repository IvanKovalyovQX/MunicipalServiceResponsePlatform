import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { stackEnv } from './env.ts';

const example = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
const lines = example.split('\n').filter((line) => /^[A-Z_]+=/.test(line));
const development = new Map(
  lines.map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
);
/** Shared by design: test databases of other suites, and object storage with separate names. */
const isStackSetting = (name: string) =>
  /(_DATABASE_URL|_SERVICE_URL|_SERVICE_PORT|GATEWAY_PORT)$/.test(name) && !/_TEST_/.test(name);

void test('stage1-catalog AC-32 DF-16: no database, address or port of development is used', () => {
  for (const [name, value] of development) {
    if (
      /^(GEO|IDENTITY|NOTIFICATION|CATALOG)_DATABASE_URL$|^RABBITMQ_URL$|^REDIS_URL$/.test(name)
    ) {
      process.env[name] = value.replaceAll(/\$\{?\w+\}?/g, 'x').replace(/@.*?\//, '@localhost/');
    }
  }
  const stack: Record<string, string> = stackEnv();
  const names = [...development.keys()].filter(isStackSetting);
  assert.ok(names.includes('CATALOG_DATABASE_URL') && names.length >= 12, names.join());
  for (const name of names) {
    assert.ok(stack[name], `${name} is not set for the stack`);
    assert.notEqual(stack[name], development.get(name), name);
    if (name.endsWith('_DATABASE_URL')) assert.match(stack[name], /_api$/, name);
  }
});
