import { expect, test } from 'vitest';
import { preventsOpening } from './map-error.ts';

test.each([
  ['AC-NFR-12 MAP-04: a failed tile leaves the map', { ofTile: true, opened: true }, false],
  ['AC-NFR-12: so does the first tile', { ofTile: true, opened: false }, false],
  ['AC-NFR-12: so does a later error', { ofTile: false, opened: true }, false],
  ['AC-38: an archive that cannot be opened replaces it', { ofTile: false, opened: false }, true],
])('%s', (_name, failure, expected) => {
  expect(preventsOpening(failure)).toBe(expected);
});
