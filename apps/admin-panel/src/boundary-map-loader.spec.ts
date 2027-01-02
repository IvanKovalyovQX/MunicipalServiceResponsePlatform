import type { BoundaryMap } from '@msrp/map';
import { expect, test, vi } from 'vitest';
import { mapFrom } from './boundary-map.tsx';

test('stage3-boundary-page AC-09 (the loading only) ADM-02 G-6: map code that cannot be loaded gives a stand-in and no fault', async () => {
  const real = vi.fn<typeof BoundaryMap>();
  const loaded = await mapFrom(() => Promise.resolve({ BoundaryMap: real }))();
  expect(loaded.default).toBe(real);
  const failed = await mapFrom(() => Promise.reject(new TypeError('no network')))();
  expect(failed.default).toBeTypeOf('function');
  expect(failed.default).not.toBe(real);
});
