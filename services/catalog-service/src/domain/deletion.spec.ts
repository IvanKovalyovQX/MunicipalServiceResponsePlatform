import { expect, test } from 'vitest';
import { changeAction, changeCategory, type Category } from './category.ts';
import { deletionRefusal } from './deletion.ts';

const DISABLED = new Date('2026-12-26T10:00:00.000Z');
const after = (ms: number) => new Date(DISABLED.getTime() + ms);
const category = (over: Partial<Category> = {}): Category => ({
  ...{ id: 'k', cityId: 'a', departmentId: 'roads', version: 3 },
  ...{ name: { uk: 'Дороги', en: 'Roads' }, examples: { uk: 'Яма', en: 'Hole' } },
  ...{ enabled: false, disabledAt: DISABLED },
  ...over,
});

test.each([
  [0, 'TOO_EARLY'],
  [9_999, 'TOO_EARLY'],
  [10_000, null],
  // The clock of another instance is behind.
  [-1, 'TOO_EARLY'],
])('AC-08 ADM-07 D-02: %i ms after it was disabled: %s', (ms, refusal) => {
  expect(deletionRefusal(category(), 3, after(ms))).toBe(refusal);
});

test('AC-08 spec 4.6: a stale version, then an enabled one, then an unknown time', () => {
  const enabled = category({ enabled: true, disabledAt: null });
  expect(deletionRefusal(enabled, 2, after(0))).toBe('VERSION_CONFLICT');
  expect(deletionRefusal(enabled, 3, after(0))).toBe('ENABLED');
  expect(deletionRefusal(category({ disabledAt: null }), 3, after(1e9))).toBe('TOO_EARLY');
});

test('AC-08 spec 5.3: the time is set when disabled, kept by an edit and cleared when enabled', () => {
  const enabled = category({ enabled: true, disabledAt: null });
  const disabled = changeCategory(enabled, { ...enabled, enabled: false }, after(5));
  expect(disabled).toMatchObject({ enabled: false, version: 4, disabledAt: after(5) });
  const texts = { uk: 'Шляхи', en: 'Ways' };
  const edited = changeCategory(category(), { ...category(), name: texts }, after(5));
  expect(edited).toMatchObject({ name: texts, version: 4, disabledAt: DISABLED });
  const again = changeCategory(category(), { ...category(), enabled: true }, after(5));
  expect(again).toMatchObject({ enabled: true, version: 4, disabledAt: null });
  expect(changeCategory(category(), category(), after(5))).toBeNull();
});

test('AC-11 spec 5.3: a change of the state gives its name to the record', () => {
  const enabled = category({ enabled: true, name: { uk: 'Шляхи', en: 'Ways' } });
  expect(changeAction(category(), enabled)).toBe('enabled');
  expect(changeAction(enabled, category())).toBe('disabled');
  expect(changeAction(category(), category({ departmentId: 'repair' }))).toBe('updated');
});
