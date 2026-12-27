import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { assertOwnTargets, Running } from './support/run.ts';

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bktest-'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const OWN = {
  ...{
    GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1:55001/geo',
    S3_ENDPOINT: 'http://127.0.0.1:55002',
  },
  BACKUP_POSTGRES_CONTAINER: 'msrp-bktest-1-pg',
};
test.each([
  ['the shared database port', { GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1:5432/geo' }],
  ['a database address without port', { GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1/geo' }],
  ['the shared storage port', { S3_ENDPOINT: 'http://127.0.0.1:9000' }],
  ['another host', { S3_ENDPOINT: 'http://storage.example:55002' }],
  ['a shared container', { BACKUP_POSTGRES_CONTAINER: 'msrp-postgres-1' }],
])('AC-NFR-01: these tests refuse %s before the tool starts', async (_, over) => {
  expect(() => assertOwnTargets(OWN)).not.toThrow();
  await expect(Running.start(folder, ['create'], { ...OWN, ...over }, new Set())).rejects.toThrow(
    'Refusing to use',
  );
});

test('AC-05: with no settings the tool exits 2 and connects to nothing', async () => {
  const running = await Running.start(folder, ['create'], {}, new Set());
  const { code, output } = await running.done;
  expect(output).toContain('is not set');
  expect(code).toBe(2);
  expect(await running.shim.calls()).toEqual([]);
});

test('AC-NFR-01: a call for a shared container is refused by the stand-in and noticed', async () => {
  const running = await Running.start(folder, ['create'], {}, new Set());
  await running.done;
  const { execFile } = await import('node:child_process');
  const code = await new Promise((resolve) =>
    execFile(join(running.shim.folder, 'docker'), ['exec', 'msrp-postgres-1', 'true'], (error) =>
      resolve(error?.code),
    ),
  );
  expect(code).toBe(97);
  expect(await running.shim.refused()).toContain('msrp-postgres-1');
});
