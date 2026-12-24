import { expect, test } from 'vitest';
import { parseNotice } from './notice.ts';

const ORIGINS = ['http://localhost:5173', 'http://localhost:5174'];
const valid = {
  template: 'staff-access-approved',
  recipient: 'olena.o+tag@example.test',
  locale: 'uk',
  links: { primary: 'http://localhost:5174/set-password#t=id.signature' },
  linkValidHours: 72,
};

test.each([
  valid,
  {
    ...valid,
    template: 'account-exists',
    links: { primary: 'http://localhost:5173/sign-in', secondary: 'http://localhost:5173/x' },
  },
  { template: 'staff-request-pending', recipient: 'a@b.test', locale: 'en', links: {} },
  { ...valid, template: 'staff-access-rejected', reason: 'Unknown person' },
])('accepts $template', (value) => {
  expect(parseNotice(value, ORIGINS)).toEqual(value);
});

test('ignores a field added later', () => {
  expect(parseNotice({ ...valid, added: 1 }, ORIGINS)).toEqual(valid);
});

test.each<[string, unknown]>([
  ['no object', null],
  ['an array', []],
  ['no links', { ...valid, links: undefined }],
  ['an unknown template', { ...valid, template: 'toString' }],
  ['an unknown language', { ...valid, locale: 'fr' }],
  ['no recipient', { ...valid, recipient: undefined }],
  ['a line break in the recipient', { ...valid, recipient: 'a@b.test\r\nBcc: c@d.test' }],
  ['two recipients', { ...valid, recipient: 'a@b.test,c@d.test' }],
  ['a name in the recipient', { ...valid, recipient: 'Olena <a@b.test>' }],
  ['a zero validity period', { ...valid, linkValidHours: 0 }],
  ['a validity period as text', { ...valid, linkValidHours: '72' }],
  ['a reason that is not text', { ...valid, reason: {} }],
  ['a link that is not a URL', { ...valid, links: { primary: '/sign-in' } }],
  ['a link that is not text', { ...valid, links: { primary: 1 } }],
])('refuses %s without repeating the value', (_name, value) => {
  expect(() => parseNotice(value, ORIGINS)).toThrow(/^INVALID_NOTICE$/);
});

test.each(['https://evil.test/sign-in', 'http://localhost:51730/', 'javascript:alert(1)'])(
  'AC-78 NOT-06: refuses a link outside the two applications: %s',
  (primary) => {
    expect(() => parseNotice({ ...valid, links: { primary } }, ORIGINS)).toThrow('INVALID_NOTICE');
  },
);
