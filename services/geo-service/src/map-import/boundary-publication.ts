import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  obstaclesOf,
  sizeOf,
  type ChangeGroup,
  type DistrictBuildings,
} from '../domain/boundary-changes.ts';
import { changedDraft, withDraft, type BoundaryFacts } from '../domain/boundary-draft.ts';
import { publicationRefusalOf, type WantedPublication } from '../domain/boundary-publication.ts';
import { UPDATE_LIMIT_MS } from '../domain/map-update.ts';
import type { OutlinedDistrict } from '../domain/outline.ts';
import { BUILDINGS, DRAFT_CHANGES, GROUPS } from '../infrastructure/boundary-changes.ts';
import {
  find,
  findProblems,
  lockCity,
  saveDraft,
  withoutCompiling,
} from '../infrastructure/postgres-boundary-store.ts';
import { takeStaging } from './job-session.ts';
import type { OutsideOptions } from './publication.ts';
import { UpdateFailure } from './source-check.ts';

interface Confirmed extends WantedPublication {
  readonly cityId: string;
  readonly confirmedBy: string;
  readonly confirmedAt: Date;
}
interface Counted {
  readonly groups: readonly ChangeGroup[];
  readonly buildings: readonly DistrictBuildings[];
}

const CONFIRMED = `SELECT city_id AS "cityId", draft_version AS version, base,
    release_id AS "releaseId", new_problems AS "newProblems", confirmed_by AS "confirmedBy",
    confirmed_at AS "confirmedAt"
  FROM osm_import.boundary_publication
  WHERE id = $1 AND holder = $2 AND state = 'PUBLISHING'`;

/**
 * ADM-11: publishes exactly the draft that an admin saw. Nothing is downloaded or staged. The
 * districts, the objects, the city, the release, the log entry and the state change in one
 * transaction, so residents see the old map until its end. Returns false, with everything undone,
 * when the publication was no longer held by this job.
 */
export async function runBoundaryPublication(
  db: pg.ClientBase,
  options: OutsideOptions,
): Promise<boolean> {
  const { update } = options;
  const { rows } = await db.query<Confirmed>(CONFIRMED, [update.id, update.holder]);
  const [confirmed] = rows;
  if (!confirmed) return false;
  await options.ready();
  // An import of the command changes the same objects.
  await takeStaging(db, update, options.wait, 'borders');
  await db.query('BEGIN');
  try {
    const isPublished = await publish(db, confirmed, options);
    await db.query(isPublished ? 'COMMIT' : 'ROLLBACK');
    return isPublished;
  } catch (error) {
    // The connection may be gone, which undoes the transaction as well.
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

/** The state is written only at the end, so nobody who holds the jobs waits for this transaction. */
async function publish(
  db: pg.ClientBase,
  confirmed: Confirmed,
  { update, clock, draw, upload }: OutsideOptions,
): Promise<boolean> {
  const { cityId, newProblems } = confirmed;
  await withoutCompiling(db);
  await db.query(lockCity, [cityId]);
  // A statement of its own, so it sees what was saved while this one waited.
  const facts = await find(db, cityId);
  if (!facts || publicationRefusalOf(facts, confirmed)) throw new UpdateFailure('MAP_CHANGED');

  const { groups, buildings } = await countOnce(db, cityId);
  const { outside, emptiedDistrictIds } = obstaclesOf({ groups, buildings });
  if (outside > 0 || emptiedDistrictIds.length > 0) throw new UpdateFailure('PREVENTED');
  const { newTotal } = await findProblems(db, facts.districts, withDraft(facts));
  if (newTotal !== newProblems) throw new UpdateFailure('NOT_CONFIRMED');

  const at = clock.now();
  const moved = await db.query(
    `UPDATE geo_object g SET district_id = m.to_id
     FROM boundary_move m WHERE g.id = m.object_id`,
  );
  // The entry says what was written.
  if (moved.rowCount !== groups.reduce((sum, it) => sum + sizeOf(it), 0)) {
    throw new Error('Not every counted object was moved');
  }
  const drawn = await db.query(
    `UPDATE district d
     SET boundary = o.boundary, manually_edited_at = $2, version = d.version + 1
     FROM boundary_draft_district o
     WHERE o.city_id = $1 AND d.id = o.district_id AND d.city_id = $1 AND d.status = 'ACTIVE'`,
    [cityId, at],
  );
  if (drawn.rowCount !== facts.draft.length) throw new Error('Not every district was changed');
  await db.query(
    `UPDATE city SET boundary = (
       SELECT ST_Multi(ST_Union(boundary)) FROM district WHERE city_id = $1 AND status = 'ACTIVE')
     WHERE id = $1`,
    [cityId],
  );
  // The search of residents plans with it from the first moment.
  await db.query('ANALYZE geo_object');

  const releaseId = randomUUID();
  const { files, notDrawn } = await draw(cityId, releaseId);
  await upload(files);

  const publishedAt = clock.now();
  const released = await db.query(
    // The data is that of the release before, whose saved download must stay known.
    `INSERT INTO map_release (id, city_id, published_at, data_version, update_id, data_date,
       data_release_id)
     SELECT $1, city_id, $3, data_version, update_id, data_date, COALESCE(data_release_id, id)
     FROM map_release WHERE id = $2`,
    [releaseId, facts.releaseId, publishedAt],
  );
  if (released.rowCount !== 1) throw new Error('The release before has gone');
  await db.query(
    `INSERT INTO boundary_log (id, actor_id, city_id, created_at, old_value, new_value)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      ...[randomUUID(), confirmed.confirmedBy, cityId, publishedAt],
      { releaseId: facts.releaseId, districts: oldOutlines(facts) },
      {
        ...{ releaseId, publicationId: update.id, confirmedAt: confirmed.confirmedAt },
        ...{ draftVersion: facts.version, districts: facts.draft.map(outlined) },
        ...{ moved: groups, newProblems, notDrawn },
      },
    ],
  );
  await saveDraft(db, changedDraft(facts, [], { actorId: confirmed.confirmedBy, at: publishedAt }));

  const now = clock.now();
  const { rowCount } = await db.query(
    `UPDATE osm_import.boundary_publication
     SET state = 'PUBLISHED', finished_at = $3, not_drawn = $4, holder = NULL,
       lease_until = NULL, waiting_for_import = false
     WHERE id = $1 AND holder = $2 AND state = 'PUBLISHING' AND lease_until > $5
       AND confirmed_at > $6`,
    [
      ...[update.id, update.holder, publishedAt, notDrawn, now],
      new Date(now.getTime() - UPDATE_LIMIT_MS),
    ],
  );
  return rowCount === 1;
}

/**
 * The changes compare the draft with the published outlines, so they are found once, before
 * anything is written. Everything after it uses these rows.
 */
async function countOnce(db: pg.ClientBase, cityId: string): Promise<Counted> {
  await db.query(
    `CREATE TEMPORARY TABLE boundary_move (object_id uuid PRIMARY KEY, from_id uuid, to_id uuid)
     ON COMMIT DROP`,
  );
  await db.query(
    `INSERT INTO boundary_move (object_id, from_id, to_id)
     SELECT object_id, from_id, to_id FROM ${DRAFT_CHANGES} c`,
    [cityId],
  );
  const { rows } = await db.query<Counted>(
    `WITH change AS MATERIALIZED (
       SELECT m.*, g.type FROM boundary_move m JOIN geo_object g ON g.id = m.object_id
     )
     SELECT ${GROUPS} AS groups, ${BUILDINGS} AS buildings`,
  );
  return rows[0]!;
}

const outlined = ({ districtId, name, outline }: OutlinedDistrict) => ({
  ...{ districtId, name, outline },
});
function oldOutlines({ districts, draft }: BoundaryFacts) {
  const changed = new Set(draft.map((it) => it.districtId));
  return districts.filter((it) => changed.has(it.districtId)).map(outlined);
}
