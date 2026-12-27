import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { ChildError, dockerInput } from '../src/adapters/docker.ts';

let folder: string;
const path = process.env.PATH;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bktest-'));
  // Reads a little and gives up, as pg_restore does when the server has no space left.
  const script =
    '#!/bin/sh\nhead -c 100000 >/dev/null\necho "No space left on device" >&2\nexit 1\n';
  await writeFile(join(folder, 'docker'), script);
  await chmod(join(folder, 'docker'), 0o755);
  process.env.PATH = `${folder}:${path}`;
});
afterAll(async () => {
  process.env.PATH = path;
  await rm(folder, { recursive: true, force: true });
});

// eslint-disable-next-line @typescript-eslint/require-await -- the function takes any async source
async function* megabytes(count: number): AsyncGenerator<Buffer> {
  for (let index = 0; index < count; index++) yield Buffer.alloc(1024 * 1024);
}

test.each([1, 40])(
  'AC-03 4.5: a program that ends before its %i MB are read is told by its own exit code',
  async (size) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const error: unknown = await dockerInput(
        ['x'],
        megabytes(size),
        new AbortController().signal,
      ).then(
        () => null,
        (reason: unknown) => reason,
      );
      expect(error).toBeInstanceOf(ChildError);
      expect(error).toMatchObject({ exitCode: 1, stderr: 'No space left on device\n' });
    }
  },
);
