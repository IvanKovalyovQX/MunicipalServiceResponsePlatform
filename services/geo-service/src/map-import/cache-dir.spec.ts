import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { cacheDir } from './import-city.ts';

test('stage3-map-prepare AC-09 (the folder only) ADM-01: downloads are kept where they were', () => {
  const repository = fileURLToPath(new URL('../../../../', import.meta.url));
  expect(cacheDir('kyiv')).toBe(`${repository}.cache/osm/kyiv`);
});
