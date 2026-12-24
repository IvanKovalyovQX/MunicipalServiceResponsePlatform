import { expect, type APIRequestContext } from '@playwright/test';
import { expectSchema } from '../openapi.ts';

export const TEST_CITY = '11111111-1111-4111-8111-111111111111';
export const SECOND_CITY = '22222222-2222-4222-8222-222222222222';
export const WEST = 'Західний район';
export const EAST = 'Східний район';

export const requestSearch = (
  request: APIRequestContext,
  q: string,
  params: Record<string, string | number> = {},
) => request.get('/api/v1/objects/search', { params: { cityId: TEST_CITY, q, ...params } });

export async function search(
  request: APIRequestContext,
  q: string,
  params: Record<string, string | number> = {},
) {
  const res = await requestSearch(request, q, { limit: 50, ...params });
  expect(res.status(), q).toBe(200);
  return expectSchema('ObjectSearchPage', await res.json());
}

export async function findOne(request: APIRequestContext, title: string, district?: string) {
  const { items } = await search(request, title);
  const found = items.find(
    (item) => item.title.uk === title && (!district || item.districtName.uk === district),
  );
  if (!found) throw new Error(`Not found: ${title}`);
  return found;
}
