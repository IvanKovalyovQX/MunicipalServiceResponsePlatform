import { generateKeyPairSync } from 'node:crypto';
import { expect, test } from 'vitest';
import {
  isServiceToken,
  readPrivateKey,
  readPublicKey,
  signAssertion,
  verifyAssertion,
  type StaffActor,
} from './assertion.ts';

const newKeys = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return {
    privateKey: readPrivateKey(
      privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    ),
    publicKey: readPublicKey(publicKey.export({ format: 'der', type: 'spki' }).toString('base64')),
  };
};
const at = (ms: number) => ({ now: () => new Date(Date.parse('2026-12-24T10:00:00Z') + ms) });
const keys = newKeys();
const actor: StaffActor = {
  type: 'STAFF',
  accountId: 'a',
  sessionId: 's',
  sessionStartedAt: '2026-12-24T09:00:00.000Z',
  role: 'EXECUTOR',
  cityId: 'c',
  unitIds: ['u'],
};
const assertion = signAssertion(actor, 'identity-service', keys.privateKey, at(0));
const check = (value: string | undefined, audience = 'identity-service', ms = 0) =>
  verifyAssertion(value, audience, keys.publicKey, at(ms));

test('AC-NFR-08: a valid assertion gives the actor until 60 seconds have passed', () => {
  expect(check(assertion)).toEqual(actor);
  expect(check(assertion, undefined, 59_999)).toEqual(actor);
  expect(check(assertion, undefined, 60_000)).toBeNull();
});

test('AC-NFR-08: an assertion for another service is refused', () => {
  expect(check(assertion, 'complaint-service')).toBeNull();
});

const [body, signature] = assertion.split('.') as [string, string];
const forgedBody = Buffer.from(
  JSON.stringify({
    aud: 'identity-service',
    exp: at(60_000).now().getTime(),
    actor: { ...actor, role: 'PLATFORM_ADMIN' },
  }),
).toString('base64url');
const otherKey = signAssertion(actor, 'identity-service', newKeys().privateKey, at(0));

test.each([
  ['missing', undefined],
  ['empty', ''],
  ['text', 'PLATFORM_ADMIN'],
  ['unsigned', `${body}.`],
  ['changed role with the old signature', `${forgedBody}.${signature}`],
  ['signed with another key', otherKey],
  ['an extra part', `${assertion}.x`],
])('AC-NFR-08: refuses an assertion that is %s', (_name, value) => {
  expect(check(value)).toBeNull();
});

test('compares service credentials exactly', () => {
  expect(isServiceToken('secret', 'secret')).toBe(true);
  expect(isServiceToken('secre', 'secret')).toBe(false);
  expect(isServiceToken(undefined, 'secret')).toBe(false);
});
