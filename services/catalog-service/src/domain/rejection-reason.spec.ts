import { randomUUID } from 'node:crypto';
import { parseEvent } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import { normaliseText, reusedNames, textProblem } from './category-texts.ts';
import { INITIAL_REASONS } from './initial-data.ts';
import { addedReasonCode, changeReason, leavesNoReason, type Reason } from './rejection-reason.ts';

const spam: Reason = {
  ...{ id: 'spam', cityId: 'city', name: { uk: 'Спам', en: 'Spam' } },
  ...{ enabled: true, version: 3 },
};
const off: Reason = {
  ...spam,
  ...{ id: 'off', name: { uk: 'Дублікат', en: 'Duplicate' }, enabled: false },
};

const id = '11111111-1111-4111-8111-111111111111';
const rejected = (reasonCode: string) => ({
  ...{ eventId: id, type: 'complaint.rejected.v1', correlationId: id },
  occurredAt: '2026-12-26T10:00:00.000Z',
  data: {
    ...{ complaintId: id, cityId: id, districtId: id, categoryId: id, unitId: id },
    ...{ version: 2, reasonCode },
  },
});

test('stage1-admin-reasons AC-03 NOT-03: the code of an added reason fits the database check and complaint.rejected.v1', () => {
  const uuid = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  expect(addedReasonCode(uuid)).toBe('ADDED_0A1B2C3D_4E5F_4A6B_8C7D_9E0F1A2B3C4D');
  const [one, two] = [addedReasonCode(randomUUID()), addedReasonCode(randomUUID())];
  expect(one).not.toBe(two);
  for (const code of [one, two, ...INITIAL_REASONS.map((reason) => reason.code)]) {
    expect(code).toMatch(/^[A-Z0-9_]{1,64}$/);
    expect(parseEvent(rejected(code))).toMatchObject({ data: { reasonCode: code } });
  }
  // The code that added categories and departments get, and a UUID as it is.
  for (const code of [`added-${uuid}`, `ADDED_${uuid.toUpperCase()}`]) {
    expect(() => parseEvent(rejected(code))).toThrow('/data/reasonCode pattern');
  }
});

test('stage1-admin-reasons AC-04 D-06: a name is cleaned, 2 to 80 code points, unique for each language, disabled ones included', () => {
  expect(normaliseText('  Приватна   ділянка  ')).toBe('Приватна ділянка');
  const problems = ['', 'a', 'ab', '🚗'.repeat(80), 'a'.repeat(81)];
  expect(problems.map((text) => textProblem(text, 'name'))).toEqual([
    ...['REQUIRED', 'TOO_SHORT', null, null, 'TOO_LONG'],
  ]);
  const all = [spam, off];
  expect(reusedNames({ uk: '  СПАМ ', en: 'Other' }, all)).toEqual(['uk']);
  expect(reusedNames({ uk: 'Інше', en: 'duplicate' }, all)).toEqual(['en']);
  expect(reusedNames({ uk: 'Інше', en: 'Other' }, all)).toEqual([]);
});

test('stage1-admin-reasons AC-07 D-02: the last enabled reason cannot be disabled', () => {
  const disable = { enabled: false };
  expect(leavesNoReason(spam, disable, [off])).toBe(true);
  expect(leavesNoReason(spam, disable, [])).toBe(true);
  expect(leavesNoReason(spam, disable, [off, { enabled: true }])).toBe(false);
  // Renaming it, and changing a disabled one while none is enabled.
  expect(leavesNoReason(spam, { enabled: true }, [off])).toBe(false);
  expect(leavesNoReason(off, disable, [])).toBe(false);
});

test('stage1-admin-reasons AC-08: a change that changes nothing is not a change', () => {
  const { name } = spam;
  expect(changeReason(spam, { name: { ...name }, enabled: true })).toBeNull();
  expect(changeReason(spam, { name, enabled: false })).toEqual({
    ...{ ...spam, enabled: false, version: 4 },
  });
  const renamed = { uk: 'Реклама', en: 'Spam' };
  expect(changeReason(spam, { name: renamed, enabled: true })).toEqual({
    ...{ ...spam, name: renamed, version: 4 },
  });
});
