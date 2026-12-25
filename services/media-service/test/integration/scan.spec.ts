import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { eicar, padJpeg, padMp4, photo, testSignature, video } from './files.ts';
import { CITY_A, Harness, LIMITS, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());
const UNSAFE = { status: 'FAILED', reason: 'UNSAFE' };

test('AC-30 DF-05 DF-18: the standard test file is refused without naming what was found', async () => {
  const lines: string[] = [];
  const keep = (line: string) => void lines.push(line);
  const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error')];
  for (const spy of spies) spy.mockImplementation(keep);
  const actor = resident();
  const item = await service.process(actor, 'PHOTO', eicar());
  for (const spy of spies) spy.mockRestore();
  expect(item).toMatchObject(UNSAFE);
  expect(Object.keys(item).sort()).toEqual([
    'attached',
    'expiresAt',
    'id',
    'kind',
    'reason',
    'size',
    'status',
  ]);
  expect(lines.filter((line) => line.includes(item.id) && line.includes('UNSAFE'))).toHaveLength(1);
  expect(lines.join('\n')).not.toMatch(/eicar|FOUND|Signature/i);
  expect(await h.objects('upload', item.id)).toEqual([]);
  expect(await h.objects('result', item.id)).toEqual([]);
  // The account is not punished.
  expect(await service.process(actor, 'PHOTO', await photo('png'))).toMatchObject({
    status: 'READY',
  });
});

describe('AC-31 AC-32 DF-06: every byte of the largest files is looked at', () => {
  test('photo of the largest size', async () => {
    const marked = padJpeg(await photo('jpg'), LIMITS.maxPhotoBytes, testSignature());
    expect(await service.process(resident(), 'PHOTO', marked)).toMatchObject(UNSAFE);
    const clean = padJpeg(await photo('jpg'), LIMITS.maxPhotoBytes);
    expect(await service.process(resident(), 'PHOTO', clean)).toMatchObject({ status: 'READY' });
  });
  test('video of the largest size', async () => {
    const small = await video({ name: 'small.mp4' });
    const marked = padMp4(small, LIMITS.maxVideoBytes, testSignature());
    expect(await service.process(resident(), 'VIDEO', marked)).toMatchObject(UNSAFE);
    const clean = padMp4(small, LIMITS.maxVideoBytes);
    expect(await service.process(resident(), 'VIDEO', clean)).toMatchObject({ status: 'READY' });
  });
  test('OI-03: a video of 256 MiB, the most that a city can allow', async () => {
    h.catalog.cities.set(CITY_A, { ...LIMITS, maxVideoBytes: 268_435_456 });
    const small = await video({ name: 'small.mp4' });
    const marked = padMp4(small, 268_435_456, testSignature());
    expect(await service.process(resident(), 'VIDEO', marked)).toMatchObject(UNSAFE);
  });
});
