import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** The value of `const <name> = <number>;`. The services may not import each other. */
function constant(path, name) {
  const source = readFileSync(new URL(`../services/${path}`, import.meta.url), 'utf8');
  const [, value] = new RegExp(`const ${name} = ([\\d_]+);`).exec(source) ?? [];
  assert.ok(value, `${name} was not found in ${path}`);
  return Number(value.replaceAll('_', ''));
}

/**
 * A request that saw a category enabled is saved within the answer budget of complaint-service or
 * never, and the disabling is saved within the limit of an admin change. A category must not be
 * deleted before both have passed (stage1-admin-categories spec 5.4).
 */
test('stage1-admin-categories AC-09 ADM-07: a deletion waits longer than any save can take', () => {
  const answer = constant('complaint-service/src/application/time-budget.ts', 'ANSWER_MS');
  const store = 'catalog-service/src/infrastructure/postgres-category-store.ts';
  const disabling = constant(store, 'ADMIN_WRITE_MS');
  const wait = constant('catalog-service/src/domain/deletion.ts', 'DELETION_WAIT_MS');
  // The rest is for clocks of several instances that differ (spec 5.4).
  assert.ok(answer + disabling + 2_000 <= wait, `${answer} + ${disabling} against ${wait}`);
});
