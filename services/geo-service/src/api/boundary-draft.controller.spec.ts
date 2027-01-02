import { expect, test, vi } from 'vitest';
import type { BoundaryDrafts, BoundaryDraftView } from '../application/boundary-draft.ts';
import type { OutlinedDistrict } from '../domain/outline.ts';
import { BoundaryDraftController } from './boundary-draft.controller.ts';

const CITY = '7C0E5A52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const base = 'ab'.repeat(32);
const at = new Date('2027-01-10T10:00:00Z');
const district: OutlinedDistrict = {
  ...{ districtId: 'd', name: { uk: 'Р', en: 'D' } },
  outline: { type: 'MultiPolygon', coordinates: [] },
};
const view = (over: Partial<BoundaryDraftView> = {}): BoundaryDraftView => ({
  facts: {
    ...{ cityId: CITY, releaseId: 'release-1', districts: [district], version: 2, base: 'made-on' },
    ...{ savedBy: 'staff-1', savedAt: at, draft: [district] },
  },
  ...{ base, state: 'CURRENT', problems: { total: 0, items: [] }, ...over },
});
function setUp(answer = view()) {
  const calls = {
    read: vi.fn(() => Promise.resolve(answer)),
    save: vi.fn(() => Promise.resolve(answer)),
  };
  return {
    calls,
    controller: new BoundaryDraftController(
      calls as unknown as BoundaryDrafts,
      'https://maps.test/t',
    ),
  };
}

test('stage3-boundary-drafts AC-01 AC-05 (the request only) ADM-11: a wrong ID or body is refused before anything is read', async () => {
  const { calls, controller } = setUp();
  const good = { version: 1, base, districts: [] };
  await expect(controller.read('1', 'staff-1')).rejects.toMatchObject({ status: 400 });
  await expect(controller.save('..', good, 'staff-1')).rejects.toMatchObject({ status: 400 });
  await expect(controller.save(CITY, undefined, 'staff-1')).rejects.toMatchObject({
    ...{ status: 400, code: 'VALIDATION_FAILED', detail: 'A JSON object is needed' },
  });
  await expect(controller.save(CITY, { ...good, base: 1 }, 'staff-1')).rejects.toMatchObject({
    ...{ status: 400, errors: [{ field: 'base', reason: 'INVALID' }] },
  });
  for (const call of Object.values(calls)) expect(call).not.toHaveBeenCalled();
  await controller.save(CITY, good, 'staff-1');
  expect(calls.save).toHaveBeenCalledWith(CITY.toLowerCase(), good, 'staff-1');
});

test('stage3-boundary-drafts AC-02 AC-03 AC-NFR-03 (the answer only) ADM-11 D-04: it names nobody, and leaves out what was not checked', async () => {
  // Only what is published has a map file: an outline of a draft has none.
  const tilesUrl = `https://maps.test/t/${CITY}/release-1/d.pmtiles`;
  const own = await setUp().controller.read(CITY, 'staff-1');
  expect(own).toEqual({
    ...{ cityId: CITY, version: 2, base, state: 'CURRENT' },
    districts: [{ ...district, tilesUrl }],
    draft: { savedAt: at.toISOString(), savedByMe: true, districts: [district] },
    problems: { total: 0, items: [] },
  });
  const foreign = await setUp(view({ problems: null })).controller.read(CITY, 'staff-2');
  expect(foreign.draft?.savedByMe).toBe(false);
  expect(foreign).not.toHaveProperty('problems');
  expect(JSON.stringify(foreign)).not.toContain('staff-');
  // The time and the person of the discard are not told.
  const none = await setUp(view({ state: 'NONE' })).controller.save(
    ...([CITY, { version: 1, base, districts: [] }, 'staff-1'] as const),
  );
  expect(none).not.toHaveProperty('draft');

  for (const name of ['read', 'save'] as const) {
    const handler = Object.getOwnPropertyDescriptor(BoundaryDraftController.prototype, name)!
      .value as object;
    expect(Reflect.getMetadata('__headers__', handler), name).toEqual([
      { name: 'Cache-Control', value: 'no-store' },
    ]);
  }
});

test('stage3-boundary-page AC-03 (the answer only) ADM-02 G-5: every shown district has the address of its file, after a discard too', async () => {
  const body = { version: 1, base, districts: [] };
  const { controller } = setUp(view({ state: 'NONE', problems: null }));
  for (const answer of [
    await controller.read(CITY, 'staff-1'),
    await controller.save(CITY, body, 'staff-1'),
  ]) {
    expect(answer.districts.map((it) => it.tilesUrl)).toEqual([
      `https://maps.test/t/${CITY}/release-1/d.pmtiles`,
    ]);
    expect(JSON.stringify(answer)).not.toContain('releaseId');
  }
});
