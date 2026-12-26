import { expect, test } from 'vitest';
import { allowedOrigins } from './origins.ts';

const OLD = 'http://localhost:5173,http://localhost:5174';

test('stage1-admin-categories AC-01 D-22: an old list of origins gets that of the panel', () => {
  const before = OLD.split(',');
  const wanted = [...before, 'http://localhost:5175'];
  expect(allowedOrigins(OLD, 'http://localhost:5175')).toEqual(wanted);
  expect(allowedOrigins(OLD, 'http://localhost:5175/cities/')).toEqual(wanted);
  expect(allowedOrigins(wanted.join(','), 'http://localhost:5175')).toEqual(wanted);
  const secure = allowedOrigins(OLD, 'https://admin.example.test:443/');
  expect(secure).toEqual([...before, 'https://admin.example.test']);
});

test.each(['', 'admin', 'localhost:5175', 'data:text/html,x', 'null'])(
  'stage1-admin-categories AC-01: the gateway does not start with the address %j',
  (address) => {
    expect(() => allowedOrigins(OLD, address)).toThrow();
  },
);
