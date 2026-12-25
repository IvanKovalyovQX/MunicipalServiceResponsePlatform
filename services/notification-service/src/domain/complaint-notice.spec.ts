import type { ComplaintEmail } from '@msrp/contracts/internal';
import { expect, test } from 'vitest';
import { parseComplaintEmail, parseContact, parseRecipients } from './complaint-notice.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const name = { uk: 'Назва', en: 'Name' };
const full: ComplaintEmail = {
  ...{ role: 'AUTHOR', category: name, submittedAt: '2026-12-24T22:30:00Z', number: 7 },
  ...{ timeZone: 'Europe/Kyiv', object: { title: name, detail: null }, reason: name },
  ...{ closedAt: '2026-12-25T10:00:00Z', rejectedAt: '2026-12-25T10:00:00Z' },
};

test('AC-03 D-05: what a reader may not see is dropped, even when it is sent', () => {
  const answer = { ...full, role: 'SUBSCRIBER', description: 'MARKER-4471' };
  expect(Object.keys(parseComplaintEmail(answer, 'rejected')).sort()).toEqual(
    ['category', 'reason', 'rejectedAt', 'role', 'submittedAt', 'timeZone'].sort(),
  );
  const closed = parseComplaintEmail(answer, 'closed');
  expect(closed).not.toHaveProperty('number');
  expect(closed).toHaveProperty('object');
});

test.each([
  ['no body', null],
  ['no role', { ...full, role: undefined }],
  ['a subscriber of a submission', { ...full, role: 'SUBSCRIBER' }],
  ['no number', { ...full, number: undefined }],
  ['an unknown time zone', { ...full, timeZone: 'Nowhere/City' }],
  ['a wrong time', { ...full, submittedAt: 'today' }],
  ['a name in one language', { ...full, category: { uk: 'Назва' } }],
  ['no object', { ...full, object: undefined }],
])('spec 4.3: content with %s is a failed attempt', (_, answer) => {
  expect(parseComplaintEmail(full, 'received')).toMatchObject({ number: 7 });
  expect(() => parseComplaintEmail(answer, 'received')).toThrow('INVALID_CONTENT');
});

test('spec 4.3: lists and contacts are checked, and a resident is named once', () => {
  const author = { residentId: ID, role: 'AUTHOR' };
  expect(parseRecipients({ recipients: [author, author] })).toEqual([ID]);
  for (const wrong of [
    {},
    { recipients: [{ residentId: ID }] },
    { recipients: [{ ...author, residentId: 'x' }] },
  ]) {
    expect(() => parseRecipients(wrong)).toThrow('INVALID_RECIPIENTS');
  }
  const contact = { email: 'olena@example.test', locale: 'uk' };
  expect(parseContact({ ...contact, name: 'Olena' })).toEqual(contact);
  for (const wrong of [
    { ...contact, email: 'a@example.test, b@example.test' },
    { ...contact, email: 'a@example.test\r\nBcc: b@example.test' },
    { ...contact, locale: 'fr' },
  ]) {
    expect(() => parseContact(wrong)).toThrow('INVALID_CONTACT');
  }
});
