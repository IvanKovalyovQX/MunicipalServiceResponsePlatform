import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { isCutOff } from './cut-off.ts';

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'msrp-cut-'));
});
afterAll(() => rmSync(folder, { recursive: true }));

const box = (type: string, length: number, data = Math.max(0, length - 8)) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(length);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, Buffer.alloc(data)]);
};
const long = (type: string, length: number, data: number) => {
  const head = Buffer.alloc(16);
  head.writeUInt32BE(1);
  head.write(type, 4, 'latin1');
  head.writeBigUInt64BE(BigInt(length), 8);
  return Buffer.concat([head, Buffer.alloc(data)]);
};
const start = [box('ftyp', 24), box('meta', 100)];

test.each<[string, Buffer[], boolean]>([
  ['a whole file', [...start, box('mdat', 500)], false],
  ['data that ends one byte early', [...start, box('mdat', 500, 491)], true],
  ['an index that ends early', [box('ftyp', 24), box('meta', 100, 50)], true],
  ['a long length that fits', [...start, long('mdat', 516, 500)], false],
  ['a long length that does not', [...start, long('mdat', 517, 500)], true],
  ['data that goes on to the end', [...start, box('mdat', 0, 30)], false],
  [
    'data of the phone after the picture',
    [...start, box('mdat', 500), Buffer.from('SEFTxyz!abc')],
    false,
  ],
  ['a box that is too short to be one', [...start, box('free', 3, 9)], false],
  ['a JPEG', [Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70])], false],
  ['nothing', [], false],
])('AC-29 CMP-04: %s, cut off: %s', async (_name, parts, expected) => {
  const path = join(folder, 'file');
  writeFileSync(path, Buffer.concat(parts));
  expect(await isCutOff(path)).toBe(expected);
});
