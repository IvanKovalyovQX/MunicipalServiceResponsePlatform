import { expect, test } from 'vitest';
import { resources } from './index.ts';

test('stage1-look-admin-tables AC-NFR-03 NFR-01: the only new texts are four column headers', () => {
  expect(resources.uk.translation.table).toEqual({
    ...{ category: 'Категорія', department: 'Служба', reason: 'Причина', actions: 'Дії' },
  });
  expect(resources.en.translation.table).toEqual({
    ...{ category: 'Category', department: 'Department', reason: 'Reason', actions: 'Actions' },
  });
});
