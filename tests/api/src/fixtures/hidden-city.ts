import type { City } from '@msrp/contracts';
import type { PreparedCities } from '@msrp/contracts/internal';
import { innerUrl, stackEnv } from '../../stack/env.ts';
import { listAll } from './people.ts';
import { UNKNOWN } from './staff-work.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** The internal reads of the catalog, each with the credential of its caller. */
export const inner = async (id: string) => {
  const env = stackEnv();
  const rules = `submission-rules?categoryId=${UNKNOWN}&districtId=${UNKNOWN}`;
  const asked = [
    ...[
      ['units', env.CATALOG_IDENTITY_TOKEN] as const,
      ['filters', env.CATALOG_COMPLAINT_TOKEN] as const,
    ],
    ['structure', env.CATALOG_ANALYTICS_TOKEN] as const,
    ['file-limits', env.CATALOG_MEDIA_TOKEN] as const,
    [rules, env.CATALOG_COMPLAINT_TOKEN] as const,
  ];
  return Promise.all(
    asked.map(async ([read, token]) => {
      const answer = await fetch(`${innerUrl('catalog')}/internal/cities/${id}/${read}`, {
        headers: { 'x-msrp-service-token': token },
      });
      return { read, status: answer.status, body: (await answer.json()) as { code?: string } };
    }),
  );
};
export const PUBLIC = ['categories', 'units', 'limits', 'rejection-reasons'];
/**
 * Residents and other services get the same as for a city that does not exist. Only identity reads
 * its units: staff are given to them before the opening (stage3-new-city-staff D-04).
 */
export async function expectHidden(guest: Visitor, id: string) {
  for (const read of PUBLIC) {
    const [answer, unknown] = await Promise.all(
      [id, UNKNOWN].map((city) => guest.get(`/cities/${city}/${read}`, 404)),
    );
    const { code } = (await answer!.json()) as { code: string };
    expect(code, read).toBe('NOT_FOUND');
    expect(((await unknown!.json()) as { code: string }).code).toBe(code);
  }
  const [answers, unknown] = await Promise.all([inner(id), inner(UNKNOWN)]);
  expect(answers).toHaveLength(5);
  for (const [index, { read, status, body }] of answers.entries()) {
    if (read === 'units') expect(status, read).toBe(200);
    else expect([status, body.code], read).toEqual([404, 'NOT_FOUND']);
    expect([unknown[index]!.status, unknown[index]!.body.code]).toEqual([404, 'NOT_FOUND']);
  }
  expect((await listAll<City>(guest, '/cities')).map((city) => city.id)).not.toContain(id);
  await guest.get(`/cities/${id}/districts`, 404);
}
export async function prepared(
  token = stackEnv().GEO_CATALOG_TOKEN,
): Promise<PreparedCities['items']> {
  const answer = await fetch(`${innerUrl('geo')}/internal/prepared-cities`, {
    headers: { 'x-msrp-service-token': token },
  });
  expect(answer.status).toBe(200);
  return ((await answer.json()) as PreparedCities).items;
}
