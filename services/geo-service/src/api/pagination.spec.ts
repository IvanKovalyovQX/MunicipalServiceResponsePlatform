import { ProblemError } from '@msrp/service-kit';
import { expect, test } from 'vitest';
import { encodeCursor, parsePageRequest, parseUuid } from './pagination.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';

test('defaults to the first page of 50', () => {
  expect(parsePageRequest({})).toEqual({ afterId: null, limit: 50 });
});

test('a cursor survives a round trip', () => {
  expect(parsePageRequest({ cursor: encodeCursor(ID) }).afterId).toBe(ID);
});

test.each(['1', '100'])('accepts limit %s', (limit) => {
  expect(parsePageRequest({ limit }).limit).toBe(Number(limit));
});

test.each(['0', '101', '-1', '1.5', 'ten', '', ['5']])('refuses limit %s', (limit) => {
  expect(() => parsePageRequest({ limit })).toThrow(ProblemError);
});

test.each(['', 'not-a-cursor', ['a'], { a: 'b' }])('refuses cursor %s', (cursor) => {
  expect(() => parsePageRequest({ cursor })).toThrow(ProblemError);
});

test('refuses an ID that is not a UUID', () => {
  expect(() => parseUuid('cityId', "1' OR '1'='1")).toThrow(ProblemError);
});
