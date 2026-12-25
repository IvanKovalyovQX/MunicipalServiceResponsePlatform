import { expect, test } from 'vitest';
import { contentHash } from './request-hash.ts';

const content = {
  objectId: 'object',
  categoryId: 'category',
  description: 'The street light is broken',
  mediaIds: ['a', 'b'],
};
const hash = contentHash(content);

test('AC-14 DF-04: the order of files and spaces around the text do not matter', () => {
  const again = { ...content, description: ` ${content.description}\n`, mediaIds: ['b', 'a'] };
  expect(contentHash(again)).toBe(hash);
});

test.each([
  { description: 'Another description' },
  { objectId: 'other' },
  { categoryId: 'other' },
  { mediaIds: ['a'] },
  { mediaIds: ['a', 'c'] },
  { objectId: 'category', categoryId: 'object' },
])('AC-15 DF-04: %j is other content', (change) => {
  expect(contentHash({ ...content, ...change })).not.toBe(hash);
});
