import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import { REPORT_TYPES, type MapReport, type ObjectFigures } from '../domain/map-report.ts';
import type { LocalizedText } from '../domain/map.ts';
import { isWaiting } from '../infrastructure/district-assignment.ts';
import { UPDATE_LIMIT_MS } from '../domain/map-update.ts';
import type { CityIdentity } from './domain/city.ts';
import { takeStaging, type HeldUpdate } from './job-session.ts';
import { mergeCity } from './publish.ts';
import { UpdateFailure } from './source-check.ts';

export interface DrawnTiles {
  /** Storage key to file. */
  readonly files: ReadonlyMap<string, string>;
  /** Objects that are too small to be drawn. */
  readonly notDrawn: number;
}
/** What a publication of a report and one of borders need alike. */
export interface OutsideOptions {
  readonly update: HeldUpdate;
  readonly clock: Clock;
  /** Everything outside the database that is needed. Checked before anything is locked. */
  readonly ready: () => Promise<void>;
  readonly draw: (cityId: string, releaseId: string) => Promise<DrawnTiles>;
  readonly upload: (files: ReadonlyMap<string, string>) => Promise<void>;
  readonly wait?: (ms: number) => Promise<unknown>;
}
export interface PublicationOptions extends OutsideOptions {
  /** That of the code that runs now, which may be newer than the report. */
  readonly dataVersion: number;
  /** Ties the download of this update to the release. False when there is nothing to save. */
  readonly saveMark: (mark: { cityId: string; releaseId: string }) => Promise<boolean>;
}
export interface PublicationResult {
  /** False when the update was no longer held by this job. Everything is undone then. */
  readonly isPublished: boolean;
  readonly isSaved: boolean;
}

interface Facts {
  readonly report: MapReport | null;
  readonly confirmedBy: string;
  readonly confirmedAt: Date;
  readonly reportReleaseId: string | null;
  readonly reportDataVersion: number | null;
  readonly isStaged: boolean;
  readonly releaseId: string | null;
  readonly publishedAt: Date | null;
  readonly dataDate: Date | null;
}
interface LiveMap {
  readonly objects: Readonly<Partial<Record<string, number>>>;
  readonly districts: readonly LocalizedText[];
}

const FACTS = `SELECT u.report, u.confirmed_by AS "confirmedBy", u.confirmed_at AS "confirmedAt",
    u.release_id AS "reportReleaseId", u.data_version AS "reportDataVersion",
    EXISTS (SELECT 1 FROM osm_import.district WHERE city_id = $2)
      AND EXISTS (SELECT 1 FROM osm_import.object WHERE city_id = $2)
      AND NOT EXISTS (SELECT 1 FROM osm_import.district
        WHERE city_id = $2 AND update_id IS DISTINCT FROM u.id)
      AND NOT EXISTS (SELECT 1 FROM osm_import.object
        WHERE city_id = $2 AND update_id IS DISTINCT FROM u.id) AS "isStaged",
    r.id AS "releaseId", r.published_at AS "publishedAt", r.data_date AS "dataDate"
  FROM osm_import.map_update u
  LEFT JOIN LATERAL (
    SELECT id, published_at, data_date FROM map_release WHERE city_id = $2
    ORDER BY published_at DESC LIMIT 1
  ) r ON true
  WHERE u.id = $1`;

const LIVE = `SELECT
    COALESCE((SELECT jsonb_object_agg(type, count) FROM (
      SELECT type, count(*) FROM geo_object WHERE city_id = $1 AND status = 'ACTIVE' GROUP BY type
    ) t), '{}') AS objects,
    COALESCE((SELECT jsonb_agg(name ORDER BY name ->> 'uk') FROM district
      WHERE city_id = $1 AND status = 'ACTIVE'), '[]') AS districts`;

const sumOf = (report: MapReport, figure: (it: ObjectFigures) => number) =>
  report.objects.reduce((sum, it) => sum + figure(it), 0);
const perType = (numberOf: (type: string) => number) =>
  Object.fromEntries(REPORT_TYPES.map((type) => [type, numberOf(type)]));

async function readLive(db: pg.ClientBase, cityId: string) {
  const { rows } = await db.query<LiveMap>(LIVE, [cityId]);
  const { objects, districts } = rows[0]!;
  return { objects: perType((type) => objects[type] ?? 0), districts };
}

interface FollowedDistrict {
  readonly districtId: string;
  readonly name: LocalizedText;
  readonly manuallyEditedAt: Date;
}
/** ADM-04: from here on they are districts that nobody edited. Returns what they were. */
async function giveBack(db: pg.ClientBase, cityId: string): Promise<readonly FollowedDistrict[]> {
  const { rows } = await db.query<FollowedDistrict>(
    `UPDATE district d
     SET manually_edited_at = NULL, follow_requested_at = NULL, version = d.version + 1
     FROM (SELECT id, name, manually_edited_at FROM district WHERE city_id = $1) before
     WHERE before.id = d.id AND d.status = 'ACTIVE' AND ${isWaiting('d')}
     RETURNING d.id AS "districtId", before.name, before.manually_edited_at AS "manuallyEditedAt"`,
    [cityId],
  );
  return rows.toSorted((a, b) => (a.districtId < b.districtId ? -1 : 1));
}

/**
 * Publishes exactly what was reported: the staged rows that the report was counted from. Nothing
 * is downloaded or staged here. The live map, the release, the log entry and the state change in
 * one transaction, so residents see the old map until its end and the new one after it.
 */
export async function runPublication(
  db: pg.ClientBase,
  options: PublicationOptions,
): Promise<PublicationResult> {
  const { update, clock } = options;
  const { rows } = await db.query<{ cityId: string }>(
    `SELECT city_id AS "cityId" FROM osm_import.map_update
     WHERE id = $1 AND holder = $2 AND state = 'PUBLISHING'`,
    [update.id, update.holder],
  );
  const [held] = rows;
  if (!held) return { isPublished: false, isSaved: false };
  await options.ready();
  await takeStaging(db, update, options.wait);
  await db.query('BEGIN');
  try {
    const result = await publish(db, held.cityId, options);
    await db.query(result.isPublished ? 'COMMIT' : 'ROLLBACK');
    return result;
  } catch (error) {
    // The connection may be gone, which undoes the transaction as well.
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  }

  /** The row of the update is written only at the end, so nobody waits for this transaction. */
  async function publish(
    client: pg.ClientBase,
    cityId: string,
    { dataVersion, draw, upload, saveMark }: PublicationOptions,
  ): Promise<PublicationResult> {
    // Only with the row of the city held can nothing else publish it.
    const { rows: cities } = await client.query<CityIdentity>(
      'SELECT id, name, timezone FROM city WHERE id = $1 FOR UPDATE',
      [cityId],
    );
    const { rows: found } = await client.query<Facts>(FACTS, [update.id, cityId]);
    const [city, facts] = [cities[0], found[0]];
    const report = facts?.report;
    if (
      !city ||
      !report ||
      !facts.isStaged ||
      facts.releaseId !== facts.reportReleaseId ||
      facts.reportDataVersion !== dataVersion
    ) {
      throw new UpdateFailure('MAP_CHANGED');
    }

    const before = await readLive(client, cityId);
    const followed = await giveBack(client, cityId);
    // An older import process knows no requests, so its report says that the borders are kept.
    if (followed.length !== report.districts.filter((it) => it.follows).length) {
      throw new UpdateFailure('MAP_CHANGED');
    }
    const merged = await mergeCity(client, city, clock.now());
    const isAsReported =
      merged.created === sumOf(report, (it) => it.added) &&
      merged.updated === sumOf(report, (it) => it.changed + it.returned) &&
      merged.hidden === sumOf(report, (it) => it.hidden);
    if (!isAsReported) throw new UpdateFailure('MAP_CHANGED');
    // The search of residents plans with it from the first moment.
    await client.query('ANALYZE geo_object');
    const after = await readLive(client, cityId);

    const releaseId = randomUUID();
    const { files, notDrawn } = await draw(cityId, releaseId);
    await upload(files);

    const publishedAt = clock.now();
    const dataDate = report.dataDate ?? null;
    await client.query(
      `INSERT INTO map_release (id, city_id, published_at, data_version, update_id, data_date)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [releaseId, cityId, publishedAt, dataVersion, update.id, dataDate],
    );
    const figures = (figure: (it: ObjectFigures) => number) =>
      perType((type) => report.objects.filter((it) => it.type === type).map(figure)[0] ?? 0);
    await client.query(
      `INSERT INTO geo_audit_log (id, actor_id, city_id, entity_type, entity_id, action,
         old_value, new_value, created_at)
       VALUES ($1, $2, $3, 'CITY', $3, 'MAP_PUBLISHED', $4, $5, $6)`,
      [
        ...[randomUUID(), facts.confirmedBy, cityId],
        {
          ...{ releaseId: facts.releaseId, publishedAt: facts.publishedAt },
          ...{ dataDate: facts.dataDate, ...before },
        },
        {
          ...{ releaseId, publishedAt, dataDate, ...after },
          ...{ updateId: update.id, confirmedAt: facts.confirmedAt },
          ...{ added: figures((it) => it.added), changed: figures((it) => it.changed) },
          ...{ hidden: figures((it) => it.hidden), returned: figures((it) => it.returned) },
          ...{ notDrawn, ...(followed.length > 0 && { followedDistricts: followed }) },
        },
        publishedAt,
      ],
    );
    const isSaved = await saveMark({ cityId, releaseId });

    const now = clock.now();
    const { rowCount } = await client.query(
      `UPDATE osm_import.map_update
       SET state = 'PUBLISHED', finished_at = $3, not_drawn = $4, holder = NULL,
         lease_until = NULL, waiting_for_import = false
       WHERE id = $1 AND holder = $2 AND state = 'PUBLISHING' AND lease_until > $5
         AND confirmed_at > $6`,
      [
        ...[update.id, update.holder, publishedAt, notDrawn, now],
        new Date(now.getTime() - UPDATE_LIMIT_MS),
      ],
    );
    return { isPublished: rowCount === 1, isSaved };
  }
}
