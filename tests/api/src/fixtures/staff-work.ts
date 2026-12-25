import { randomBytes } from 'node:crypto';
import type { StaffActionResult, StaffComplaint, Unit } from '@msrp/contracts';
import type { APIResponse } from '@playwright/test';
import pg from 'pg';
import { photo } from 'media-service/test-files';
import { stackEnv } from '../../stack/env.ts';
import { expectSchema } from '../openapi.ts';
import {
  RESERVED_OBJECTS,
  complaintRows,
  photoInCity,
  submitted,
  type Wish,
} from './complaints.ts';
import { accountId, processed } from './media.ts';
import { activeStaff, CITY_A, CITY_B, signedInResident, unitsOf } from './people.ts';
import { remember } from './secrets.ts';
import type { Visitor } from './visitor.ts';

export type StaffAction = 'take' | 'release' | 'transfer' | 'reject' | 'close';
export const STAFF_ACTIONS = ['take', 'release', 'transfer', 'reject', 'close'] as const;
export const UNKNOWN = '00000000-0000-4000-8000-000000000000';

/** A text that only staff, or only the author, may read. */
export function note(text: string): string {
  const marked = `${text} NOTE-${randomBytes(5).toString('hex')}`;
  remember('staff comment', marked);
  return marked;
}

export async function inCatalog<T>(work: (catalog: pg.Client) => Promise<T>): Promise<T> {
  const catalog = new pg.Client({ connectionString: stackEnv().CATALOG_DATABASE_URL });
  await catalog.connect();
  try {
    return await work(catalog);
  } finally {
    await catalog.end();
  }
}

/** A unit of the first district, by the beginning of its English name. */
export async function unitNamed(name: string, cityId = CITY_A): Promise<Unit> {
  const unit = (await unitsOf(cityId)).find((it) => it.name.en.startsWith(name));
  if (!unit) throw new Error('No such unit');
  return unit;
}

/** The category and an object that lead to a unit. The number tells objects apart: 1 and 2
 * belong to one test each, which reads the whole history of an object. */
export async function placeOf(unit: Unit, number = 0) {
  const { rows } = await inCatalog((catalog) =>
    catalog.query<{ id: string }>('SELECT category_id AS id FROM routing_rule WHERE unit_id = $1', [
      unit.id,
    ]),
  );
  const geo = new pg.Client({ connectionString: stackEnv().GEO_DATABASE_URL });
  await geo.connect();
  try {
    const found = await geo.query<{ id: string }>(
      `WITH building AS (
         SELECT id, district_id, row_number() OVER (PARTITION BY city_id ORDER BY id) AS place
         FROM geo_object WHERE status = 'ACTIVE' AND type = 'BUILDING')
       SELECT id FROM building WHERE district_id = $1 AND place > $3 ORDER BY id OFFSET $2 LIMIT 1`,
      [unit.districtId, number, RESERVED_OBJECTS],
    );
    const [category, object] = [rows[0], found.rows[0]];
    if (!category || !object) throw new Error('Nothing leads to this unit');
    return { categoryId: category.id, objectId: object.id };
  } finally {
    await geo.end();
  }
}

/** A new complaint that waits in a unit. */
export async function waiting(author: Visitor, unit: Unit, wish: Wish = {}): Promise<string> {
  const [place, own] = await Promise.all([placeOf(unit), unitsOf(CITY_A)]);
  const isElsewhere = !own.some(({ id }) => id === unit.id);
  const mediaIds = isElsewhere
    ? [await photoInCity(author, CITY_B, await photo('png', 80, 60))]
    : undefined;
  return (await submitted(author, { ...place, ...(mediaIds && { mediaIds }), ...wish })).id;
}

export interface Member {
  readonly visitor: Visitor;
  readonly id: string;
  readonly name: string;
}
/** A signed-in member of staff with a name that nobody else has. */
export async function member(
  root: Visitor,
  role: Parameters<typeof activeStaff>[1]['role'],
  { units, cityId = CITY_A }: { units?: readonly Unit[]; cityId?: string } = {},
): Promise<Member> {
  const name = `Zorian Test-${randomBytes(5).toString('hex')}`;
  const unitIds = units?.map((unit) => unit.id);
  const { visitor } = await activeStaff(root, { role, cityId, name, ...(unitIds && { unitIds }) });
  const id = await accountId(visitor, 'staff');
  remember('staff name', name);
  remember('staff ID', id);
  return { visitor, id, name };
}
export const authors = (count: number) =>
  Promise.all(Array.from({ length: count }, async () => (await signedInResident()).visitor));

export async function card(
  { visitor }: Pick<Member, 'visitor'>,
  id: string,
): Promise<StaffComplaint> {
  const response = await visitor.get(`/staff/complaints/${id}`, 200);
  return expectSchema('StaffComplaint', await response.json());
}
export const send = (
  { visitor }: Pick<Member, 'visitor'>,
  id: string,
  action: StaffAction,
  body: object,
  expected?: number,
): Promise<APIResponse> => visitor.post(`/staff/complaints/${id}/${action}`, body, expected);

export const versionOf = async (id: string) =>
  (await complaintRows<{ version: number }>('SELECT version FROM complaint WHERE id = $1', [id]))[0]
    ?.version ?? 1;
/** With the version of now. Fails when it is refused. */
export async function done(
  person: Pick<Member, 'visitor'>,
  id: string,
  action: StaffAction,
  body: object = {},
): Promise<StaffActionResult> {
  const response = await send(person, id, action, { version: await versionOf(id), ...body }, 200);
  return expectSchema('StaffActionResult', await response.json());
}

export const evidence = async ({ visitor }: Pick<Member, 'visitor'>) =>
  (await processed(visitor, 'staff', 'PHOTO')).id;

/** Everything about one complaint, to prove that nothing has changed. */
export const stored = (id: string) =>
  complaintRows(
    `SELECT to_jsonb(c) AS complaint,
       (SELECT jsonb_agg(l ORDER BY id) FROM complaint_log l WHERE l.complaint_id = c.id) AS log,
       (SELECT count(*)::int FROM complaint_media m WHERE m.complaint_id = c.id) AS files,
       (SELECT count(*)::int FROM outbox o WHERE o::text LIKE '%' || c.id || '%') AS events
     FROM complaint c WHERE id = $1`,
    [id],
  );
