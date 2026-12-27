import { expect, test } from 'vitest';
import { DATABASES, type Database } from './databases.ts';
import {
  isSameObject,
  parseCheckRecord,
  parseManifest,
  type DatabaseEntry,
  type FileEntry,
  type Manifest,
} from './manifest.ts';

const SET = '20261227T101500Z';
const NOW = '2026-12-27T10:15:00.000Z';
const HASH = 'a'.repeat(64);
const sealed = { size: 10, sha256: HASH, storedSize: 70, storedSha256: HASH };
const entry = (name: Database): DatabaseEntry => ({
  ...sealed,
  ...{ dump: `${name}.dump.enc`, takenAt: NOW, serverVersion: '18.1', extensions: {} },
  ...{ migrations: [{ hash: 'm', createdAt: '1' }], rows: { 'public.t': 1 }, sequences: {} },
});
const FILE: FileEntry = {
  ...sealed,
  ...{ bucket: 'media', key: 'id/1/file', tag: '"t"', storedName: `${'0'.repeat(32)}.enc` },
};
const manifest = (over: object = {}): Manifest => ({
  ...{ version: 1, set: SET, startedAt: NOW, finishedAt: NOW, git: null },
  databases: Object.fromEntries(
    DATABASES.map((name) => [name, entry(name)]),
  ) as Manifest['databases'],
  ...{ files: [FILE], removed: [], missing: [], buckets: { media: 'media', tiles: 'tiles' } },
  ...{ backupKeyId: 'k', totpKeyId: '1', deletedAccounts: { count: 0, latest: null } },
  ...over,
});
const parse = (value: unknown, set = SET) => parseManifest(JSON.stringify(value), set);
const without = (field: string) => ({ ...manifest(), [field]: undefined });

test('AC-04 NFR-07: a manifest of this format opens unchanged', () => {
  expect(parse(manifest())).toEqual(manifest());
});

test.each([
  ['another version', manifest({ version: 2 })],
  ['another set', manifest({ set: '20261227T101501Z' })],
  ['no databases', without('databases')],
  ['a missing database', manifest({ databases: { geo: entry('geo') } })],
  ['no files', without('files')],
  ['no missing list', without('missing')],
  ['no buckets', without('buckets')],
  ['a negative size', manifest({ files: [{ ...FILE, storedSize: -1 }] })],
  ['a short checksum', manifest({ files: [{ ...FILE, sha256: 'abc' }] })],
  [
    'no migrations',
    manifest({ databases: { ...manifest().databases, geo: { ...entry('geo'), migrations: [] } } }),
  ],
  ['not an object', [1]],
])('AC-04 NFR-07: a manifest with %s is refused', (_, value) => {
  expect(parse(value)).toBeNull();
});

test('AC-04 NFR-07: text that is not JSON is refused', () => {
  expect(parseManifest('{', SET)).toBeNull();
});

test.each(['../x.enc', '/etc/passwd', `../${'0'.repeat(32)}.enc`, `${'0'.repeat(32)}.enc/..`, ''])(
  'AC-04 NFR-07: a name that leaves the backup folder is refused: %j',
  (name) => {
    expect(parse(manifest({ files: [{ ...FILE, storedName: name }] }))).toBeNull();
    const geo = { ...entry('geo'), dump: name };
    expect(parse(manifest({ databases: { ...manifest().databases, geo } }))).toBeNull();
  },
);

test.each([
  ['name', { key: 'id/2/file' }],
  ['bucket', { bucket: 'tiles' }],
  ['size', { size: 11 }],
  ['tag', { tag: '"u"' }],
])('AC-01 NFR-07: a stored file is not reused for an object with another %s', (_, over) => {
  const object = { bucket: 'media', key: 'id/1/file', size: 10, tag: '"t"' };
  expect(isSameObject(FILE, object)).toBe(true);
  expect(isSameObject(FILE, { ...object, ...over })).toBe(false);
});

test('AC-08 NFR-07: removed and missing files are kept apart', () => {
  const [removed, missing] = [[{ bucket: 'media', key: 'r' }], [{ bucket: 'media', key: 'm' }]];
  expect(parse(manifest({ removed, missing }))).toMatchObject({ removed, missing });
});

test('AC-09 NFR-07: the record of a check counts only for its own set and format', () => {
  const record = {
    ...{ version: 1, set: SET, checkedAt: NOW, durationMs: 1, ageMs: 1, totpKeyFingerprint: null },
  };
  expect(parseCheckRecord(JSON.stringify(record), SET)).toEqual(record);
  expect(parseCheckRecord(JSON.stringify(record), '20261227T101501Z')).toBeNull();
  expect(parseCheckRecord(JSON.stringify({ ...record, version: 2 }), SET)).toBeNull();
  expect(parseCheckRecord('{}', SET)).toBeNull();
});
