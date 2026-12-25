import { mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { isOverLimit, MAX_OUTPUT_BYTES, MAX_OUTPUT_FILES } from './output-limit.ts';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'msrp-output-'));
});
afterEach(() => rmSync(folder, { recursive: true }));
const file = (name: string, size = 1) => {
  writeFileSync(join(folder, name), '');
  truncateSync(join(folder, name), size);
};

test('D-04: the output of an ordinary job is within the limit', async () => {
  file('file.mp4', MAX_OUTPUT_BYTES - 1);
  file('preview.jpg');
  expect(await isOverLimit(folder)).toBe(false);
});

test.each<[string, () => void]>([
  ['too many files', () => Array.from({ length: MAX_OUTPUT_FILES + 1 }, (_, i) => file(`${i}`))],
  [
    'too many bytes in several files',
    () => {
      file('a', MAX_OUTPUT_BYTES / 2 + 1);
      file('b', MAX_OUTPUT_BYTES / 2);
    },
  ],
  ['a folder, which could hide more', () => mkdirSync(join(folder, 'more'))],
  ['a link', () => symlinkSync('/etc/hosts', join(folder, 'link'))],
])('D-04: %s', async (_name, make) => {
  make();
  expect(await isOverLimit(folder)).toBe(true);
});
