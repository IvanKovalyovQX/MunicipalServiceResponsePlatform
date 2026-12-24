import { newestEmail, tokenIn } from './fixtures/mail.ts';
import { activeStaff, CITY_A, PASSWORD, STAFF_PASSWORD } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('AC-64 AC-65 ROLE-04: one person, two separate accounts', async ({ root }) => {
  const { email, visitor } = await activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A });
  await visitor.get('/me', 401);
  await visitor.post('/auth/register', { email, password: PASSWORD, locale: 'uk' }, 202);
  // The first email to this address was about the staff account.
  const token = tokenIn(await newestEmail(email, 2));
  await visitor.post('/auth/email/confirm', { token, password: PASSWORD }, 200);

  const guest = await Visitor.open();
  await guest.post('/auth/login', { email, password: STAFF_PASSWORD }, 401);
  await guest.post('/staff/auth/login', { email, password: PASSWORD }, 401);
  await guest.post('/auth/login', { email, password: PASSWORD }, 200);
  await guest.get('/staff/me', 401);
  await guest.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);

  // Both sessions in one browser: ending one keeps the other.
  await visitor.post('/auth/login', { email, password: PASSWORD }, 200);
  await visitor.get('/me', 200);
  await visitor.post('/auth/logout', {}, 204);
  await visitor.get('/me', 401);
  await visitor.get('/staff/me', 200);
  await visitor.post('/auth/login', { email, password: PASSWORD }, 200);
  await visitor.post('/staff/auth/logout', {}, 204);
  await visitor.get('/staff/me', 401);
  await visitor.get('/me', 200);

  // A session value does not work under the name of the other cookie.
  const value = await visitor.cookie('__Host-msrp_resident');
  const swapped = await Visitor.open();
  const cookie = `__Host-msrp_staff=${value}`;
  await swapped.call('GET', '/staff/me', undefined, 401, { cookie });
  expect(value).toBeTruthy();
});
