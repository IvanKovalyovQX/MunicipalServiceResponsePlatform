import { randomUUID } from 'node:crypto';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Harness, PASSWORD } from './harness.ts';

let h: Harness;
beforeAll(async () => {
  h = await Harness.create();
});
afterAll(() => h.close());

async function contact(id: string, token = h.tokens.notification) {
  const response = await fetch(`${h.url}/internal/residents/${id}/contact`, {
    headers: { [SERVICE_TOKEN_HEADER]: token },
  });
  const body: unknown = await response.json().catch(() => null);
  return { status: response.status, body, cache: response.headers.get('cache-control') };
}
async function signedIn() {
  const email = await h.resident();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  const { id } = (await browser.get('/me', 200)).body as { id: string };
  return { email, browser, id };
}

test('AC-04 NOT-08 D-10: the contact is the present address and language, and nothing else', async () => {
  const { email, id } = await signedIn();
  for (const locale of ['en', 'uk']) {
    await h.rows(`UPDATE citizen SET locale = '${locale}' WHERE id = '${id}'`);
    const answer = await contact(id);
    expect(answer).toEqual({ status: 200, body: { email, locale }, cache: 'no-store' });
  }
});

test('AC-05 AC-NFR-02 PRV-07: a deleted, an unknown and a staff account have no contact', async () => {
  const { browser, id } = await signedIn();
  expect((await contact(id)).status).toBe(200);
  await browser.call('DELETE', '/me', undefined, 204);
  expect((await contact(id)).status).toBe(410);
  expect((await contact(randomUUID())).status).toBe(410);
  const person = await h.staff('EXECUTOR');
  expect((await contact(person.id)).status).toBe(410);
  expect((await contact('none')).status).toBe(400);
});

test('AC-NFR-02 D-01: only notification-service may ask', async () => {
  const { id } = await signedIn();
  expect((await contact(id)).status).toBe(200);
  for (const token of [h.tokens.gateway, h.tokens.complaint, '']) {
    expect((await contact(id, token)).status).toBe(401);
  }
});

test('spec 5.3: without its database the service answers 503 and names nobody in the log', async () => {
  const { id } = await signedIn();
  const lines: string[] = [];
  const spy = vi
    .spyOn(console, 'error')
    .mockImplementation((line: string) => void lines.push(line));
  await h.rows('ALTER TABLE citizen RENAME TO citizen_away');
  try {
    expect((await contact(id)).status).toBe(503);
  } finally {
    await h.rows('ALTER TABLE citizen_away RENAME TO citizen');
    spy.mockRestore();
  }
  expect(lines.join('\n')).toContain('contact not read');
  expect(lines.join('\n')).not.toContain(id);
  expect((await contact(id)).status).toBe(200);
});
