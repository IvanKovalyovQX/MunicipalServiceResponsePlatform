import type { AccessRequest, StaffMe } from '@msrp/contracts';
import { newestEmail } from './fixtures/mail.ts';
import {
  accountOf,
  activeStaff,
  CITY_A,
  CITY_B,
  codeFor,
  enrol,
  expectNoEmailTo,
  listAll,
  newAddress,
  pendingRequest,
  requestAccess,
  setFirstPassword,
  signInAgain,
  STAFF_PASSWORD,
  unitsOf,
} from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

const decide = (approver: Visitor, id: string, body: object, expected: number) =>
  approver.post(`/staff/access-requests/${id}/decision`, body, expected);
const me = async (visitor: Visitor): Promise<StaffMe> =>
  expectSchema('StaffMe', await (await visitor.get('/staff/me', 200)).json());

test('AC-31 STF-01: the form offers five departments in each district of one city', async () => {
  const units = await unitsOf(CITY_A);
  expect(units).toHaveLength(10);
  const other = new Set((await unitsOf(CITY_B)).map(({ id }) => id));
  expect(units.filter(({ id }) => other.has(id))).toEqual([]);
  expect(units.map(({ name }) => name.en)).toContain('Electrical service, West District');
});

test('AC-32 STF-01: wrong fields are named and nothing is stored', async ({ root }) => {
  const [foreign] = await unitsOf(CITY_B);
  const visitor = await Visitor.open('servicePortal');
  const good = {
    name: 'P',
    email: newAddress('wrong-form'),
    cityId: CITY_A,
    role: 'CONTROLLER',
    locale: 'uk',
  };
  const cases: [string, object][] = [
    ['name', { ...good, name: '' }],
    ['name', { ...good, name: 'x'.repeat(101) }],
    ['email', { ...good, email: 'not-an-email' }],
    ['role', { ...good, role: undefined }],
    ['cityId', { ...good, cityId: undefined }],
    ['unitIds', { ...good, role: 'EXECUTOR' }],
    ['unitIds', { ...good, role: 'EXECUTOR', unitIds: [foreign?.id] }],
  ];
  for (const [field, body] of cases) {
    const response = await visitor.post('/staff/access-requests', body, 400);
    const problem = expectSchema('Problem', await response.json());
    expect(problem.code, field).toBe('VALIDATION_FAILED');
    expect(problem.errors?.map((error) => error.field)).toEqual([field]);
  }
  const pending = await listAll<AccessRequest>(root, '/staff/access-requests');
  expect(pending.filter(({ email }) => email === good.email)).toEqual([]);
});

test('AC-33 STF-02: an applicant cannot sign in or recover a password', async () => {
  const email = await requestAccess({ role: 'EXECUTOR', cityId: CITY_A });
  const visitor = await Visitor.open('servicePortal');
  const response = await visitor.post(
    '/staff/auth/login',
    { email, password: STAFF_PASSWORD },
    401,
  );
  expect(await response.json()).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  await visitor.post('/staff/auth/password/forgot', { email }, 202);
  await expectNoEmailTo(email);
});

test('AC-35 AC-38 AC-46 STF-03: a portal admin approves for own city only', async ({ root }) => {
  const admin = await activeStaff(root, { role: 'PORTAL_ADMIN', cityId: CITY_A });
  const own = await requestAccess({ role: 'EXECUTOR', cityId: CITY_A });
  const foreign = await requestAccess({ role: 'CONTROLLER', cityId: CITY_B });
  const listed = await listAll<AccessRequest>(admin.visitor, '/staff/access-requests');
  const emails = listed.map(({ email }) => email);
  expect(emails).toContain(own);
  expect(emails).not.toContain(foreign);
  const { id } = await pendingRequest(admin.visitor, own);
  await decide(admin.visitor, id, { decision: 'APPROVE', role: 'PORTAL_ADMIN' }, 403);

  const unit = (await unitsOf(CITY_A)).find(({ name }) => name.en.startsWith('Plumbing'));
  await decide(admin.visitor, id, { decision: 'APPROVE', unitIds: [unit?.id] }, 200);
  await decide(admin.visitor, id, { decision: 'APPROVE' }, 409);
  await setFirstPassword(own);
  const { visitor } = await enrol(own, STAFF_PASSWORD);
  expect(await me(visitor)).toMatchObject({
    name: 'Petro Koval',
    role: 'EXECUTOR',
    city: { id: CITY_A },
    units: [{ ...unit, state: 'ACTIVE' }],
  });
});

test('AC-39 DF-16: a platform admin has no city', async ({ root }) => {
  const { visitor } = await activeStaff(root, { role: 'PLATFORM_ADMIN', cityId: CITY_A });
  expect(await me(visitor)).toMatchObject({ role: 'PLATFORM_ADMIN', city: null, units: [] });
});

test('AC-36 AC-76 NOT-05: the decision comes in the language of the request', async ({ root }) => {
  const email = await requestAccess({ role: 'EXECUTOR', cityId: CITY_A, locale: 'en' });
  const { id } = await pendingRequest(root, email);
  await decide(root, id, { decision: 'REJECT', reason: 'Unknown person' }, 200);
  const letter = await newestEmail(email);
  expect(letter.Text).toContain('Unknown person');
  expect(letter.Subject).toMatch(/^[\x20-\x7e]+$/);
});

test('AC-43 STF-04: the password alone opens nothing', async ({ root }) => {
  const person = await activeStaff(root, { role: 'PORTAL_ADMIN', cityId: CITY_A });
  const visitor = await Visitor.open('servicePortal');
  const { email } = person;
  const login = await visitor.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  expect(await login.json()).toEqual({ next: 'VERIFY' });
  await visitor.get('/staff/me', 401);
  await visitor.get('/staff/access-requests', 401);
  // The code of the setup was used in the same half minute.
  await visitor.post('/staff/auth/2fa', { code: codeFor(person.secret) }, 401);
  await visitor.post('/staff/auth/2fa', { recoveryCode: person.recoveryCodes.pop() }, 200);
  await visitor.get('/staff/access-requests', 200);
});

test('AC-54 AC-58 STF-06: role changes and blocking act on the next request', async ({ root }) => {
  const person = await activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A });
  const second = await signInAgain(person);
  const { id } = await accountOf(root, person.email);
  await root.call('PUT', `/staff/accounts/${id}/role`, { role: 'CONTROLLER' }, 200);
  expect(await me(person.visitor)).toMatchObject({ role: 'CONTROLLER', units: [] });
  await root.post(`/staff/accounts/${id}/block`, {}, 200);
  for (const visitor of [person.visitor, second]) await visitor.get('/staff/me', 401);
  const { email } = person;
  await second.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 401);
});
