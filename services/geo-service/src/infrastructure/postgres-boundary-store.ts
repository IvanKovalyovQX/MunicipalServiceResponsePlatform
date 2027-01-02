import type { Outline } from '@msrp/contracts';
import { describeError, ProblemError } from '@msrp/service-kit';
import type pg from 'pg';
import type {
  BoundarySaving,
  BoundaryStore,
  EditedDistrict,
} from '../application/boundary-draft.ts';
import { unavailable } from '../application/problems.ts';
import {
  MAX_PROBLEMS,
  MIN_PROBLEM_M2,
  type BoundaryFacts,
  type ExaminedOutline,
  type FoundProblem,
  type FoundProblems,
} from '../domain/boundary-draft.ts';
import type { SentOutline } from '../domain/boundary-request.ts';
import type { OutlinedDistrict } from '../domain/outline.ts';
import { ADMIN_LIMITS, inTransaction, type TransactionOptions } from './admin-database.ts';
import { findEdited } from './edited-districts.ts';

/** As every answer gives it: 7 decimals, exterior rings counter-clockwise, holes clockwise. */
const outlineOf = (shape: string) => `ST_AsGeoJSON(ST_ForcePolygonCCW(${shape}), 7)::json`;
const districtsOf = (shape: string) => `COALESCE(json_agg(json_build_object(
      'districtId', d.id,
      'name', json_build_object('uk', d.name ->> 'uk', 'en', d.name ->> 'en'),
      'outline', ${outlineOf(shape)}) ORDER BY d.id), '[]')`;

/** One statement, so the published outlines and the draft are of one moment. */
const FIND = `SELECT c.id AS "cityId",
    (SELECT id FROM map_release WHERE city_id = c.id ORDER BY published_at DESC LIMIT 1)
      AS "releaseId",
    COALESCE(b.version, 0) AS version, b.base, b.saved_by AS "savedBy", b.saved_at AS "savedAt",
    (SELECT ${districtsOf('d.boundary')} FROM district d
      WHERE d.city_id = c.id AND d.status = 'ACTIVE') AS districts,
    (SELECT ${districtsOf('o.boundary')} FROM boundary_draft_district o
      JOIN district d ON d.id = o.district_id WHERE o.city_id = c.id) AS draft
  FROM city c LEFT JOIN boundary_draft b ON b.city_id = c.id
  WHERE c.id = $1`;

/** The first fault of each. Nothing is repaired: that could move a boundary unseen. */
const EXAMINE = `SELECT v.valid AS "isValid", v.reason,
    ST_X(v.location) AS longitude, ST_Y(v.location) AS latitude, ${outlineOf('s.shape')} AS outline
  FROM unnest($1::text[]) WITH ORDINALITY AS t (sent, place)
  CROSS JOIN LATERAL ST_GeomFromGeoJSON(t.sent) AS s (shape)
  CROSS JOIN LATERAL ST_IsValidDetail(s.shape) AS v
  ORDER BY t.place`;

const SAME = `SELECT id FROM unnest($1::text[], $2::text[], $3::text[]) AS t (id, sent, published)
  WHERE ST_Equals(ST_GeomFromGeoJSON(sent), ST_GeomFromGeoJSON(published))`;

/**
 * ADM-03. An overlap is a part of two districts. A gap is in no district, and either the published
 * map covers it or districts enclose it. All that lies within the lines around the districts is
 * enclosed, also between districts that only touch each other.
 */
const PROBLEMS = `WITH drawn AS MATERIALIZED (
    SELECT map, id, ST_GeomFromGeoJSON(sent) AS shape
    FROM unnest($1::text[], $2::uuid[], $3::text[]) AS t (map, id, sent)
  ), overlap AS MATERIALIZED (
    SELECT a.map, ARRAY[a.id, b.id] AS ids,
      ST_CollectionExtract(ST_Intersection(a.shape, b.shape), 3) AS shape
    FROM drawn a JOIN drawn b ON a.map = b.map AND a.id < b.id AND a.shape && b.shape
  ), covered AS MATERIALIZED (
    SELECT map, ST_Union(shape) AS shape FROM drawn GROUP BY map
  ), within AS MATERIALIZED (
    SELECT map, ST_UnaryUnion(ST_CollectionExtract(
      ST_Polygonize(ARRAY[ST_UnaryUnion(ST_Boundary(shape))]), 3)) AS shape
    FROM covered
  ), gap AS MATERIALIZED (
    SELECT w.map, ST_CollectionExtract(ST_Difference(
      CASE w.map WHEN 'now' THEN ST_Union(w.shape, p.shape) ELSE w.shape END, c.shape), 3) AS shape
    FROM within w JOIN covered c ON c.map = w.map JOIN covered p ON p.map = 'published'
  ), part AS (
    SELECT 'OVERLAP' AS kind, o.ids, d.geom AS shape,
      (SELECT shape FROM overlap p WHERE p.map = 'published' AND p.ids = o.ids) AS known
    FROM overlap o CROSS JOIN LATERAL ST_Dump(o.shape) d WHERE o.map = 'now'
    UNION ALL
    SELECT 'GAP', NULL, d.geom, (SELECT shape FROM gap WHERE map = 'published')
    FROM gap g CROSS JOIN LATERAL ST_Dump(g.shape) d WHERE g.map = 'now'
  ), sized AS MATERIALIZED (
    SELECT *, ST_Area(shape::geography) AS area FROM part
  ), judged AS MATERIALIZED (
    -- It may have become smaller, but hardly larger.
    SELECT *, COALESCE(ST_Area(ST_Difference(shape, known)::geography) < $4, false) AS published
    FROM sized WHERE area >= $4
  ), chosen AS MATERIALIZED (
    SELECT *, (count(*) OVER ())::int AS total,
      (count(*) FILTER (WHERE NOT published) OVER ())::int AS "newTotal"
    FROM judged ORDER BY published, area DESC, kind, ids, shape LIMIT $5
  )
  SELECT total, "newTotal", kind, area, published, ${outlineOf('ST_Multi(s.shape)')} AS outline,
    COALESCE(ids, (SELECT array_agg(DISTINCT d.id ORDER BY d.id) FROM drawn d
      WHERE ST_DWithin(d.shape, s.shape, 0.0000001)))::text[] AS "districtIds"
  FROM chosen s`;

export const lockCity = 'SELECT 1 FROM city WHERE id = $1 FOR UPDATE';
const text = ({ outline }: { readonly outline: Outline }) => JSON.stringify(outline);

const log = (error: unknown) =>
  console.error(
    JSON.stringify({ service: 'geo-service', level: 'error', error: describeError(error) }),
  );

/** PostGIS gives up on a few shapes with an error of its own. No input may end as a fault of ours. */
export async function shapes<Row extends pg.QueryResultRow>(
  client: pg.ClientBase,
  statement: string,
  values: unknown[],
): Promise<Row[]> {
  try {
    return (await client.query<Row>(statement, values)).rows;
  } catch (error) {
    if (!(error instanceof Error) || (error as { code?: unknown }).code !== 'XX000') throw error;
    log(error);
    throw unavailable();
  }
}

/** The server of the database ran out of memory, or a shape is more than it can take. */
const isTooMuch = (error: unknown) =>
  /^(53200|54.{3})$/.test(String((error as { code?: unknown } | null)?.code));

/** All or nothing. No draft, however costly, may end as a fault of ours. */
export async function inLimits<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> {
  try {
    return await inTransaction(pool, work, options);
  } catch (error) {
    if (!isTooMuch(error)) throw error;
    log(error);
    throw unavailable();
  }
}

/** Compiling takes longer than running here, because the planner takes every shape for costly. */
export const withoutCompiling = (client: pg.ClientBase) =>
  client.query(`SELECT set_config('jit', 'off', true)`);

export async function find(client: pg.ClientBase, cityId: string): Promise<BoundaryFacts | null> {
  const { rows } = await client.query<BoundaryFacts>(FIND, [cityId]);
  return rows[0] ?? null;
}

export async function findProblems(
  client: pg.ClientBase,
  published: readonly OutlinedDistrict[],
  shown: readonly OutlinedDistrict[],
): Promise<FoundProblems> {
  const all = [...shown, ...published];
  const rows = await shapes<FoundProblem & { total: number; newTotal: number }>(client, PROBLEMS, [
    all.map((_it, index) => (index < shown.length ? 'now' : 'published')),
    ...[all.map((it) => it.districtId), all.map(text), MIN_PROBLEM_M2, MAX_PROBLEMS],
  ]);
  const items = rows.map(({ kind, districtIds, area, published: isOld, outline }) => ({
    ...{ kind, districtIds, area, published: isOld, outline },
  }));
  return { total: rows[0]?.total ?? 0, newTotal: rows[0]?.newTotal ?? 0, items };
}

async function examine(
  client: pg.PoolClient,
  outlines: readonly SentOutline[],
): Promise<ExaminedOutline[]> {
  if (outlines.length === 0) return [];
  type Row = Omit<ExaminedOutline, 'place'> & { longitude: number | null; latitude: number | null };
  const rows = await shapes<Row>(client, EXAMINE, [outlines.map(text)]);
  return rows.map(({ longitude, latitude, ...row }) => ({
    ...row,
    place: longitude === null || latitude === null ? null : [longitude, latitude],
  }));
}

/** Every statement sees the same districts. */
const ONE_MOMENT: TransactionOptions = {
  begin: 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY',
  limits: ADMIN_LIMITS,
};

export class PostgresBoundaryStore implements BoundaryStore {
  constructor(private readonly pool: pg.Pool) {}

  async read(
    cityId: string,
    mapOf: (facts: BoundaryFacts) => readonly OutlinedDistrict[] | null,
  ): ReturnType<BoundaryStore['read']> {
    let facts: BoundaryFacts | null = null;
    let edited: readonly EditedDistrict[] = [];
    try {
      const work = async (client: pg.PoolClient) => {
        await withoutCompiling(client);
        facts = await find(client, cityId);
        if (!facts) return null;
        edited = await findEdited(client, cityId);
        const shown = mapOf(facts);
        const problems = shown && (await findProblems(client, facts.districts, shown));
        return { facts, problems, edited };
      };
      return await inLimits(this.pool, work, ONE_MOMENT);
    } catch (error) {
      if (!facts) throw error;
      // The rest is known. Without it a draft that takes too long could never be discarded.
      if (!(error instanceof ProblemError)) log(error);
      return { facts, problems: null, edited };
    }
  }

  saving<T>(
    cityId: string,
    outlines: readonly SentOutline[],
    work: (saving: BoundarySaving) => Promise<T>,
  ): Promise<T | null> {
    return inLimits(this.pool, async (client) => {
      await withoutCompiling(client);
      // Before the lock, so that a slow shape keeps nobody waiting.
      const examined = await examine(client, outlines);
      // A publication of the city holds this row too. What it saved is read by the next statement.
      const { rowCount } = await client.query(lockCity, [cityId]);
      const facts = rowCount ? await find(client, cityId) : null;
      if (!facts) return null;
      return work({
        ...{ facts, examined },
        sameAsPublished: async (sent) => {
          const published = new Map(facts.districts.map((it) => [it.districtId, text(it)]));
          const rows = await shapes<{ id: string }>(client, SAME, [
            sent.map((it) => it.districtId),
            sent.map(text),
            sent.map((it) => published.get(it.districtId)),
          ]);
          return new Set(rows.map(({ id }) => id));
        },
        save: (after) => saveDraft(client, after),
        problems: (shown) => findProblems(client, facts.districts, shown),
        edited: () => findEdited(client, cityId),
      });
    });
  }
}

/** The row stays after a discard, so that a version is never used again. */
export async function saveDraft(
  client: pg.ClientBase,
  { cityId, version, base, savedBy, savedAt, draft }: BoundaryFacts,
): Promise<void> {
  await client.query(
    `INSERT INTO boundary_draft (city_id, version, base, saved_by, saved_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (city_id) DO UPDATE SET version = excluded.version, base = excluded.base,
       saved_by = excluded.saved_by, saved_at = excluded.saved_at`,
    [cityId, version, base, savedBy, savedAt],
  );
  await client.query('DELETE FROM boundary_draft_district WHERE city_id = $1', [cityId]);
  if (draft.length === 0) return;
  await client.query(
    `INSERT INTO boundary_draft_district (city_id, district_id, boundary)
     SELECT $1, id, ST_GeomFromGeoJSON(sent) FROM unnest($2::uuid[], $3::text[]) AS t (id, sent)`,
    [cityId, draft.map((it) => it.districtId), draft.map(text)],
  );
}
