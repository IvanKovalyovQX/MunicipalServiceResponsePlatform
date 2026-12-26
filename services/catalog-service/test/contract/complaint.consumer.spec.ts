import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCategoryUsage } from '../../src/infrastructure/http-category-usage.ts';

const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'catalog-service',
  provider: 'complaint-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test.each([
  ['a category has complaints', true],
  ['a category has no complaints', false],
])('stage1-admin-categories ADM-07: %s', async (state, hasComplaints) => {
  pact
    .given(state, { category: CATEGORY })
    .uponReceiving(`a question of catalog-service when ${state}`)
    .withRequest({
      method: 'GET',
      path: `/internal/categories/${CATEGORY}/complaints`,
      // The provider test replaces the example credential with a real one.
      headers: { [SERVICE_TOKEN_HEADER]: MatchersV3.string(TOKEN) },
    })
    // The exact value: the wrong one would delete a category that is in use.
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: { hasComplaints },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCategoryUsage(url, TOKEN).hasComplaints(CATEGORY)).toBe(hasComplaints);
  });
});
