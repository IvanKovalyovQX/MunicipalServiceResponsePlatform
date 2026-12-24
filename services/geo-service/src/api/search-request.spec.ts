import { expect, test } from 'vitest';
import { SEARCH_LIMITS } from '../domain/search-text.ts';
import { encodeSearchCursor, nextSearchCursor, parseSearchRequest } from './search-request.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const parse = (input: Record<string, unknown>) =>
  parseSearchRequest({ cityId: CITY, q: 'центральна', ...input }, SEARCH_LIMITS);

test('AC-27: a cursor continues its own search', () => {
  const first = parse({});
  expect(first).toMatchObject({ offset: 0, limit: 10 });
  const cursor = nextSearchCursor(first, true);
  expect(parse({ cursor }).offset).toBe(10);
  expect(nextSearchCursor(first, false)).toBeNull();
  expect(nextSearchCursor({ ...first, offset: 10_000 }, true)).toBeNull();
});

test.each([
  ['a cursor of another query', { cursor: encodeSearchCursor(CITY, 'інша', 10) }],
  ['a cursor beyond the last page', { cursor: encodeSearchCursor(CITY, 'центральна', 99_999) }],
  ['a broken cursor', { cursor: 'broken' }],
  ['two queries', { q: ['а', 'б'] }],
  ['no query', { q: undefined }],
  ['no city', { cityId: undefined }],
  ['limit 0', { limit: '0' }],
  ['limit 51', { limit: '51' }],
])('AC-NFR-07: %s is refused without repeating it', (_name, input) => {
  let message = '';
  try {
    parse(input);
  } catch (error) {
    const { status, code, detail } = error as { status: number; code: string; detail: string };
    expect({ status, code }).toEqual({ status: 400, code: 'VALIDATION_FAILED' });
    message = detail;
  }
  expect(message).not.toBe('');
  expect(message).not.toContain('центральна');
});
