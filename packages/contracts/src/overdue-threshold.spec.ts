import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { OVERDUE_THRESHOLD_RANGE } from './overdue-threshold.ts';

type Range = { readonly minimum?: number; readonly maximum?: number };
const { components } = parse(
  readFileSync(new URL('../openapi/api.yaml', import.meta.url), 'utf8'),
) as { components: { schemas: Record<string, { properties: Record<string, Range> }> } };

test('stage2-overdue-threshold AC-04 (the contract only) ANL-04: the range is the same everywhere', () => {
  const { min, max } = OVERDUE_THRESHOLD_RANGE;
  expect([min, max]).toEqual([1, 99]);
  const places = [
    ['ChangeOverdueThreshold', 'percent'],
    ['ChangeOverdueThreshold', 'seenPercent'],
    ['AdminUnit', 'overdueThresholdPercent'],
  ] as const;
  for (const [schema, field] of places) {
    const found = components.schemas[schema]?.properties[field];
    expect([found?.minimum, found?.maximum], `${schema}.${field}`).toEqual([min, max]);
  }
});
