import { randomInt, randomUUID } from 'node:crypto';
import type { AdminCity, ChangeCity, CreateCity } from '@msrp/contracts';
import type { APIResponse } from '@playwright/test';
import { expectSchema } from '../openapi.ts';
import { inGeo } from './map-update.ts';
import { listAll } from './people.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** Nobody can delete a city, so every one has names and a boundary that no other test uses. */
export const mark = () => randomUUID().slice(0, 8);
export const newRelation = () => randomInt(100_000_000, 1_000_000_000);
export const linkTo = (relation: number) => `https://www.openstreetmap.org/relation/${relation}`;

export const wanted = (relation: number, over: Partial<CreateCity> = {}): CreateCity => {
  const own = mark();
  return {
    ...{ name: { uk: `Місто ${own}`, en: `City ${own}` }, timezone: 'Europe/Kyiv' },
    ...{ defaultLanguage: 'uk', source: { boundary: linkTo(relation), districtLevel: 10 } },
    ...over,
  };
};
export const sendNew = (visitor: Visitor, body: object, expected?: number) =>
  visitor.post('/admin/cities', body, expected);
export async function addedCity(admin: Visitor, relation = newRelation()): Promise<AdminCity> {
  const answer = await sendNew(admin, wanted(relation), 201);
  return expectSchema('AdminCity', await answer.json());
}

export async function cityNow(admin: Visitor, id: string): Promise<AdminCity> {
  const found = (await listAll<AdminCity>(admin, '/admin/cities')).find((it) => it.id === id);
  if (!found) throw new Error('No such city');
  return expectSchema('AdminCity', found);
}
/** With the version of now. */
export async function sendChange(
  admin: Visitor,
  id: string,
  over: Partial<ChangeCity>,
  expected?: number,
): Promise<APIResponse> {
  const { version, name, timezone, enabled } = await cityNow(admin, id);
  const body = { version, name, timezone, enabled, ...over };
  return admin.call('PUT', `/admin/cities/${id}`, body, expected);
}
export async function changed(admin: Visitor, id: string, over: Partial<ChangeCity>) {
  const before = await cityNow(admin, id);
  const answer = await sendChange(admin, id, over, 200);
  const after = expectSchema('AdminCity', await answer.json());
  expect(after.version).toBe(before.version + 1);
  return after;
}
/** Refused for this field, and the city is as it was. */
export async function refused(
  admin: Visitor,
  id: string,
  over: Partial<ChangeCity>,
  field: string,
  reason = 'INVALID',
): Promise<void> {
  const [before, log] = [await cityNow(admin, id), await cityLog(id)];
  const answer = await sendChange(admin, id, over, 409);
  expect(await answer.json()).toMatchObject({ code: 'CONFLICT', errors: [{ field, reason }] });
  expect(await cityNow(admin, id)).toEqual(before);
  expect(await cityLog(id)).toEqual(log);
}

export interface CityLog {
  readonly actor_id: string;
  readonly action: string;
  readonly old_value: object | null;
  readonly new_value: object;
}
export const cityLog = (id: string) =>
  inGeo<CityLog>(
    `SELECT actor_id, action, old_value, new_value FROM geo_audit_log
     WHERE city_id = $1 ORDER BY created_at, id`,
    [id],
  );
