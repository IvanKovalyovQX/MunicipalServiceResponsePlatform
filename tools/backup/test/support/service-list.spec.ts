import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { folderNameOf, serviceFoldersIn, servicesOf } from './service-list.ts';
import { SERVICES } from './services.ts';
import { startServices } from './stack-system.ts';

const all = SERVICES.map(folderNameOf);
const without = (...names: string[]) => all.filter((it) => !names.includes(it));

test('stage2-rollback AC-04 TESTING 9: an older copy starts without the service that it does not have', () => {
  expect(servicesOf(all, true)).toEqual({ present: SERVICES, missing: [] });
  const { present, missing } = servicesOf(without('analytics-service'), false);
  expect(missing).toEqual(['analytics']);
  expect(present).toEqual([
    ...['geo', 'catalog', 'identity', 'media', 'complaint', 'notification', 'gateway'],
  ]);
});

test('stage2-rollback AC-04: a copy that lacks another service is refused, and so is this one without any', () => {
  expect(() => servicesOf(without('analytics-service'), true)).toThrow('no analytics-service');
  expect(() => servicesOf(without('media-service'), false)).toThrow('no media-service');
  expect(() => servicesOf(without('analytics-service', 'api-gateway'), false)).toThrow(
    /no api-gateway$/,
  );
  expect(() => servicesOf([], false)).toThrow('no geo-service');
});

test('stage2-rollback AC-04: a folder that a checkout has left with packages only is no service', async () => {
  const code = await mkdtemp(join(tmpdir(), 'service-list-'));
  try {
    await mkdir(join(code, 'services/analytics-service/node_modules/pg'), { recursive: true });
    await writeFile(join(code, 'services/analytics-service/node_modules/pg/package.json'), '{}');
    await mkdir(join(code, 'services/geo-service'));
    await writeFile(join(code, 'services/geo-service/package.json'), '{}');
    expect(await serviceFoldersIn(code)).toEqual(['geo-service']);
    expect(await serviceFoldersIn(join(code, 'nothing'))).toEqual([]);
  } finally {
    await rm(code, { recursive: true, force: true });
  }
});

test('stage2-rollback AC-04: a wrong copy is refused before a running service is stopped', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'service-list-'));
  try {
    await mkdir(join(folder, 'services/geo-service'), { recursive: true });
    await writeFile(join(folder, 'services/geo-service/package.json'), '{}');
    await writeFile(join(folder, '.env'), 'BACKUP_POSTGRES_CONTAINER=msrp-bktest-one-pg\n');
    // Stopping empties this file. No process has this number.
    await writeFile(join(folder, 'pids'), '99999999');
    await expect(startServices('one', folder, folder)).rejects.toThrow('The copy has no');
    expect(await readFile(join(folder, 'pids'), 'utf8')).toBe('99999999');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
