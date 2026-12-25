import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const scriptsOf = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8')).scripts ?? {};

test('AC-56: `pnpm dev` has room for every application and service', () => {
  const started = ['apps', 'services', 'packages', 'tools'].flatMap((group) =>
    readdirSync(new URL(`${group}/`, root))
      .map((name) => `${group}/${name}/package.json`)
      .filter((path) => existsSync(new URL(path, root)) && scriptsOf(path).dev),
  );
  assert.ok(started.includes('services/complaint-service/package.json'));
  // Turborepo refuses to start unless there is room for one more than runs all the time.
  const limit = Number(/--concurrency=(\d+)/.exec(scriptsOf('package.json').dev)?.[1] ?? 10);
  assert.ok(limit > started.length, `${started.length} started, limit ${limit}`);
});
