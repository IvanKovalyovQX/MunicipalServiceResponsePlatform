import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ContainerTools } from './container-tools.ts';

let folder: string;
const at = (name: string) => join(folder, name);
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'msrp-docker-'));
  mkdirSync(at('job/out'), { recursive: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true });
});

/** A stand-in for the Docker client. The container is the file `running`; a tool ends with it. */
function dockerWhereRemoval(removal: string) {
  const script = `#!/bin/sh
cd '${folder}'
case "$1" in
  info) echo 4 ;;
  run) touch running ;;
  exec) while [ -e running ] && [ ! -e killed ]; do sleep 0.02; done; exit 137 ;;
  rm) [ -e running ] || exit 1; ${removal} ;;
esac
`;
  writeFileSync(at('docker'), script, { mode: 0o700 });
  vi.stubEnv('PATH', `${folder}:${process.env.PATH ?? ''}`);
}
const convert = (signal: AbortSignal) =>
  new ContainerTools({
    ...{ image: 'image', instance: 'test', timeoutSeconds: { PHOTO: 10, VIDEO: 10 } },
  }).use('PHOTO', at('job'), signal, (run) => run('tool'));

test('AC-35 AC-56: a job ends only after its container is gone, with two reasons to stop', async () => {
  // As in Docker: the tool dies at once, and a second removal is refused while one is under way.
  dockerWhereRemoval(
    '[ -e removing ] && exit 1; touch removing; sleep 0.3; touch killed; sleep 0.5; rm running',
  );
  mkdirSync(at('job/out/too-much'));
  const stopping = new AbortController();
  // The watcher looks after 0.5 s.
  setTimeout(() => stopping.abort(new Error('removed')), 650);
  await expect(convert(stopping.signal)).rejects.toThrow();
  expect(existsSync(at('running'))).toBe(false);
});

test('AC-35 D-04: a removal that fails is tried again while the output is over its limit', async () => {
  dockerWhereRemoval('[ -e tried ] || { touch tried; exit 1; }; rm running');
  mkdirSync(at('job/out/too-much'));
  const startedAt = Date.now();
  await expect(convert(new AbortController().signal)).rejects.toThrow('over its limit');
  // Long before the time for one file is over.
  expect(Date.now() - startedAt).toBeLessThan(4_000);
  expect(existsSync(at('running'))).toBe(false);
});
