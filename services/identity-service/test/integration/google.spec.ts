import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createGoogleDouble } from 'google-double';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { GoogleProvider } from '../../src/infrastructure/google-provider.ts';
import { Harness, newAddress, PASSWORD, type Browser } from './harness.ts';

const client = { clientId: 'test-client', clientSecret: 'test-secret' };
const CALLBACK = 'http://gateway.test/api/v1/auth/google/callback';
let h: Harness;
let withoutGoogle: Harness;
let double: Server;
beforeAll(async () => {
  // The issuer must be known before the server is made, so the port is reserved first.
  const reserved = createGoogleDouble({ ...client, issuer: 'http://x', redirectUri: CALLBACK });
  await new Promise<void>((resolve) => reserved.listen(0, '127.0.0.1', resolve));
  const { port } = reserved.address() as AddressInfo;
  await new Promise((resolve) => reserved.close(resolve));
  const issuer = `http://127.0.0.1:${port}`;
  double = createGoogleDouble({ ...client, issuer, redirectUri: CALLBACK });
  await new Promise<void>((resolve) => double.listen(port, '127.0.0.1', resolve));
  const google = new GoogleProvider({ ...client, issuer, callbackUrl: CALLBACK, allowHttp: true });
  [h, withoutGoogle] = await Promise.all([Harness.create({ google }), Harness.create()]);
});
afterAll(async () => {
  await Promise.all([h.close(), withoutGoogle.close()]);
  double.close();
});

interface Profile {
  readonly subject: string;
  readonly email: string;
  readonly verified?: boolean;
  readonly action?: 'allow' | 'cancel';
}

/** Up to the address where Google sends the browser back. */
async function authorize(browser: Browser, profile: Profile, query = ''): Promise<string> {
  const started = await browser.get(`/auth/google${query}`, 302);
  const url = new URL(started.headers.get('location') ?? '');
  const form = new URLSearchParams(url.search);
  form.set('double_subject', profile.subject);
  form.set('double_email', profile.email);
  if (profile.verified ?? true) form.set('double_verified', 'true');
  form.set('double_action', profile.action ?? 'allow');
  const res = await fetch(url.origin + url.pathname, {
    method: 'POST',
    body: form,
    redirect: 'manual',
  });
  const back = new URL(res.headers.get('location') ?? '');
  return back.pathname.replace('/api/v1', '') + back.search;
}

async function signIn(browser: Browser, profile: Profile, query = ''): Promise<string> {
  const reply = await browser.get(await authorize(browser, profile, query), 302);
  return reply.headers.get('location') ?? '';
}
const FAILED = 'http://citizen.test/sign-in?error=OAUTH_FAILED';

test('AC-17 AUTH-01: the same Google profile opens the same account', async () => {
  const profile = { subject: 'g-1', email: newAddress('ivan') };
  const browser = h.browser();
  expect(await signIn(browser, profile, '?returnTo=/cities/1&locale=en')).toBe(
    'http://citizen.test/cities/1',
  );
  const first = (await browser.get('/me', 200)).body;
  expect(first).toMatchObject({ emailConfirmed: true, locale: 'en', email: profile.email });
  await browser.post('/auth/logout', {}, 204);
  await signIn(browser, profile);
  expect((await browser.get('/me', 200)).body.id).toBe(first.id);
});

test('AC-18 AUTH-06: a verified address joins the confirmed account', async () => {
  const email = await h.resident();
  const browser = h.browser();
  await signIn(browser, { subject: 'g-2', email: email.toUpperCase() });
  expect((await browser.get('/me', 200)).body.email).toBe(email);
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
});

test('AC-19 DF-12: an account prepared by someone else is taken over safely', async () => {
  const email = newAddress('victim');
  const password = 'Attacker-Pass-2026';
  const attacker = h.browser();
  await attacker.post('/auth/register', { email, password, locale: 'uk' }, 202);
  const token = await h.linkToken();
  const owner = h.browser();
  await signIn(owner, { subject: 'g-3', email });
  expect((await owner.get('/me', 200)).body.emailConfirmed).toBe(true);
  await attacker.post('/auth/login', { email, password }, 401);
  await attacker.post('/auth/email/confirm', { token, password }, 400);
});

test('AC-20 AUTH-06: an unverified address signs nobody in', async () => {
  const known = await h.resident();
  const fresh = newAddress();
  for (const email of [known, fresh]) {
    const browser = h.browser();
    const location = await signIn(browser, { subject: `g-${email}`, email, verified: false });
    expect(location).toBe('http://citizen.test/sign-in?error=GOOGLE_EMAIL_UNVERIFIED');
    expect(browser.cookies.size).toBe(0);
  }
  await h.browser().post('/auth/login', { email: known, password: PASSWORD }, 200);
  expect(await h.rows(`SELECT 1 FROM citizen WHERE email = '${fresh}'`)).toEqual([]);
});

test('AC-21 AUTH-01: cancelled, invented and stolen callbacks sign nobody in', async () => {
  const profile = { subject: 'g-4', email: newAddress() };
  const browser = h.browser();
  expect(await signIn(browser, { ...profile, action: 'cancel' })).toBe(FAILED);
  expect(await signIn(browser, { ...profile, action: 'cancel' }, '?returnTo=/cities/1')).toBe(
    `${FAILED}&returnTo=%2Fcities%2F1`,
  );
  const invented = '/auth/google/callback?state=invented&code=invented';
  expect((await browser.get(invented, 302)).headers.get('location')).toBe(FAILED);
  await browser.get('/auth/google', 302);
  expect((await browser.get(invented, 302)).headers.get('location')).toBe(FAILED);
  // A callback address made in one browser does not work in another one.
  const callback = await authorize(browser, profile);
  const victim = h.browser();
  await victim.get('/auth/google', 302);
  expect((await victim.get(callback, 302)).headers.get('location')).toBe(FAILED);
  expect([browser.cookies.has('__Host-msrp_resident'), victim.cookies.size]).toEqual([false, 0]);
});

test('AUTH-05: the return path cannot lead to another site', async () => {
  const profile = { subject: 'g-5', email: newAddress() };
  for (const path of ['https://evil.test/', '//evil.test', '/\\evil.test']) {
    const query = `?returnTo=${encodeURIComponent(path)}`;
    expect(await signIn(h.browser(), profile, query)).toBe('http://citizen.test/');
  }
});

test('AC-16 AUTH-03: recovery gives a Google-only account a password', async () => {
  const email = newAddress();
  await signIn(h.browser(), { subject: 'g-6', email });
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 401);
  await h.browser().post('/auth/password/forgot', { email }, 202);
  const body = { token: await h.linkToken(), password: PASSWORD };
  await h.browser().post('/auth/password/reset', body, 204);
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
});

test('AC-22 DF-30: without settings Google does not exist', async () => {
  const browser = withoutGoogle.browser();
  await browser.get('/auth/google', 404);
  await browser.get('/auth/google/callback', 404);
  expect((await browser.get('/auth/providers', 200)).body).toEqual({ google: false, diia: false });
  expect((await browser.post('/auth/diia')).status).toBe(501);
});

test('AC-27 AC-28 PRV-07: deletion unlinks Google, and the same profile starts a new account', async () => {
  const email = await h.resident();
  const profile = { subject: `g-${email}`, email };
  const [one, two] = [h.browser(), h.browser()];
  await signIn(one, profile);
  await two.post('/auth/login', { email, password: PASSWORD }, 200);
  const { id } = (await one.get('/me', 200)).body as { id: string };
  const links = () => h.rows(`SELECT 1 FROM citizen_identity WHERE citizen_id = '${id}'`);
  expect(await links()).toHaveLength(1);

  await one.call('DELETE', '/me', undefined, 204);
  await two.get('/me', 401);
  expect(await links()).toEqual([]);

  const again = h.browser();
  await signIn(again, profile);
  const me = (await again.get('/me', 200)).body;
  expect(me).toMatchObject({ email, emailConfirmed: true });
  expect(me.id).not.toBe(id);
});
