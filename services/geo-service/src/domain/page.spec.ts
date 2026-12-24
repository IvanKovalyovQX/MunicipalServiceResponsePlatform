import { expect, test } from 'vitest';
import { toPage } from './page.ts';

const rows = (...ids: string[]) => ids.map((id) => ({ id }));

test.each([
  { name: 'empty', input: rows(), items: 0, next: null },
  { name: 'exactly full', input: rows('a', 'b'), items: 2, next: null },
  { name: 'one more than the limit', input: rows('a', 'b', 'c'), items: 2, next: 'b' },
])('$name page', ({ input, items, next }) => {
  const page = toPage(input, 2);
  expect(page.items).toHaveLength(items);
  expect(page.nextAfterId).toBe(next);
});
