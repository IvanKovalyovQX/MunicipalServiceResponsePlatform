import { randomBytes } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import { sha256 } from './secrets.ts';

const ISSUER = 'MSRP';
const PERIOD_SECONDS = 30;
const CODE_COUNT = 10;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const totp = (secret: string, label = '') =>
  new TOTP({ issuer: ISSUER, label, secret, algorithm: 'SHA1', digits: 6, period: PERIOD_SECONDS });

export const newTotpSecret = () => new Secret({ size: 20 }).base32;

export const otpauthUri = (secret: string, email: string) => totp(secret, email).toString();

/** The 30-second step the code belongs to, one step of clock drift each way, or null. */
export function matchTotpStep(secret: string, code: string, now: Date): number | null {
  const token = code.replaceAll(/\s/g, '');
  if (!/^\d{6}$/.test(token)) return null;
  const timestamp = now.getTime();
  const delta = totp(secret).validate({ token, timestamp, window: 1 });
  return delta === null ? null : Math.floor(timestamp / 1000 / PERIOD_SECONDS) + delta;
}

/** 80 random bits in groups of four, without letters that look like digits. */
function newRecoveryCode(): string {
  const letters = [...randomBytes(16)].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');
  return letters.replaceAll(/(.{4})(?=.)/g, '$1-');
}

export function newRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < CODE_COUNT) codes.add(newRecoveryCode());
  return [...codes];
}

/** Accepts the code with or without dashes and in any case. */
export const hashRecoveryCode = (code: string) =>
  sha256(code.toUpperCase().replaceAll(/[^A-Z0-9]/g, ''));
