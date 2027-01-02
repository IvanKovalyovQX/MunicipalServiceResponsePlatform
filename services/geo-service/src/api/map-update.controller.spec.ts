import { expect, test, vi } from 'vitest';
import type { MapEffects } from '../application/map-effects.ts';
import type { MapUpdates, MapUpdateView } from '../application/map-update.ts';
import type { MapReport } from '../domain/map-report.ts';
import { MapUpdateController } from './map-update.controller.ts';

const CITY = '7C0E5A52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UPDATE = '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01';
const at = new Date('2027-01-10T10:00:00Z');
const east = { uk: 'Східний', en: 'East' };
const report = {
  ...{ upToDate: true, objects: [], districts: [], mapPublishedAt: '2026-12-01T06:00:00.000Z' },
} as unknown as MapReport;

const view = (over: Partial<MapUpdateView> = {}): MapUpdateView => ({
  snapshot: {
    city: {
      ...{ id: CITY, name: east, enabled: true, hasSource: true, mapPublishedAt: at },
      isMapOutdated: false,
    },
    ...{ facts: { isStaged: true, newestReleaseId: null, dataVersion: 1 }, running: null },
    update: {
      ...{ id: UPDATE, state: 'READY', startedBy: 'staff-1', startedAt: at, finishedAt: at },
      ...{ leaseUntil: null, waitingForImport: true, failureCode: null, failureDistricts: null },
      ...{ report, releaseId: null, dataVersion: 1 },
      ...{ confirmedAt: null, confirmedBy: null, notDrawn: null },
    },
    seenAt: null,
    borders: { last: null, running: null },
  },
  ...{
    processAnswers: false,
    runningElsewhere: null,
    bordersPublishing: false,
    state: 'READY',
    failureCode: null,
  },
  ...over,
});
function setUp(answer = view()) {
  const calls = {
    read: vi.fn(() => Promise.resolve(answer)),
    start: vi.fn(() => Promise.resolve(answer)),
    cancel: vi.fn(() => Promise.resolve(answer)),
    confirm: vi.fn(() => Promise.resolve(answer)),
    effects: vi.fn(() => Promise.resolve({ openOnHidden: 2, districts: [] })),
  };
  const effects = { read: calls.effects } as unknown as MapEffects;
  return { calls, controller: new MapUpdateController(calls as unknown as MapUpdates, effects) };
}

test('stage3-map-prepare AC-01 (IDs only) ADM-01: a wrong ID is refused before anything is read', async () => {
  const { calls, controller } = setUp();
  for (const request of [
    () => controller.read('1', 'staff-1'),
    () => controller.start('..', 'staff-1'),
    () => controller.cancel(CITY, 'x', 'staff-1'),
    () => controller.cancel('x', UPDATE, 'staff-1'),
  ]) {
    await expect(request()).rejects.toMatchObject({ status: 400 });
  }
  for (const call of Object.values(calls)) expect(call).not.toHaveBeenCalled();
  await controller.start(CITY, 'staff-1');
  expect(calls.start).toHaveBeenCalledWith(CITY.toLowerCase(), 'staff-1');
});

test('stage3-map-prepare AC-02 AC-05 AC-07 (the answer only) ADM-01: it names nobody, and a report is given only while it is good', async () => {
  const own = (await setUp().controller.read(CITY, 'staff-1')).update;
  expect(own).toEqual({
    ...{ id: UPDATE, state: 'READY', startedAt: at.toISOString(), startedByMe: true, report },
    ...{ waitingForImport: false, warnings: [] },
  });
  const foreign = await setUp().controller.read(CITY, 'staff-2');
  expect(foreign.update?.startedByMe).toBe(false);
  expect(JSON.stringify(foreign)).not.toContain('staff-');
  for (const state of ['EXPIRED', 'OUT_OF_DATE', 'CANCELLED'] as const) {
    const { update } = await setUp(view({ state })).controller.read(CITY, 'staff-1');
    expect(update?.state).toBe(state);
    expect(update).not.toHaveProperty('report');
  }
  const preparing = await setUp(view({ state: 'PREPARING' })).controller.read(CITY, 'staff-1');
  expect(preparing.update?.waitingForImport).toBe(true);
  const failed = view({ state: 'FAILED', failureCode: 'INTERRUPTED' });
  expect((await setUp(failed).controller.read(CITY, 'staff-1')).update?.failure).toEqual({
    code: 'INTERRUPTED',
  });
});

test('stage3-map-publish AC-01 AC-06 (the request only) ADM-01: a wrong ID or body is refused before anything is read', async () => {
  const { calls, controller } = setUp();
  for (const request of [
    () => controller.publish('x', UPDATE, {}, 'staff-1'),
    () => controller.publish(CITY, 'x', {}, 'staff-1'),
    () => controller.readEffects('x', UPDATE),
    () => controller.readEffects(CITY, 'x'),
    ...[{ reviewed: 'yes' }, { reviewed: null }, { reviewed: 1 }, { force: true }, [], 'yes'].map(
      (body) => () => controller.publish(CITY, UPDATE, body, 'staff-1'),
    ),
  ]) {
    await expect(request()).rejects.toMatchObject({ status: 400 });
  }
  for (const call of Object.values(calls)) expect(call).not.toHaveBeenCalled();

  for (const [body, isReviewed] of [
    ...[[undefined, false] as const, [{}, false] as const, [{ reviewed: false }, false] as const],
    [{ reviewed: true }, true] as const,
  ]) {
    await controller.publish(CITY, UPDATE, body, 'staff-1');
    const by = { actorId: 'staff-1', isReviewed };
    expect(calls.confirm).toHaveBeenLastCalledWith(CITY.toLowerCase(), UPDATE, by);
  }
  expect(await controller.readEffects(CITY, UPDATE)).toEqual({ openOnHidden: 2, districts: [] });
});

test('stage3-map-publish AC-01 AC-02 (the answer only) ADM-01: new fields name nobody', async () => {
  const warned = { ...report, objects: [{ type: 'BUILDING', now: 5, hidden: 1 }] } as MapReport;
  const answerIn = async (state: MapUpdateView['state'], staffId = 'staff-2') => {
    const before = view();
    const update = {
      ...before.snapshot.update!,
      ...{ confirmedBy: 'staff-2', confirmedAt: at, report: warned, notDrawn: 4 },
    };
    const answer = view({ state, snapshot: { ...before.snapshot, update } });
    return (await setUp(answer).controller.read(CITY, staffId)).update;
  };
  expect(await answerIn('READY')).toMatchObject({
    warnings: [{ kind: 'MANY_HIDDEN', type: 'BUILDING' }],
  });
  for (const state of ['CONFIRMED', 'PUBLISHING'] as const) {
    const found = await answerIn(state);
    expect(found).toMatchObject({ state, report: warned, confirmedByMe: true, startedByMe: false });
    expect(found?.waitingForImport).toBe(state === 'PUBLISHING');
    for (const field of ['warnings', 'publishedAt', 'notDrawn'])
      expect(found).not.toHaveProperty(field);
  }
  const published = await answerIn('PUBLISHED', 'staff-1');
  expect(published).toMatchObject({
    ...{ confirmedByMe: false, startedByMe: true, report: warned },
    ...{ publishedAt: at.toISOString(), notDrawn: 4 },
  });
  expect(JSON.stringify(published)).not.toContain('staff-');
  expect(await answerIn('FAILED')).not.toHaveProperty('report');

  for (const name of ['read', 'start', 'cancel', 'publish', 'readEffects'] as const) {
    const handler = Object.getOwnPropertyDescriptor(MapUpdateController.prototype, name)!
      .value as object;
    expect(Reflect.getMetadata('__headers__', handler), name).toEqual([
      { name: 'Cache-Control', value: 'no-store' },
    ]);
  }
});

test('stage3-new-city-versions AC-09 (the answer only) ADM-01 D-06: the field is there only for an outdated map', async () => {
  const answerFor = (isMapOutdated: boolean) => {
    const { snapshot, ...rest } = view();
    const city = { ...snapshot.city, isMapOutdated };
    return setUp({ ...rest, snapshot: { ...snapshot, city } }).controller.read(CITY, 'staff-1');
  };
  expect(await answerFor(true)).toMatchObject({ mapOutdated: true });
  expect(await answerFor(false)).not.toHaveProperty('mapOutdated');
});
