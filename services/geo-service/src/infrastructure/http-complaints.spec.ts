import { afterEach, expect, test, vi } from 'vitest';
import { COMPLAINTS_LIMIT_MS, HttpComplaints } from './http-complaints.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const complaints = new HttpComplaints('http://complaints.invalid', 'own-token');
const answer = (body: unknown, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
  );

test('stage3-map-publish AC-07 (the call only) ADM-01: open complaints are read with the own credential, for at most 2 seconds', async () => {
  const limit = vi.spyOn(AbortSignal, 'timeout');
  answer({ objects: [{ objectId: 'o', count: 2 }], districts: [{ districtId: 'd', count: 3 }] });
  const found = await complaints.count('city-a');
  expect([...found.objects]).toEqual([['o', 2]]);
  expect([...found.districts]).toEqual([['d', 3]]);
  const [url, init] = vi.mocked(fetch).mock.calls[0]!;
  expect(url).toBe('http://complaints.invalid/internal/cities/city-a/open-complaints');
  expect(Object.values(init?.headers ?? {})).toEqual(['own-token']);
  expect(init?.redirect).toBe('error');
  expect(COMPLAINTS_LIMIT_MS).toBe(2_000);
  expect(limit).toHaveBeenCalledWith(2_000);
  expect(init?.signal).toBe(limit.mock.results[0]?.value);
});

test('stage3-map-publish AC-07 (the call only) ADM-01: anything but a clear answer is an error', async () => {
  const right = { objects: [], districts: [] };
  answer(right);
  expect((await complaints.count('city-a')).objects.size).toBe(0);
  for (const wrong of [
    ...[null, {}, [], { objects: [] }, { ...right, objects: {} }, { ...right, objects: [null] }],
    { ...right, objects: [{ objectId: 'o' }] },
    { ...right, objects: [{ objectId: 'o', count: '2' }] },
    { ...right, districts: [{ districtId: 5, count: 2 }] },
    { ...right, districts: [{ districtId: 'd', count: 0 }] },
  ]) {
    answer(wrong);
    await expect(complaints.count('city-a'), JSON.stringify(wrong)).rejects.toThrow();
  }
  for (const status of [201, 401, 404, 503]) {
    answer(right, status);
    await expect(complaints.count('city-a'), String(status)).rejects.toThrow(`status ${status}`);
  }
});
