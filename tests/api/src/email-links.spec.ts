import type { StaffPerson } from './fixtures/people.ts';
import { url } from '../stack/env.ts';
import { linksIn, newestEmail, tokenIn, type Email } from './fixtures/mail.ts';
import {
  activeStaff,
  CITY_A,
  newAddress,
  PASSWORD,
  pendingRequest,
  requestAccess,
  signedInResident,
} from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('AC-78 NOT-06: links of every email lead to the applications, without data', async ({
  root,
}) => {
  const emails: { name: string; address: string; app: string; email: Email }[] = [];
  const add = async (name: string, address: string, count: number, app: string) =>
    emails.push({ name, address, app, email: await newestEmail(address, count) });
  const [citizen, portal] = [url('citizenWeb'), url('servicePortal')];

  const { email: resident } = await signedInResident();
  await add('confirmation', resident, 1, citizen);
  const visitor = await Visitor.open();
  await visitor.post('/auth/register', { email: resident, password: PASSWORD, locale: 'uk' }, 202);
  await add('account exists', resident, 2, citizen);
  await visitor.post('/auth/password/forgot', { email: resident }, 202);
  await add('password reset', resident, 3, citizen);

  const applicant = await requestAccess({ role: 'CONTROLLER', cityId: CITY_A });
  await requestAccess({ role: 'CONTROLLER', cityId: CITY_A, email: applicant });
  await add('request pending', applicant, 1, portal);
  const { id } = await pendingRequest(root, applicant);
  const decision = { decision: 'REJECT', reason: 'Unknown person' };
  await root.post(`/staff/access-requests/${id}/decision`, decision, 200);
  await add('rejected', applicant, 2, portal);

  const person: StaffPerson = await activeStaff(root, { role: 'CONTROLLER', cityId: CITY_A });
  await add('approved', person.email, 1, portal);
  await requestAccess({ role: 'CONTROLLER', cityId: CITY_A, email: person.email });
  await add('staff account exists', person.email, 2, portal);
  await visitor.post('/staff/auth/password/forgot', { email: person.email }, 202);
  await add('staff password reset', person.email, 3, portal);

  expect(emails).toHaveLength(8);
  for (const { name, address, app, email } of emails) {
    const links = linksIn(email);
    if (name !== 'request pending') expect(links, name).not.toEqual([]);
    for (const link of links) {
      expect(new URL(link).origin, name).toBe(app);
      expect(decodeURIComponent(link), name).not.toContain(address);
      expect(link, name).not.toMatch(/petro|koval|%40|@/i);
      // The server never sees the token when the page is opened.
      expect(new URL(link).search, name).toBe('');
    }
    const [html] = [email.HTML.match(/<(img|script|iframe)\b/i)];
    expect(html, `${name} loads nothing`).toBeNull();
  }
});

test('AC-79 NOT-06: a mail scanner does not use up a link', async () => {
  const email = newAddress('scanned');
  const visitor = await Visitor.open();
  await visitor.post('/auth/register', { email, password: PASSWORD, locale: 'uk' }, 202);
  const token = tokenIn(await newestEmail(email));
  for (const path of [`/auth/email/confirm?t=${token}`, `/auth/email/confirm/${token}`]) {
    expect((await visitor.get(path)).status()).toBe(404);
  }
  await visitor.post('/auth/email/confirm', { token, password: PASSWORD }, 200);
});
