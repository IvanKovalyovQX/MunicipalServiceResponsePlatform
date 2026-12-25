import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { removeFolder } from './work-folder.ts';

let base: string;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'msrp-folder-'));
});
afterEach(() => {
  if (existsSync(join(base, 'kept'))) chmodSync(join(base, 'kept'), 0o700);
  rmSync(base, { recursive: true, force: true });
});

test('AC-39 PRV-05: folders that a decoder has locked are removed with their files', async () => {
  const inner = join(base, 'job', 'out', 'locked', 'inner');
  mkdirSync(inner, { recursive: true });
  writeFileSync(join(inner, 'file'), 'original');
  for (const folder of [inner, join(inner, '..'), join(base, 'job', 'out')]) chmodSync(folder, 0);
  await removeFolder(join(base, 'job'));
  expect(existsSync(join(base, 'job'))).toBe(false);
});

test('D-04: a link in the folder is removed, and what it leads to is not touched', async () => {
  const kept = join(base, 'kept');
  mkdirSync(kept);
  writeFileSync(join(kept, 'file'), 'of the host');
  chmodSync(kept, 0o500);
  mkdirSync(join(base, 'job', 'locked'), { recursive: true });
  symlinkSync(kept, join(base, 'job', 'locked', 'link'));
  chmodSync(join(base, 'job', 'locked'), 0);
  await removeFolder(join(base, 'job'));
  expect(existsSync(join(base, 'job'))).toBe(false);
  expect(existsSync(join(kept, 'file'))).toBe(true);
});

test('a folder that is not there is no error', async () => {
  await expect(removeFolder(join(base, 'nothing'))).resolves.toBeUndefined();
});
