import { describe, expect, test } from 'vitest';
import { after, DAY_MS, decideAttach } from './media.ts';
import { EVIDENCE, mediaWith, NOW, REPORT, WISH } from './media.fixture.ts';

describe('AC-50 DF-07: an unattached file', () => {
  test.each([
    ['READY', 'ATTACH'],
    ['PROCESSING', 'ATTACH'],
    ['UPLOADING', 'CONFLICT'],
    ['FAILED', 'CONFLICT'],
  ] as const)('%s: %s', (status, expected) => {
    expect(decideAttach(mediaWith({ status }), WISH, NOW)).toBe(expected);
  });

  test('an unknown or removed file', () => {
    expect(decideAttach(undefined, WISH, NOW)).toBe('NOT_FOUND');
  });
  test('a file counts as gone from the moment it expires', () => {
    expect(decideAttach(mediaWith({ expiresAt: NOW }), WISH, NOW)).toBe('NOT_FOUND');
    expect(decideAttach(mediaWith({ expiresAt: after(NOW, 1) }), WISH, NOW)).toBe('ATTACH');
  });
  test('a file of another city', () => {
    expect(decideAttach(mediaWith({ cityId: 'b' }), WISH, NOW)).toBe('CONFLICT');
  });
});

describe('AC-49 AC-50 DF-11: an attached file', () => {
  const attached = mediaWith({ attachment: REPORT, expiresAt: null });

  test('the same wish changes nothing, in any status and after the account is gone', () => {
    expect(decideAttach(attached, WISH, after(NOW, 40 * DAY_MS))).toBe('ALREADY');
    expect(decideAttach({ ...attached, status: 'FAILED' }, WISH, NOW)).toBe('ALREADY');
    expect(decideAttach({ ...attached, ownerId: null }, WISH, NOW)).toBe('ALREADY');
  });
  test('another complaint, closure or purpose', () => {
    const other = { ...WISH, attachment: { ...REPORT, complaintId: 'c2' } };
    expect(decideAttach(attached, other, NOW)).toBe('CONFLICT');
    const evidence = mediaWith({ attachment: EVIDENCE, expiresAt: null });
    const second = { ...WISH, attachment: { ...EVIDENCE, resolutionNo: 2 } };
    expect(decideAttach(evidence, second, NOW)).toBe('CONFLICT');
    expect(decideAttach(evidence, WISH, NOW)).toBe('CONFLICT');
  });
});
