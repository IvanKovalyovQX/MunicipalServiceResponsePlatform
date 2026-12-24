import { test as base } from '@playwright/test';
import { rootVisitor } from './people.ts';
import type { Visitor } from './visitor.ts';

/** `root` is a signed-in platform admin, shared by the tests of a worker. */
export const test = base.extend<object, { root: Visitor }>({
  root: [
    // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
    async ({}, use) => {
      await use(await rootVisitor());
    },
    { scope: 'worker' },
  ],
});
export { expect } from '@playwright/test';
