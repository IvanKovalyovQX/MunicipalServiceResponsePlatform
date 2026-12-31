import type { AdminUnit } from '@msrp/contracts';
import { expect, test } from 'vitest';
import {
  ThresholdAdmin,
  type ThresholdChange,
  type ThresholdRecord,
  type ThresholdStore,
} from './threshold-admin.ts';

const CITY = 'city';
const NOW = new Date('2027-01-02T03:04:05Z');
const call = { staffId: 'pl', correlationId: 'c' };
const unit: AdminUnit = {
  ...{ id: 'unit', districtId: 'north', departmentId: 'roads', overdueThresholdPercent: 20 },
  ...{ districtName: { uk: 'Північ', en: 'North' }, districtActive: true },
};

/** Keeps one unit. What happens outside of the work of a city is refused. */
class FakeStore implements ThresholdStore {
  stored = unit;
  isDeleted = false;
  readonly records: ThresholdRecord[] = [];
  private isInside = false;

  cityOf = (id: string) => Promise.resolve(id === unit.id ? CITY : null);

  async inCity<T>(cityId: string, work: (change: ThresholdChange) => Promise<T>): Promise<T> {
    expect(cityId).toBe(CITY);
    this.isInside = true;
    try {
      return await work({
        unit: () => this.inside(() => (this.isDeleted ? null : this.stored)),
        set: (_id, percent) =>
          this.inside(() => {
            this.stored = { ...this.stored, overdueThresholdPercent: percent };
          }),
        record: (entry) => this.inside(() => void this.records.push(entry)),
      });
    } finally {
      this.isInside = false;
    }
  }

  private inside<T>(work: () => T): Promise<T> {
    expect(this.isInside).toBe(true);
    return Promise.resolve(work());
  }
}
const start = () => {
  const store = new FakeStore();
  return { store, admin: new ThresholdAdmin(store, { now: () => NOW }) };
};

test('stage2-overdue-threshold AC-07 ADM-10: a saved change is recorded once, an unchanged one is not', async () => {
  const { store, admin } = start();
  const change = { seenPercent: 20, percent: 35 };
  const saved = { ...unit, overdueThresholdPercent: 35 };
  expect(await admin.change('unit', change, call)).toEqual(saved);
  const entry = {
    ...{ entityType: 'DEPARTMENT', entityId: 'roads', action: 'threshold_changed' },
    ...{ actorId: 'pl', cityId: CITY, at: NOW },
    before: { districtId: 'north', unitId: 'unit', percent: 20 },
    after: { districtId: 'north', unitId: 'unit', percent: 35 },
  };
  expect(store.records).toEqual([entry]);

  expect(await admin.change('unit', { seenPercent: 35, percent: 35 }, call)).toEqual(saved);
  expect(store.records).toEqual([entry]);
});

test('stage2-overdue-threshold AC-07 ADM-10: a refused change is neither saved nor recorded', async () => {
  const { store, admin } = start();
  const change = { seenPercent: 20, percent: 35 };
  await expect(admin.change('unit', { seenPercent: 21, percent: 35 }, call)).rejects.toMatchObject({
    ...{ status: 409, code: 'VERSION_CONFLICT' },
  });
  await expect(admin.change('other', change, call)).rejects.toMatchObject({ status: 404 });
  store.isDeleted = true;
  await expect(admin.change('unit', change, call)).rejects.toMatchObject({ status: 404 });
  expect(store.stored).toEqual(unit);
  expect(store.records).toEqual([]);

  // The same change is saved once nothing stands against it.
  store.isDeleted = false;
  await admin.change('unit', change, call);
  expect(store.records).toHaveLength(1);
});
