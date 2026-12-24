import { expect, test } from '@playwright/test';
import type { Me } from '@msrp/contracts';
import { url } from '../stack/env.ts';
import { emailsTo, newestEmail, tokenIn } from './fixtures/mail.ts';
import { expectNoEmailTo, newAddress, PASSWORD, signedInResident } from './fixtures/people.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

const codeOf = async (response: { json(): Promise<unknown> }) =>
  expectSchema('Problem', await response.json()).code;

test('AC-01 AC-03 AC-06 AUTH-01 AUTH-02: register, get one email, confirm, sign in', async () => {
  const email = newAddress('olena');
  const visitor = await Visitor.open();
  await visitor.post('/auth/register', { email, password: PASSWORD, locale: 'uk' }, 202);
  await visitor.get('/me', 401);
  const letter = await newestEmail(email);
  expect(letter.Subject).toBe('Підтвердьте адресу електронної пошти');

  const credentials = { email, password: PASSWORD };
  const early = await visitor.post('/auth/login', credentials, 401);
  expect(await codeOf(early)).toBe('INVALID_CREDENTIALS');

  const other = await Visitor.open();
  const body = { token: tokenIn(letter), password: PASSWORD };
  await other.post('/auth/email/confirm', body, 200);
  await other.get('/me', 401);
  await visitor.post('/auth/login', credentials, 200);
  const me = expectSchema('Me', await (await visitor.get('/me', 200)).json());
  expect(me).toMatchObject({ email, emailConfirmed: true });
  expect(await codeOf(await other.post('/auth/email/confirm', body, 400))).toBe('TOKEN_INVALID');
  expect(await emailsTo(email)).toHaveLength(1);
});

test('AC-09 DF-08: a wrong password and an unknown address look the same', async () => {
  const { email } = await signedInResident();
  const answers = await Promise.all(
    [email, newAddress('nobody')].map(async (address) => {
      const visitor = await Visitor.open();
      const wrong = { email: address, password: 'wrong-password-1' };
      const response = await visitor.post('/auth/login', wrong, 401);
      const problem = expectSchema('Problem', await response.json());
      return { ...problem, correlationId: '' };
    }),
  );
  expect(answers[0]).toEqual(answers[1]);
  expect(answers[0]?.code).toBe('INVALID_CREDENTIALS');
});

test('AC-11 AUTH-01: a copied cookie stops working after sign-out', async () => {
  const { visitor } = await signedInResident();
  const cookie = `__Host-msrp_resident=${await visitor.cookie('__Host-msrp_resident')}`;
  const thief = await Visitor.open();
  await thief.call('GET', '/me', undefined, 200, { cookie });
  await visitor.post('/auth/logout', {}, 204);
  await thief.call('GET', '/me', undefined, 401, { cookie });
});

test('AC-12 AUTH-03: recovery answers alike and writes only to the owner', async () => {
  const { email } = await signedInResident();
  await newestEmail(email);
  const nobody = newAddress('nobody');
  const visitor = await Visitor.open();
  const known = await visitor.post('/auth/password/forgot', { email }, 202);
  const unknown = await visitor.post('/auth/password/forgot', { email: nobody }, 202);
  expect(await known.text()).toBe(await unknown.text());
  expect((await newestEmail(email, 2)).Subject).toBe('Відновлення пароля');
  await expectNoEmailTo(nobody);
});

/** Goes through the stand-in as a browser would and returns where the visitor lands. */
async function signInWithGoogle(visitor: Visitor, subject: string, email: string) {
  const started = await visitor.get('/auth/google?returnTo=/cities/1', 302);
  const provider = new URL(started.headers().location ?? '');
  const form = new URLSearchParams(provider.search);
  form.set('double_subject', subject);
  form.set('double_email', email);
  form.set('double_verified', 'true');
  const allowed = await fetch(provider.origin + provider.pathname, {
    method: 'POST',
    body: form,
    redirect: 'manual',
  });
  const back = new URL(allowed.headers.get('location') ?? '');
  const path = back.pathname.replace('/api/v1', '') + back.search;
  return (await visitor.get(path, 302)).headers().location;
}

test('AC-17 AUTH-01: Google creates an account once and then opens it', async () => {
  const visitor = await Visitor.open();
  const email = newAddress('ivan');
  const landing = `${url('citizenWeb')}/cities/1`;
  expect(await signInWithGoogle(visitor, email, email)).toBe(landing);
  const first = await visitor.json<Me>(visitor.get('/me', 200));
  expect(first).toMatchObject({ email, emailConfirmed: true });
  await visitor.post('/auth/logout', {}, 204);
  expect(await signInWithGoogle(visitor, email, email)).toBe(landing);
  expect(await visitor.json<Me>(visitor.get('/me', 200))).toEqual(first);
});

test('AC-23 AUTH-04: Diia is not implemented yet', async () => {
  const visitor = await Visitor.open();
  expect(await codeOf(await visitor.post('/auth/diia', {}, 501))).toBe('NOT_IMPLEMENTED');
});

test('AC-27 PRV-07: a resident deletes the account', async () => {
  const { visitor, email } = await signedInResident();
  await visitor.call('DELETE', '/me', undefined, 204);
  await visitor.get('/me', 401);
  await visitor.post('/auth/login', { email, password: PASSWORD }, 401);
});
