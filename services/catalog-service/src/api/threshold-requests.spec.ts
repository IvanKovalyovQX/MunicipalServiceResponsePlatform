import { expect, test } from 'vitest';
import { readThresholdChange } from './admin-requests.ts';

const refusal = (body: unknown): unknown => {
  try {
    readThresholdChange(body);
  } catch (error) {
    return error;
  }
  return 'accepted';
};
const refused = (...errors: object[]) => ({ status: 400, code: 'VALIDATION_FAILED', errors });

test('stage2-overdue-threshold AC-04 ADM-08: only whole numbers from 1 to 99 are read', () => {
  for (const percent of [1, 20, 99]) {
    const change = { seenPercent: percent, percent };
    expect(readThresholdChange(change)).toEqual(change);
  }
  for (const wrong of [0, 100, -1, 19.5, 1e12, NaN, '25', '', null, true, [25], {}]) {
    for (const field of ['seenPercent', 'percent']) {
      const body = { seenPercent: 20, percent: 25, [field]: wrong };
      const expected = refused({ field, reason: 'INVALID' });
      expect(refusal(body), `${field} ${JSON.stringify(wrong)}`).toMatchObject(expected);
    }
  }
  expect(refusal({ seenPercent: 20 })).toMatchObject(
    refused({ field: 'percent', reason: 'REQUIRED' }),
  );
  expect(refusal({ seenPercent: 0 })).toMatchObject(
    refused({ field: 'seenPercent', reason: 'INVALID' }, { field: 'percent', reason: 'REQUIRED' }),
  );
  for (const body of [undefined, null, 25, '25', [], { seenPercent: 20, percent: 25, unit: 'a' }]) {
    expect(refusal(body), JSON.stringify(body)).toMatchObject({ status: 400 });
  }
});
