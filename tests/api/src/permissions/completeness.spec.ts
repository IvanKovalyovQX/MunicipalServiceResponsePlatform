import { expect, test } from '@playwright/test';
import { document } from '../openapi.ts';
import { MATRIX, type Operation } from './matrix.ts';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const nameOf = ({ method, path }: Operation) => `${method} ${path}`;

function compare(paths: typeof document.paths, matrix: readonly Operation[]) {
  const described = Object.entries(paths).flatMap(([path, item]) =>
    METHODS.filter((method) => method in item).map((method) => ({
      name: `${method.toUpperCase()} ${path}`,
      isPublic: item[method]?.security?.length === 0,
    })),
  );
  const names = matrix.map(nameOf);
  return {
    missing: described.filter(({ name }) => !names.includes(name)).map(({ name }) => name),
    orphaned: names.filter((name) => !described.some((operation) => operation.name === name)),
    repeated: names.filter((name, index) => names.indexOf(name) !== index),
    publicButRefusing: described
      .filter(({ isPublic }) => isPublic)
      .filter(({ name }) => {
        const rows = matrix.find((operation) => nameOf(operation) === name)?.rows ?? {};
        const verdicts = Object.values(rows).flatMap((row) => Object.values(row));
        return verdicts.includes(401) || verdicts.includes(403);
      })
      .map(({ name }) => name),
  };
}
const NOTHING = { missing: [], orphaned: [], repeated: [], publicButRefusing: [] };

test('ROLE-02: every operation of the API is in the permission matrix once', () => {
  expect(compare(document.paths, MATRIX)).toEqual(NOTHING);
});

test('the check notices a new operation and a removed one', () => {
  const paths = { ...document.paths, '/secrets': { get: {} } };
  expect(compare(paths, MATRIX).missing).toEqual(['GET /secrets']);
  const [first] = MATRIX;
  const extra = { ...(first as Operation), path: '/gone' };
  expect(compare(document.paths, [...MATRIX, extra]).orphaned).toEqual(['GET /gone']);
});
