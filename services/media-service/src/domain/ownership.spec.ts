import { expect, test } from 'vitest';
import { decideAttach, fitsPurpose } from './media.ts';
import { EVIDENCE, mediaWith, NOW, REPORT, WISH } from './media.fixture.ts';

test.each([
  ['another resident', { type: 'RESIDENT', id: 'r2' }],
  ['a staff account with the same ID', { type: 'STAFF', id: 'r1' }],
] as const)('AC-10 ROLE-02: a file looks unknown to %s', (_name, owner) => {
  expect(decideAttach(mediaWith(), { ...WISH, owner }, NOW)).toBe('NOT_FOUND');
  // Also when the file is attached exactly as asked for.
  const attached = mediaWith({ attachment: REPORT, expiresAt: null });
  expect(decideAttach(attached, { ...WISH, owner }, NOW)).toBe('NOT_FOUND');
});

test.each([
  ['RESIDENT', REPORT, true],
  ['RESIDENT', EVIDENCE, false],
  ['RESIDENT', { ...REPORT, resolutionNo: 1 }, false],
  ['STAFF', EVIDENCE, true],
  ['STAFF', { ...EVIDENCE, resolutionNo: null }, false],
  ['STAFF', REPORT, false],
] as const)('AC-51 LIF-05: %s may attach %o: %s', (type, attachment, expected) => {
  expect(fitsPurpose(type, attachment)).toBe(expected);
});
