import {
  createPrivateKey,
  createPublicKey,
  sign,
  timingSafeEqual,
  createHash,
  verify,
  type KeyObject,
} from 'node:crypto';
import type { StaffRole } from '@msrp/contracts';
import type { Clock } from './clock.ts';

export const ASSERTION_HEADER = 'x-msrp-assertion';
export const SERVICE_TOKEN_HEADER = 'x-msrp-service-token';
export const CLIENT_IP_HEADER = 'x-msrp-client-ip';
const LIFETIME_MS = 60_000;

interface ActorBase {
  readonly accountId: string;
  readonly sessionId: string;
  readonly sessionStartedAt: string;
}
export interface ResidentActor extends ActorBase {
  readonly type: 'RESIDENT';
  readonly emailConfirmed: boolean;
}
export interface StaffActor extends ActorBase {
  readonly type: 'STAFF';
  readonly role: StaffRole;
  readonly cityId: string | null;
  readonly unitIds: readonly string[];
  /** Grows with every change of the access. Missing from an older identity-service. */
  readonly revision?: number;
}
export type Actor = ResidentActor | StaffActor;

interface Payload {
  readonly aud: string;
  readonly exp: number;
  readonly actor: Actor;
}

/** Keys are base64 of the DER form, so that each fits on one line of `.env`. */
export const readPrivateKey = (value: string): KeyObject =>
  createPrivateKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'pkcs8' });
export const readPublicKey = (value: string): KeyObject =>
  createPublicKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'spki' });

/** Issued only by identity-service. States who is calling, for one receiving service. */
export function signAssertion(actor: Actor, audience: string, key: KeyObject, clock: Clock) {
  const payload: Payload = { aud: audience, exp: clock.now().getTime() + LIFETIME_MS, actor };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(null, Buffer.from(body), key).toString('base64url')}`;
}

/** The actor, or null when the assertion is missing, forged, expired or for another service. */
export function verifyAssertion(
  assertion: string | undefined,
  audience: string,
  key: KeyObject,
  clock: Clock,
): Actor | null {
  const [body, signature, ...rest] = (assertion ?? '').split('.');
  if (!body || !signature || rest.length > 0) return null;
  if (!verify(null, Buffer.from(body), key, Buffer.from(signature, 'base64url'))) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as Payload;
  if (payload.aud !== audience || clock.now().getTime() >= payload.exp) return null;
  return payload.actor;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Compares a service credential in constant time. */
export function isServiceToken(received: string | undefined, expected: string): boolean {
  return received !== undefined && timingSafeEqual(digest(received), digest(expected));
}
