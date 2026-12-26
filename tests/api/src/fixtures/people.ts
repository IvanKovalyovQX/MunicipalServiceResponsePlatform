import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { AccessRequest, StaffAccount, StaffRole, Unit } from '@msrp/contracts';
import { TOTP } from 'otpauth';
import { LOGS } from '../../stack/env.ts';
import { emailsTo, newestEmail, tokenIn } from './mail.ts';
import { remember } from './secrets.ts';
import { Visitor, type App } from './visitor.ts';

export const CITY_A = '11111111-1111-4111-8111-111111111111';
export const CITY_B = '22222222-2222-4222-8222-222222222222';
export const PASSWORD = 'Sunny-Harbor-2026';
export const STAFF_PASSWORD = 'Quiet-Meadow-2026';
remember('password', PASSWORD, STAFF_PASSWORD);

export function newAddress(label: string): string {
  const address = `${label}-${randomBytes(6).toString('hex')}@example.test`;
  remember('email', address);
  return address;
}

export const codeFor = (secret: string, timestamp = Date.now()) =>
  new TOTP({ secret, algorithm: 'SHA1', digits: 6, period: 30 }).generate({ timestamp });

export interface Page<T> {
  readonly items: T[];
  readonly nextCursor: string | null;
}

export async function listAll<T>(visitor: Visitor, path: string): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const query = `${path.includes('?') ? '&' : '?'}limit=100${cursor ? `&cursor=${cursor}` : ''}`;
    const page: Page<T> = await visitor.json(visitor.get(path + query, 200));
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

export interface Resident {
  readonly email: string;
  readonly visitor: Visitor;
}

export async function signedInResident(): Promise<Resident> {
  const email = newAddress('resident');
  const visitor = await Visitor.open();
  const credentials = { email, password: PASSWORD };
  await visitor.post('/auth/register', { ...credentials, locale: 'uk' }, 202);
  const token = tokenIn(await newestEmail(email));
  await visitor.post('/auth/email/confirm', { token, password: PASSWORD }, 200);
  await visitor.post('/auth/login', credentials, 200);
  return { email, visitor };
}

/** Emails go out in order. After a later one has arrived, an earlier one would be there too. */
export async function expectNoEmailTo(address: string): Promise<void> {
  await signedInResident();
  expect(await emailsTo(address)).toEqual([]);
}

export const unitsOf = (cityId: string) =>
  Visitor.open().then((visitor) => listAll<Unit>(visitor, `/cities/${cityId}/units`));

export interface NewRequest {
  readonly role: StaffRole;
  readonly cityId: string;
  readonly email?: string;
  readonly locale?: 'uk' | 'en';
  readonly name?: string;
  readonly unitIds?: readonly string[];
}

/** Submits the form and returns the address. Executors get the first unit of the city by default. */
export async function requestAccess({ role, cityId, ...rest }: NewRequest): Promise<string> {
  const { email = newAddress('staff'), locale = 'uk', name = 'Petro Koval' } = rest;
  const [unit] = role === 'EXECUTOR' ? await unitsOf(cityId) : [];
  const visitor = await Visitor.open('servicePortal');
  const unitIds = rest.unitIds ?? (unit ? [unit.id] : undefined);
  const body = { name, email, cityId, role, unitIds, locale };
  await visitor.post('/staff/access-requests', body, 202);
  return email;
}

export async function pendingRequest(approver: Visitor, email: string): Promise<AccessRequest> {
  const requests = await listAll<AccessRequest>(approver, '/staff/access-requests');
  const found = requests.find((request) => request.email === email);
  if (!found) throw new Error('The request is not pending');
  return found;
}

export async function accountOf(approver: Visitor, email: string): Promise<StaffAccount> {
  const accounts = await listAll<StaffAccount>(approver, '/staff/accounts');
  const found = accounts.find((account) => account.email === email);
  if (!found) throw new Error('There is no such staff account');
  return found;
}

/** An approved account whose owner has not set a password. Enough as a target of actions. */
export async function approvedAccount(root: Visitor, request: NewRequest): Promise<StaffAccount> {
  const email = await requestAccess(request);
  const { id } = await pendingRequest(root, email);
  await root.post(`/staff/access-requests/${id}/decision`, { decision: 'APPROVE' }, 200);
  return accountOf(root, email);
}

export interface StaffPerson {
  readonly email: string;
  readonly visitor: Visitor;
  readonly secret: string;
  readonly recoveryCodes: string[];
}

/** First sign-in with 2FA setup. */
export async function enrol(email: string, password: string): Promise<StaffPerson> {
  const visitor = await Visitor.open('servicePortal');
  await visitor.post('/staff/auth/login', { email, password }, 200);
  const { secret } = await visitor.json<{ secret: string }>(
    visitor.post('/staff/auth/2fa/setup', {}, 200),
  );
  const { codes } = await visitor.json<{ codes: string[] }>(
    visitor.post('/staff/auth/2fa/confirm', { code: codeFor(secret) }, 200),
  );
  await visitor.post('/staff/auth/2fa/recovery-codes/acknowledge', {}, 200);
  remember('TOTP key', secret);
  remember('recovery code', ...codes);
  return { email, visitor, secret, recoveryCodes: codes };
}

export async function setFirstPassword(email: string): Promise<void> {
  const token = tokenIn(await newestEmail(email));
  const visitor = await Visitor.open('servicePortal');
  await visitor.post('/staff/auth/password/reset', { token, password: STAFF_PASSWORD }, 204);
}

export async function activeStaff(root: Visitor, request: NewRequest): Promise<StaffPerson> {
  const { email } = await approvedAccount(root, request);
  await setFirstPassword(email);
  return enrol(email, STAFF_PASSWORD);
}

/** A second session. Recovery codes avoid waiting for the next app code. */
export async function signInAgain({ email, recoveryCodes }: StaffPerson): Promise<Visitor> {
  const visitor = await Visitor.open('servicePortal');
  await visitor.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  await visitor.post('/staff/auth/2fa', { recoveryCode: recoveryCodes.pop() }, 200);
  return visitor;
}

const ROOT_COOKIE = fileURLToPath(new URL('../root-session.log', LOGS));
export const saveRoot = (cookie: string) => writeFileSync(ROOT_COOKIE, cookie);
const ROOT_CODES = fileURLToPath(new URL('../root-codes.log', LOGS));
export const saveRootCodes = (codes: readonly string[]) =>
  writeFileSync(ROOT_CODES, codes.join('\n'));
/** For a sign-in of the first platform admin in a browser. Each code works once. */
export function rootRecoveryCode(): string {
  const [code, ...left] = readFileSync(ROOT_CODES, 'utf8').split('\n');
  if (!code) throw new Error('No recovery code is left');
  saveRootCodes(left);
  return code;
}
/** The first platform admin signs in once; all workers use that session. */
export async function rootVisitor(app: App = 'servicePortal'): Promise<Visitor> {
  const visitor = await Visitor.open(app);
  const cookie = `__Host-msrp_staff=${readFileSync(ROOT_COOKIE, 'utf8')}`;
  const call = visitor.call.bind(visitor);
  visitor.call = (method, path, data, expected, headers) =>
    call(method, path, data, expected, { cookie, ...headers });
  return visitor;
}
