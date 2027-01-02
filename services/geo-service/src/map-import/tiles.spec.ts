import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type pg from 'pg';
import { expect, test } from 'vitest';
import { buildTiles } from './tiles.ts';

const HOUSE = JSON.stringify({ type: 'Feature', properties: { id: 'house', area: 9 } });
const POINT = JSON.stringify({ type: 'Feature', geometry: { type: 'Point' }, properties: {} });

test('stage3-edited-borders AC-03 (the archive only) ADM-02 D-03: a district without objects gets an archive too, which the tool would refuse without a geometry', async () => {
  const query = (text: string, [id, type]: unknown[] = []) => {
    const rows = text.includes('SELECT id FROM district')
      ? [{ id: 'full' }, { id: 'bare' }]
      : text.includes('FROM geo_object')
        ? id === 'full' && type === 'BUILDING'
          ? [{ feature: HOUSE }]
          : []
        : [{ feature: POINT }];
    return Promise.resolve({ rows });
  };
  const dir = await mkdtemp(join(tmpdir(), 'msrp-tiles-'));
  const drawn = new Map<string, string[]>();
  const tool = (_dir: string, args: readonly string[]) => {
    if (args[0] === 'tippecanoe') {
      drawn.set(
        args[args.indexOf('-o') + 1]!,
        args.filter((_, index) => args[index - 1] === '-L'),
      );
      return Promise.resolve('');
    }
    const isFull = args.at(-1) === 'full.pmtiles';
    const feature = { tippecanoe: { layer: 'buildings' }, properties: { id: 'house', area: 9 } };
    return Promise.resolve(isFull ? JSON.stringify(feature) : '');
  };
  try {
    const db = { query } as unknown as pg.ClientBase;
    const { files, notDrawn } = await buildTiles(db, 'city', 'release', dir, tool);
    const layers = (id: string) =>
      ['buildings', 'streets', 'areas'].map((name) => `${name}:${id}-${name}.ndjson`);
    expect(drawn.get('full.pmtiles')).toEqual(layers('full'));
    expect(drawn.get('bare.pmtiles')).toEqual([...layers('bare'), 'empty:bare-empty.ndjson']);
    expect(await readFile(join(dir, 'bare-empty.ndjson'), 'utf8')).toBe(POINT);
    expect([files.size, notDrawn]).toEqual([3, 0]);
  } finally {
    await rm(dir, { recursive: true });
  }
});
