import { expect, test } from 'vitest';
import { decideGoogleSignIn } from './google-linking.ts';

const verified = { emailVerified: true };
const unverified = { emailVerified: false };
const confirmed = { id: 'olena', confirmed: true };
const unconfirmed = { id: 'victim', confirmed: false };

test.each([
  ['AC-17: a new address', verified, null, null, { action: 'CREATE' }],
  ['AC-17: a known subject', verified, 'ivan', null, { action: 'SIGN_IN', citizenId: 'ivan' }],
  [
    'AC-17: a known subject wins over another account with the address',
    verified,
    'ivan',
    confirmed,
    { action: 'SIGN_IN', citizenId: 'ivan' },
  ],
  [
    'AC-17: a known subject whose address is no longer verified',
    unverified,
    'ivan',
    null,
    { action: 'SIGN_IN', citizenId: 'ivan' },
  ],
  ['AC-18: a confirmed account', verified, null, confirmed, { action: 'LINK', citizenId: 'olena' }],
  [
    'AC-19: an unconfirmed account',
    verified,
    null,
    unconfirmed,
    { action: 'TAKE_OVER_UNCONFIRMED', citizenId: 'victim' },
  ],
  [
    'AC-20: unverified, account exists',
    unverified,
    null,
    confirmed,
    { action: 'REFUSE_UNVERIFIED' },
  ],
  ['AC-20: unverified, no account', unverified, null, null, { action: 'REFUSE_UNVERIFIED' }],
])('AUTH-06 %s', (_name, profile, linkedId, byEmail, expected) => {
  expect(decideGoogleSignIn(profile, { linkedId, byEmail })).toEqual(expected);
});
