import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { hashPassword, LinkTokens, TotpCipher, verifyPassword } from './secrets.ts';
import { hashRecoveryCode, matchTotpStep, newRecoveryCodes, otpauthUri } from './totp.ts';

test('AUTH-01: a password hash is salted and matches only its password', async () => {
  const [one, two] = await Promise.all([
    hashPassword('Sunny-Harbor-2026'),
    hashPassword('Sunny-Harbor-2026'),
  ]);
  expect(one).not.toBe(two);
  expect(one).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  expect(await verifyPassword('Sunny-Harbor-2026', one)).toBe(true);
  expect(await verifyPassword('sunny-harbor-2026', one)).toBe(false);
  expect(await verifyPassword('Sunny-Harbor-2026', null)).toBe(false);
});

test('DF-06: a link token works for one request and one kind', () => {
  const tokens = new LinkTokens('key');
  const id = randomUUID();
  const token = tokens.create(id, 'password-reset');
  expect(tokens.create(id, 'password-reset')).toBe(token);
  expect(tokens.readId(token)).toBe(id);
  expect(tokens.matches(token, id, 'password-reset')).toBe(true);
  expect(tokens.matches(token, id, 'email-confirmation')).toBe(false);
  expect(tokens.matches(token, id, 'staff-password-reset')).toBe(false);
  expect(tokens.matches(`${token}x`, id, 'password-reset')).toBe(false);
  expect(new LinkTokens('other').matches(token, id, 'password-reset')).toBe(false);
  for (const broken of ['', '.', 'x.y', "' OR 1=1"]) expect(tokens.readId(broken)).toBeNull();
});

test('STF-05: an encrypted authenticator key opens only for its owner and key', () => {
  const key = randomBytes(32).toString('base64url');
  const cipher = new TotpCipher(key, '1');
  const stored = cipher.encrypt('SECRET', 'staff-1');
  expect(stored).not.toContain('SECRET');
  expect(cipher.decrypt(stored, '1', 'staff-1')).toBe('SECRET');
  expect(() => cipher.decrypt(stored, '1', 'staff-2')).toThrow();
  expect(() => cipher.decrypt(stored, '2', 'staff-1')).toThrow();
  expect(() => new TotpCipher('short', '1')).toThrow();
});

/** RFC 6238 appendix B, SHA-1, last six digits. */
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const at = (seconds: number) => new Date(seconds * 1000);

test.each([
  [59, '287082'],
  [1111111109, '081804'],
  [1234567890, '005924'],
  [20000000000, '353130'],
])('AC-46 STF-04: RFC 6238 vector at %i s', (seconds, code) => {
  expect(matchTotpStep(RFC_SECRET, code, at(seconds))).toBe(Math.floor(seconds / 30));
});

test('AC-46 STF-04: accepts one step of clock drift each way and no more', () => {
  const step = 41152263;
  const code = '005924';
  expect(matchTotpStep(RFC_SECRET, code, at((step - 1) * 30))).toBe(step);
  expect(matchTotpStep(RFC_SECRET, code, at((step + 1) * 30))).toBe(step);
  expect(matchTotpStep(RFC_SECRET, code, at((step - 2) * 30))).toBeNull();
  expect(matchTotpStep(RFC_SECRET, code, at((step + 2) * 30))).toBeNull();
  expect(matchTotpStep(RFC_SECRET, '005 924', at(step * 30))).toBe(step);
  for (const bad of ['', '5924', 'abcdef', '0059245']) {
    expect(matchTotpStep(RFC_SECRET, bad, at(step * 30))).toBeNull();
  }
});

test('AC-44 STF-05: ten different recovery codes, readable without dashes or case', () => {
  const codes = newRecoveryCodes();
  expect(new Set(codes).size).toBe(10);
  expect(codes[0]).toMatch(/^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
  const [code = ''] = codes;
  expect(hashRecoveryCode(code.toLowerCase().replaceAll('-', ' '))).toBe(hashRecoveryCode(code));
});

test('AC-44 STF-05: the QR content names the platform and the account', () => {
  const uri = new URL(otpauthUri(RFC_SECRET, 'ex@example.test'));
  expect(uri.protocol).toBe('otpauth:');
  expect(uri.searchParams.get('secret')).toBe(RFC_SECRET);
  expect(uri.searchParams.get('issuer')).toBe('MSRP');
});
