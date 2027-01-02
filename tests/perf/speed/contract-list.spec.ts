import { TOKENS } from 'backup/test/support/system-env.ts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { checkContract, checkDocker, databaseSettings, REPOSITORY } from './checks.ts';
import { compareWithContract, NOT_READS, READS } from './reads.ts';

const contract = Object.fromEntries(
  [...READS.map(({ path }) => path), ...NOT_READS].map((it) => [it, { get: {} }]),
);

test('stage1-speed AC-04 the list has every public GET of the contract', async () => {
  expect(await checkContract()).toEqual([]);
  expect(NOT_READS).toEqual([
    ...['/auth/google', '/auth/google/callback'],
    '/admin/cities/{cityId}/map-update/{updateId}/effects',
    '/admin/cities/{cityId}/boundary-draft/changes',
    '/admin/cities/{cityId}/boundary-draft/publication',
  ]);
});

test('stage1-speed AC-04 an added or removed public GET is named', () => {
  expect(compareWithContract(contract)).toEqual([]);
  const added = { ...contract, '/cities/{cityId}/holidays': { get: {} }, '/x': { post: {} } };
  expect(compareWithContract(added)).toEqual(['GET /cities/{cityId}/holidays: nobody measures it']);
  const { '/me': _me, ...rest } = contract;
  expect(_me).toBeDefined();
  expect(compareWithContract(rest)).toEqual(['GET /me: not in the contract']);
});

test('stage1-speed the database gets the settings of the compose file', async () => {
  const settings = await databaseSettings();
  for (const name of ['shared_buffers', 'work_mem', 'max_wal_size']) {
    expect(settings.some((it) => it.startsWith(`${name}=`))).toBe(true);
  }
});

test('stage2-speed the disposable system has every credential between the services', async () => {
  const example = await readFile(join(REPOSITORY, '.env.example'), 'utf8');
  const wanted = [...example.matchAll(/^(\w+)_TOKEN=/gm)].map(([, name]) => name);
  expect(wanted.length).toBeGreaterThan(10);
  expect([...TOKENS].sort()).toEqual(wanted.sort());
});

test('stage1-speed AC-06 another running system, a missing image or a full disk stops the run', async () => {
  const calls: string[] = [];
  const docker =
    (change: { ps?: string; missing?: string; free?: string } = {}) =>
    (...args: string[]) => {
      calls.push(args[0] ?? '');
      if (args[0] === 'ps') return Promise.resolve(change.ps ?? 'msrp-postgres-1');
      if (args[0] === 'image') {
        return args.at(-1) === change.missing ? Promise.reject(new Error()) : Promise.resolve('id');
      }
      return Promise.resolve(
        `Filesystem 1024-blocks Used Available\n/ 9 1 ${change.free ?? '9999999'} 1% /`,
      );
    };
  expect(await checkDocker(docker())).toEqual([]);
  for (const name of ['msrp-bktest-other-pg', 'msrp-test-clamav-0a']) {
    calls.length = 0;
    expect(await checkDocker(docker({ ps: `msrp-redis-1\n${name}` }))).toEqual([
      `another disposable system is running: ${name}`,
    ]);
    expect(calls).toEqual(['ps']);
  }
  calls.length = 0;
  expect((await checkDocker(docker({ missing: 'msrp-tippecanoe' })))[0]).toMatch(
    /msrp-tippecanoe is missing/,
  );
  expect(calls).not.toContain('run');
  expect(await checkDocker(docker({ free: '100' }))).toHaveLength(1);
});
