import { describe, expect, test } from 'vitest';
import { clean } from './report.ts';

describe('stage1-speed: what is written', () => {
  test('AC-08 summary and record hold no password, token, cookie, address or user path', () => {
    const secret = 'b1946ac92492d2347c6235b4d2611184';
    const text = clean(
      `failed at postgres://bk:${secret}@127.0.0.1:1/x for a.b@example.test, token: ${secret}, ` +
        `__Host-session=abc123; in /Users/somebody/code/x.ts and ${secret}`,
    );
    expect(text).not.toMatch(/bk:|b1946|example|abc123|somebody/);
    // The refusal has to name the other system (AC-06).
    const other = 'another disposable system is running: msrp-bktest-speed-aed77916-clamav';
    expect(clean(other)).toBe(other);
    expect(clean('GET /cities/{cityId}/rejection-reasons, "садова", page 5')).toContain('page 5');
  });
});
