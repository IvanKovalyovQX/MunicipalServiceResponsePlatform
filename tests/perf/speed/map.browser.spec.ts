/* Needs Chromium, so `test:browser` runs it and `test:unit` does not. */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { freePort } from 'backup/test/support/services.ts';
import { measureMap, OPEN_LINE, PROFILES, shaperOf } from '../map-measure.mjs';
import { judgeMap } from './judge.ts';
import { json, standIn } from './stand-in.ts';

type Wish = Parameters<typeof measureMap>[0];
let folder = '';
/** Chosen before the servers start, like in a real run: the districts name it. */
let tilesPort = 0;
let tilesUrl = (port: number) => `http://127.0.0.1:${port}/tiles/x.pmtiles`;
let gateway: Awaited<ReturnType<typeof standIn>>;

/** Draws like the map does: colour on a WebGL canvas, and a new scale in every frame of a move. */
const pageOf = ({ isDrawn = true, isMoving = true, slowFor = '' }) => `<!doctype html>
<body style="margin:0"><canvas width="360" height="740"></canvas><script>
const gl = document.querySelector('canvas').getContext('webgl2');
const buffer = gl.createBuffer();
gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
let scale = 1;
const isDrawn = ${isDrawn} && !(${JSON.stringify(slowFor)} && location.pathname.endsWith(${JSON.stringify(slowFor)}));
const [r, g, b] = isDrawn ? [0.8, 0.2, 0.2] : [0xed / 255, 0xf0 / 255, 0xea / 255];
const frame = () => {
  gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bufferData(gl.UNIFORM_BUFFER, new Float32Array([scale]), gl.DYNAMIC_DRAW);
  requestAnimationFrame(frame);
};
frame();
addEventListener('mousedown', () => {
  if (${isMoving}) for (let i = 1; i < 30; i++) setTimeout(() => (scale += 0.1), i * 17);
});
</script>`;

async function site(name: string, options: Parameters<typeof pageOf>[0]) {
  const path = join(folder, name);
  await mkdir(path);
  await writeFile(join(path, 'index.html'), pageOf(options));
  return path;
}
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'speed-map-'));
  tilesPort = await freePort();
  const districts = () =>
    Array.from({ length: 10 }, (_, index) => ({
      ...{ id: `d${index}`, name: { en: `District ${index}` }, tilesUrl: tilesUrl(tilesPort) },
    }));
  gateway = await standIn((request, response, count) =>
    (request.url?.endsWith('/districts')
      ? json({ items: districts() })
      : json({ items: [{ id: 'kyiv', name: { en: 'Kyiv' } }] }))(request, response, count),
  );
});
afterAll(async () => {
  await gateway.close();
  await rm(folder, { recursive: true, force: true });
});
const measured = (path: string, change: Partial<Wish> = {}) =>
  measureMap({
    ...{ gateway: gateway.url, storage: gateway.url, tilesPort, folder: path },
    ...{ profile: '4g' as const, loads: 1, timeout: 2000, ...change },
  });

test('stage1-speed AC-05 a map that is drawn, moves and is slowed passes', async () => {
  const result = await measured(await site('good', {}));
  expect(judgeMap(result, { loads: 1 })).toEqual([]);
  expect(result.probes.page).toBeGreaterThan(result.probes.fastest);
  expect(result.probes.worker).toBeGreaterThan(result.probes.fastest);
}, 60_000);

test('stage1-speed AC-05 a map that is never drawn fails, and the next districts are still opened', async () => {
  const one = await measured(await site('one', { slowFor: '/d3' }));
  expect(judgeMap(one, { loads: 1 })).toEqual(['District 3: the map was never drawn']);
  expect(one.districts.filter(({ loads }) => loads[0]?.moved)).toHaveLength(9);
}, 60_000);

test('stage1-speed AC-05 a map that does not move fails', async () => {
  const still = await measured(await site('still', { isMoving: false }), { timeout: 1200 });
  const reasons = judgeMap(still, { loads: 1 });
  expect(reasons).toHaveLength(10);
  expect(reasons[0]).toBe('District 0: the map did not move on the tap');
}, 60_000);

test('stage1-speed AC-05 a page or a worker that is not slowed fails', async () => {
  const path = await site('fast', {});
  const reason = (place: string) =>
    `district map (4g): the connection of the ${place} was not slowed`;
  const slow = shaperOf(PROFILES['4g']);
  const page = await measured(path, { pageLine: OPEN_LINE, tilesLine: slow });
  expect(judgeMap(page, { loads: 1 })).toEqual([reason('page')]);
  const worker = await measured(path, { pageLine: slow, tilesLine: OPEN_LINE });
  expect(judgeMap(worker, { loads: 1 })).toEqual([reason('worker')]);
}, 60_000);

test('stage1-speed AC-05 map tiles from another address than the slowed one fail', async () => {
  const path = await site('past', {});
  const own = tilesUrl;
  tilesUrl = () => 'http://127.0.0.1:9/tiles/x.pmtiles';
  try {
    await expect(measured(path)).rejects.toThrow('do not come over the slowed line');
  } finally {
    tilesUrl = own;
  }
});

test('stage1-speed AC-05 an old or missing build is not opened', async () => {
  await expect(measured(join(folder, 'nowhere'))).rejects.toThrow('BUILD_DIR holds no build');
});
