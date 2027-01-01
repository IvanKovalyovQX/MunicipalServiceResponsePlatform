import { expect, test, vi } from 'vitest';
import type { MapUpdates, MapUpdateView } from '../application/map-update.ts';
import type { MapReport } from '../domain/map-report.ts';
import { MapUpdateController } from './map-update.controller.ts';

const CITY = '7C0E5A52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UPDATE = '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01';
const at = new Date('2027-01-10T10:00:00Z');
const east = { uk: 'Східний', en: 'East' };
const report = { upToDate: true } as MapReport;

const view = (over: Partial<MapUpdateView> = {}): MapUpdateView => ({
  snapshot: {
    city: { id: CITY, name: east, enabled: true, hasSource: true, mapPublishedAt: at },
    ...{ facts: { isStaged: true, newestReleaseId: null, dataVersion: 1 }, running: null },
    update: {
      ...{ id: UPDATE, state: 'READY', startedBy: 'staff-1', startedAt: at, finishedAt: at },
      ...{ leaseUntil: null, waitingForImport: true, failureCode: null, failureDistricts: null },
      ...{ report, releaseId: null, dataVersion: 1 },
    },
    seenAt: null,
  },
  ...{ processAnswers: false, runningElsewhere: null, state: 'READY', failureCode: null },
  ...over,
});
function setUp(answer = view()) {
  const calls = {
    read: vi.fn(() => Promise.resolve(answer)),
    start: vi.fn(() => Promise.resolve(answer)),
    cancel: vi.fn(() => Promise.resolve(answer)),
  };
  return { calls, controller: new MapUpdateController(calls as unknown as MapUpdates) };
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
    waitingForImport: false,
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
