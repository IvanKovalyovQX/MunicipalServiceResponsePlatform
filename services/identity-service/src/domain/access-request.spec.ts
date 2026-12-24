import { expect, test } from 'vitest';
import { checkAccessRequest } from './access-request.ts';

const valid = {
  name: 'Petro Koval',
  email: 'petro@example.test',
  role: 'EXECUTOR',
  unitIds: ['u1'],
} as const;

test.each([
  ['1 character', 'P'],
  ['100 characters', 'п'.repeat(100)],
])('AC-32 STF-01: accepts a name of %s', (_name, name) => {
  expect(checkAccessRequest({ ...valid, name })).toMatchObject({ name });
});

test.each([
  ['an empty name', { name: '' }, 'name', 'REQUIRED'],
  ['a name of spaces', { name: '   ' }, 'name', 'REQUIRED'],
  ['a name of 101 characters', { name: 'a'.repeat(101) }, 'name', 'TOO_LONG'],
  ['a name with a line break', { name: 'P\r\nBcc: x' }, 'name', 'INVALID'],
  ['a wrong email', { email: 'not-an-email' }, 'email', 'INVALID'],
  ['an executor without units', { unitIds: [] }, 'unitIds', 'REQUIRED'],
])('AC-32 STF-01: refuses %s', (_name, change, field, reason) => {
  expect(checkAccessRequest({ ...valid, ...change })).toEqual([{ field, reason }]);
});

test('STF-01: reports every problem at once and cleans valid values', () => {
  expect(checkAccessRequest({ ...valid, name: '', email: '', unitIds: [] })).toHaveLength(3);
  expect(checkAccessRequest({ ...valid, name: ' P ', email: 'P@Example.test' })).toMatchObject({
    name: 'P',
    email: 'p@example.test',
  });
});

test('ROLE-01: a controller needs no units', () => {
  const controller = { ...valid, role: 'CONTROLLER', unitIds: [] } as const;
  expect(checkAccessRequest(controller)).toMatchObject({ role: 'CONTROLLER' });
});
