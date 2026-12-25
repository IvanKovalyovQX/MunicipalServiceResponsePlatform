import { expect, test } from 'vitest';
import { decideRelease } from './media.ts';
import { EVIDENCE, mediaWith, REPORT } from './media.fixture.ts';

test('AC-53 DF-19: only a file that is attached exactly so is released', () => {
  const report = mediaWith({ attachment: REPORT, expiresAt: null });
  const evidence = mediaWith({ attachment: EVIDENCE, expiresAt: null });
  expect(decideRelease(report, REPORT)).toBe('RELEASE');
  expect(decideRelease(evidence, EVIDENCE)).toBe('RELEASE');
  expect(decideRelease(report, { ...REPORT, complaintId: 'c2' })).toBe('LEAVE');
  expect(decideRelease(evidence, { ...EVIDENCE, resolutionNo: 2 })).toBe('LEAVE');
  expect(decideRelease(evidence, REPORT)).toBe('LEAVE');
  expect(decideRelease(mediaWith(), REPORT)).toBe('LEAVE');
});

test('AC-53 OI-08: the file of a deleted account is removed instead', () => {
  const orphan = mediaWith({ attachment: REPORT, expiresAt: null, ownerId: null });
  expect(decideRelease(orphan, REPORT)).toBe('REMOVE');
  expect(decideRelease(orphan, { ...REPORT, complaintId: 'c2' })).toBe('LEAVE');
});
