import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import {
  BackupKey,
  CryptoError,
  decrypt,
  encrypt,
  HEADER_BYTES,
  readHeader,
  ROLES,
} from './crypto.ts';

const key = new BackupKey(randomBytes(32));
const ROLE = ROLES.dump('20261227T101500Z', 'geo');

// eslint-disable-next-line @typescript-eslint/require-await -- the functions take any async source
async function* inChunks(bytes: Buffer, size: number): AsyncGenerator<Buffer> {
  for (let at = 0; at < bytes.length; at += size) yield bytes.subarray(at, at + size);
}
async function collect(source: AsyncIterable<Buffer>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of source) chunks.push(chunk);
  return Buffer.concat(chunks);
}
const seal = (plain: Buffer, role = ROLE, by = key) =>
  collect(encrypt(inChunks(plain, 1000), by, role));
const open = (sealed: Buffer, { role = ROLE, by = key, size = 777 } = {}) =>
  collect(decrypt(inChunks(sealed, size), by, role));
const problemOf = (work: Promise<unknown>) =>
  work.then(
    () => 'OPENED',
    (error: unknown) => (error instanceof CryptoError ? error.problem : String(error)),
  );

test('AC-04 NFR-07: the header holds magic, version, key ID, salt and nonce', async () => {
  const sealed = await seal(Buffer.from('text'));
  expect(HEADER_BYTES).toBe(44);
  expect(sealed.subarray(0, 7).toString()).toBe('MSRPBAK');
  expect(sealed[7]).toBe(1);
  const { keyId, salt, nonce } = readHeader(sealed);
  expect(keyId).toBe(key.id);
  expect([salt.length, nonce.length]).toEqual([16, 12]);
  expect(sealed).toHaveLength(44 + 4 + 16);
});

test.each([
  ['magic', 0],
  ['version', 7],
])('AC-04 NFR-07: an unknown %s is refused', async (_, at) => {
  const sealed = await seal(Buffer.from('text'));
  expect(await problemOf(open(sealed))).toBe('OPENED');
  sealed[at] = 9;
  expect(await problemOf(open(sealed))).toBe('FORMAT');
});

test('AC-04 NFR-07: another key names the key ID that is needed', async () => {
  const sealed = await seal(Buffer.from('text'));
  const other = new BackupKey(randomBytes(32));
  expect(other.id).not.toBe(key.id);
  await expect(open(sealed, { by: other })).rejects.toMatchObject({
    ...{ problem: 'KEY', neededKeyId: key.id },
  });
});

test.each([0, 1, 16, 999, 1000, 5_000])(
  'AC-04 NFR-07: a stream of %i bytes opens again, whatever the chunks',
  async (length) => {
    const plain = randomBytes(length);
    const sealed = await seal(plain);
    for (const size of [1, 15, 44, 61, 100_000]) {
      expect((await open(sealed, { size })).equals(plain), `chunks of ${size}`).toBe(true);
    }
  },
);

test('AC-04 NFR-07: one changed bit anywhere fails', async () => {
  const plain = randomBytes(40);
  const sealed = await seal(plain);
  expect((await open(sealed)).equals(plain)).toBe(true);
  for (let at = 0; at < sealed.length; at++) {
    const changed = Buffer.from(sealed);
    changed[at] = (changed[at] ?? 0) ^ 1;
    expect(await problemOf(open(changed)), `byte ${at}`).not.toBe('OPENED');
  }
});

test('AC-04 NFR-07: a cut file or a short tag fails', async () => {
  const sealed = await seal(randomBytes(100));
  for (const length of [0, 10, 44, 50, 60, sealed.length - 16, sealed.length - 1]) {
    const problem = await problemOf(open(sealed.subarray(0, length)));
    expect(problem, `${length} bytes`).toBe(length < 44 ? 'FORMAT' : 'DAMAGED');
  }
});

test('AC-04 NFR-07: a file does not open under the role of another set, database or stored name', async () => {
  const [set, other] = ['20261227T101500Z', '20261227T101501Z'];
  const pairs = [
    [ROLES.dump(set, 'geo'), ROLES.dump(set, 'media')],
    [ROLES.dump(set, 'geo'), ROLES.dump(other, 'geo')],
    [ROLES.manifest(set), ROLES.manifest(other)],
    [ROLES.manifest(set), ROLES.checked(set)],
    [ROLES.file('a.enc'), ROLES.file('b.enc')],
  ];
  for (const [own = '', foreign = ''] of pairs) {
    const sealed = await seal(Buffer.from('text'), own);
    expect(await problemOf(open(sealed, { role: own }))).toBe('OPENED');
    expect(await problemOf(open(sealed, { role: foreign })), foreign).toBe('DAMAGED');
  }
});

test('AC-NFR-01 NFR-07: two files of the same content have nothing in common', async () => {
  const plain = Buffer.alloc(200, 'a');
  const [one, two] = [await seal(plain), await seal(plain)];
  expect(readHeader(one).salt.equals(readHeader(two).salt)).toBe(false);
  expect(readHeader(one).nonce.equals(readHeader(two).nonce)).toBe(false);
  expect(one.subarray(44, 60).equals(two.subarray(44, 60))).toBe(false);
  expect(one.includes('aaaa')).toBe(false);
});

test('AC-NFR-02 NFR-07: a file above the limit of the cipher is refused, one at the limit is not', async () => {
  const collectWith = (length: number) =>
    problemOf(collect(encrypt(inChunks(Buffer.alloc(length), 10), key, ROLE, 100)));
  expect(await collectWith(100)).toBe('OPENED');
  expect(await collectWith(101)).toBe('TOO_LARGE');
});

test('AC-NFR-01 D-6: the key ID and the fingerprint of a secret show nothing of either', () => {
  const secret = 'the-2fa-key';
  expect(key.fingerprint(secret)).toBe(key.fingerprint(secret));
  expect(key.fingerprint(secret)).not.toBe(key.fingerprint('another'));
  expect(key.fingerprint(secret)).not.toContain(secret);
  expect(key.id).toMatch(/^[0-9a-f]{16}$/);
  expect(() => new BackupKey(randomBytes(16))).toThrow();
});
