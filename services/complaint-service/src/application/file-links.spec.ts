import { expect, test, vi } from 'vitest';
import type { ComplaintFile } from '../domain/visibility.ts';
import { readLinks } from './file-links.ts';
import { OutageError } from './ports.ts';

const files = (count: number): ComplaintFile[] =>
  Array.from({ length: count }, (_, index) => ({
    ...{ id: `f${index}`, type: 'PHOTO', kind: 'EVIDENCE', resolutionNo: 1 },
    ...{ status: 'READY', reason: null, isHidden: false },
  }));
const linksFor = (ids: readonly string[]) =>
  Promise.resolve(ids.map((id) => ({ id, status: 'READY' as const })));

test.each([
  [0, []],
  [100, [100]],
  [101, [100, 1]],
  [200, [100, 100]],
  [201, [100, 100, 1]],
])('stage1-moderation AC-31 R-1: %i files', async (count, batches) => {
  const links = vi.fn((_id: string, ids: readonly string[]) => linksFor(ids));
  const result = await readLinks({ links }, 'complaint', files(count));
  expect(links.mock.calls.map(([, ids]) => ids.length)).toEqual(batches);
  expect(result.links.size).toBe(count);
  expect(result.filesUnavailable).toBe(false);
});

test('stage1-moderation AC-31 W-04: one failed batch leaves no links at all', async () => {
  vi.spyOn(console, 'error').mockReturnValue();
  const links = vi
    .fn<(id: string, ids: readonly string[]) => ReturnType<typeof linksFor>>()
    .mockImplementationOnce((_id, ids) => linksFor(ids))
    .mockRejectedValueOnce(new OutageError('media'));
  const result = await readLinks({ links }, 'complaint', files(101));
  expect(links).toHaveBeenCalledTimes(2);
  expect(result).toEqual({ links: new Map(), filesUnavailable: true });
});
