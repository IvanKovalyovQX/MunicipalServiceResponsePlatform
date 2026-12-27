import { spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bk-start-'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

/** Where tsx finds the compiler that it starts as a program. */
function compiler(): string {
  const tsx = createRequire(createRequire(import.meta.url).resolve('tsx/package.json'));
  const platform = `@esbuild/${process.platform}-${process.arch}/bin/esbuild`;
  return createRequire(tsx.resolve('esbuild')).resolve(platform);
}

test('AC-NFR-01: on a computer without a cache, the compiler of the tool gets no key, password or address', async () => {
  const record = join(folder, 'environment');
  const program = join(folder, 'esbuild');
  await writeFile(program, `#!/bin/sh\nenv >> '${record}'\nexec '${compiler()}' "$@"`);
  await chmod(program, 0o755);
  for (const name of ['home', 'tmp']) await mkdir(join(folder, name));
  const secrets = {
    // Not a key, so the command ends before it opens or reaches anything.
    BACKUP_KEY: 'canary-1',
    TOTP_ENCRYPTION_KEY: 'canary-2',
    S3_SECRET_KEY: 'canary-3',
    RABBITMQ_URL: 'amqp://user:canary-4@127.0.0.1:1/x',
    GEO_DATABASE_URL: 'postgres://user:canary-5@127.0.0.1:1/x',
  };
  const { status, stdout } = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('../bin.mjs', import.meta.url)), 'check'],
    {
      encoding: 'utf8',
      env: {
        ...{ PATH: process.env.PATH, HOME: join(folder, 'home'), TMPDIR: join(folder, 'tmp') },
        ...{ ESBUILD_BINARY_PATH: program, ...secrets },
      },
    },
  );
  // The tool itself still gets them.
  expect(stdout).toContain('BACKUP_KEY must be 32 random bytes in base64');
  expect(status).toBe(2);
  const environment = await readFile(record, 'utf8');
  expect(environment).toContain('PATH=');
  expect(environment).not.toContain('canary');
});
