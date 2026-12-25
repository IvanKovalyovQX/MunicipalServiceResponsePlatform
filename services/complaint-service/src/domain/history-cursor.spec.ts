import { expect, test } from 'vitest';
import { NOW } from './fixtures.ts';
import { decodePosition, encodePosition } from './history-cursor.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const position = { group: 1, at: NOW, id: ID } as const;
const raw = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

test('AC-32 HIS-02: a cursor keeps the group, the time and the ID', () => {
  expect(decodePosition('history a', encodePosition('history a', position))).toEqual(position);
});

test.each([
  ['of another list', encodePosition('history b', position)],
  ['garbled', '%%%'],
  ['empty', ''],
  ['not a list', raw({ group: 1 })],
  ['of an unknown group', raw(['history a', 2, 0, ID])],
  ['without an ID', raw(['history a', 1, 0, "' OR 1=1"])],
  ['without a time', raw(['history a', 1, 'now', ID])],
  ['out of range', raw(['history a', 1, 1e17, ID])],
  ['before 1970', raw(['history a', 1, -1, ID])],
  ['too long', raw(['history a', 1, 0, ID, 1])],
])('AC-33: a cursor that is %s is refused', (_name, cursor) => {
  expect(decodePosition('history a', cursor)).toBeNull();
});
