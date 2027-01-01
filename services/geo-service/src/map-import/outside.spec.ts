import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { RunDocker } from './containers.ts';
import { checkOutside } from './outside.ts';

const NEEDED = [
  ...['S3_ENDPOINT', 'S3_REGION', 'MAP_S3_ACCESS_KEY', 'MAP_S3_SECRET_KEY', 'TILES_BUCKET'],
];
beforeEach(() => NEEDED.forEach((name) => vi.stubEnv(name, 'set')));
afterEach(() => vi.unstubAllEnvs());

function docker(failing?: string) {
  const calls: string[] = [];
  const run: RunDocker = (args) => {
    calls.push(args.slice(0, 2).join(' '));
    if (args[0] === failing) return Promise.reject(new Error('no answer'));
    return Promise.resolve(args[0] === 'ps' ? 'c1\n' : '');
  };
  return { calls, run };
}

test('stage3-map-publish AC-NFR-01 (with a made-up Docker) ADM-01 G-6: settings, image and leftovers are looked at first', async () => {
  const all = docker();
  await checkOutside('here', all.run);
  expect(all.calls).toEqual(['image inspect', 'ps -aq', 'rm -f']);

  for (const step of ['image', 'ps', 'rm']) {
    await expect(checkOutside('here', docker(step).run), step).rejects.toThrow('no answer');
  }
  for (const name of NEEDED) {
    vi.stubEnv(name, '');
    const { calls, run } = docker();
    await expect(checkOutside('here', run), name).rejects.toThrow(name);
    expect(calls, name).toEqual([]);
    vi.stubEnv(name, 'set');
  }
});
