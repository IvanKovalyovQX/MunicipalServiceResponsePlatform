import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { MAX_RESULT_BYTES, openResult } from './result-file.ts';

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'msrp-result-'));
  writeFileSync(join(folder, 'secret'), 'of the host');
  symlinkSync(join(folder, 'secret'), join(folder, 'link'));
  symlinkSync(join(folder, 'nothing'), join(folder, 'dangling'));
  mkdirSync(join(folder, 'folder'));
  execFileSync('mkfifo', [join(folder, 'pipe')]);
  writeFileSync(join(folder, 'huge'), '');
  truncateSync(join(folder, 'huge'), MAX_RESULT_BYTES + 1);
  writeFileSync(join(folder, 'empty'), '');
});
afterAll(() => rmSync(folder, { recursive: true }));

test('AC-35 D-04: an ordinary file is opened with its size', async () => {
  const { handle, size } = await openResult(join(folder, 'secret'));
  expect(size).toBe(11);
  expect((await handle.readFile()).toString()).toBe('of the host');
  await handle.close();
});

test.each(['link', 'dangling', 'folder', 'pipe', 'huge', 'empty', 'missing'])(
  'AC-35 D-04: what a decoder left as %s is refused, without waiting',
  async (name) => {
    await expect(openResult(join(folder, name))).rejects.toThrow();
  },
);
