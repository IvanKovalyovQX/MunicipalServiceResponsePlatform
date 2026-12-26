import type { AdminCategory } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { isLastEnabled } from './last-enabled.ts';

const texts = { uk: 'Дороги', en: 'Roads' };
const category = (id: string, enabled: boolean): AdminCategory => ({
  ...{ id, enabled, name: texts, examples: texts, departmentId: 'road', version: 1 },
});

test.each([
  ['the only one', [category('a', true)], true],
  ['the others are disabled', [category('b', false), category('a', true)], true],
  ['another one is enabled', [category('a', true), category('b', true)], false],
  ['it is disabled itself', [category('a', false), category('b', false)], false],
  ['it is gone from the list', [category('b', false)], false],
])('stage1-admin-categories AC-07(b): last enabled category: %s', (_case, list, expected) => {
  expect(isLastEnabled(list, 'a')).toBe(expected);
});
