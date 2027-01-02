import { describeError } from '@msrp/service-kit';
import type pg from 'pg';
import {
  SearchUnavailableError,
  type ObjectCatalog,
  type SearchRequest,
  type SearchResults,
} from '../application/object-catalog.ts';
import {
  MAP_DATA_VERSION,
  type BoundingBox,
  type MapObject,
  type ObjectType,
  type SearchResult,
} from '../domain/map.ts';
import { toPage, type Page, type PageRequest } from '../domain/page.ts';
import { toTextQuery } from '../domain/search-text.ts';

export interface ObjectCatalogOptions {
  readonly nearbyRadiusMetres: number;
  readonly nearbyLimit: number;
}

const COLUMNS = `
  o.id, o.city_id AS "cityId", o.district_id AS "districtId", d.name AS "districtName", o.type,
  o.status, o.title, o.detail, o.address,
  ARRAY[ST_XMin(o.geometry), ST_YMin(o.geometry), ST_XMax(o.geometry), ST_YMax(o.geometry)] AS bbox`;
/** Objects of a city that is disabled or not published do not exist for the public. */
const FROM = `
  FROM geo_object o
  JOIN district d ON d.id = o.district_id
  JOIN city c ON c.id = o.city_id AND c.status = 'ACTIVE'
    AND EXISTS (SELECT 1 FROM map_release r WHERE r.city_id = c.id)`;

type ObjectRow = Omit<MapObject, 'title' | 'bbox'> & {
  title: MapObject['title'] | null;
  address: string | null;
  bbox: BoundingBox;
};

type FoundRow = ObjectRow & {
  segmentCount: number | null;
  streetBbox: BoundingBox | null;
};
type ResultRow = { dataVersion: number } & (FoundRow | { id: null });

const TYPE_NAMES: Readonly<Record<ObjectType, MapObject['title']>> = {
  BUILDING: { uk: 'Будівля', en: 'Building' },
  STREET_SEGMENT: { uk: 'Ділянка вулиці', en: 'Street section' },
  AREA: { uk: 'Парк, площа або зупинка', en: 'Park, square or stop' },
};

/** Data of an earlier import has no titles, so the address is shown in both languages. */
export const titleOf = ({
  title,
  address,
  type,
}: Pick<ObjectRow, 'title' | 'address' | 'type'>): MapObject['title'] =>
  title ?? (address === null ? TYPE_NAMES[type] : { uk: address, en: address });

function toObject(row: ObjectRow): MapObject {
  const { id, cityId, districtId, districtName, type, status, detail, bbox } = row;
  // Listed one by one, so that no other column of a query reaches the public API.
  const shown = { id, cityId, districtId, districtName, type, status, detail, bbox };
  return { ...shown, title: titleOf(row) };
}

/**
 * Both pools have a time limit, so that nothing runs on after the client has gone. Searches have
 * their own one, so slow searches take no connections from the map or from the objects on it.
 */
export class PostgresObjectCatalog implements ObjectCatalog {
  constructor(
    private readonly pool: pg.Pool,
    private readonly searchPool: pg.Pool,
    private readonly options: ObjectCatalogOptions,
  ) {}

  private async rows<T extends pg.QueryResultRow>(text: string, values: unknown[]): Promise<T[]> {
    return (await this.pool.query<T>(text, values)).rows;
  }

  async getObject(id: string): Promise<MapObject | null> {
    const [row] = await this.rows<ObjectRow>(`SELECT ${COLUMNS} ${FROM} WHERE o.id = $1`, [id]);
    return row ? toObject(row) : null;
  }

  async listSegments(id: string, { afterId, limit }: PageRequest): Promise<Page<MapObject> | null> {
    const [street] = await this.rows<{ district_id: string; street_key: string | null }>(
      `SELECT o.district_id, o.street_key ${FROM} WHERE o.id = $1 AND o.type = 'STREET_SEGMENT'`,
      [id],
    );
    if (!street) return null;
    // Unnamed streets, and data of an earlier import, have no key: the section is alone.
    const rows = await this.rows<ObjectRow>(
      `WITH section AS (
         SELECT ${COLUMNS}, row_number() OVER (
           ORDER BY ST_X(ST_Centroid(o.geometry)), ST_Y(ST_Centroid(o.geometry)), o.id) AS position
         ${FROM}
         WHERE o.status = 'ACTIVE' AND CASE WHEN $2::text IS NULL THEN o.id = $1
           ELSE o.district_id = $3 AND o.street_key = $2 END
       )
       SELECT * FROM section
       WHERE $4::uuid IS NULL OR position > (SELECT position FROM section WHERE id = $4)
       ORDER BY position LIMIT $5`,
      [id, street.street_key, street.district_id, afterId, limit + 1],
    );
    return toPage(rows.map(toObject), limit);
  }

  async listNearby(id: string): Promise<readonly MapObject[] | null> {
    const object = await this.getObject(id);
    if (!object) return null;
    if (object.status === 'HIDDEN') return [];
    const { nearbyRadiusMetres, nearbyLimit } = this.options;
    // The box in degrees is only there to use the index. Metres are compared after it.
    const rows = await this.rows<ObjectRow & { metres?: number }>(
      `SELECT ${COLUMNS}, ST_Distance(o.geometry::geography, target.geometry::geography) AS metres
       ${FROM}
       JOIN geo_object target ON target.id = $1 AND target.city_id = o.city_id
       WHERE o.id <> $1 AND o.status = 'ACTIVE'
         AND o.geometry && ST_Expand((SELECT geometry FROM geo_object WHERE id = $1),
           $2 / (111000 * cos(radians((SELECT ST_YMax(geometry) FROM geo_object WHERE id = $1)))), $2 / 111000.0)
         AND ST_DWithin(o.geometry::geography, target.geometry::geography, $2)
       ORDER BY metres, o.sort_key, o.id LIMIT $3`,
      [id, nearbyRadiusMetres, nearbyLimit],
    );
    return rows.map(toObject);
  }

  async search({ cityId, query, offset, limit }: SearchRequest): Promise<SearchResults | null> {
    try {
      return await this.find(cityId, query, offset, limit);
    } catch (error) {
      if (error instanceof SearchUnavailableError) throw error;
      console.error(JSON.stringify({ service: 'geo-service', search: describeError(error) }));
      // The original error can hold the query, which may be somebody's home address.
      throw new SearchUnavailableError('The search failed');
    }
  }

  private async find(
    cityId: string,
    query: SearchRequest['query'],
    offset: number,
    limit: number,
  ): Promise<SearchResults | null> {
    // One statement, because each one may wait for a connection and then run up to the time limit.
    const { rows } = await this.searchPool.query<ResultRow>(
      `WITH release AS (
         SELECT r.data_version FROM city c JOIN map_release r ON r.city_id = c.id
         WHERE c.id = $1 AND c.status = 'ACTIVE' ORDER BY r.published_at DESC LIMIT 1
       ), hit AS (
         SELECT o.id FROM geo_object o JOIN district d ON d.id = o.district_id
         WHERE o.city_id = $1 AND o.status = 'ACTIVE' AND o.search_vector @@ $2::tsquery
           -- A street is one result per district, whichever of its sections stands for it.
           AND (o.street_key IS NULL OR NOT EXISTS (
             SELECT 1 FROM geo_object first
             WHERE first.district_id = o.district_id AND first.street_key = o.street_key
               AND first.status = 'ACTIVE' AND first.id < o.id))
         ORDER BY
           CASE WHEN o.house_numbers && $3::text[] THEN 0 WHEN o.street_key IS NOT NULL THEN 1
             WHEN o.title_kind = 'OWN' THEN 2 ELSE 3 END,
           o.sort_key, d.name ->> 'uk' COLLATE "C", o.repetition, o.id
         LIMIT $4 OFFSET $5
       ), page AS (SELECT id, row_number() OVER () AS position FROM hit), result AS (
       SELECT ${COLUMNS}, street.count AS "segmentCount", street.bbox AS "streetBbox", page.position
       ${FROM}
       JOIN page ON page.id = o.id
       LEFT JOIN LATERAL (
         SELECT count(*)::int AS count,
           ARRAY[min(ST_XMin(s.geometry)), min(ST_YMin(s.geometry)),
             max(ST_XMax(s.geometry)), max(ST_YMax(s.geometry))] AS bbox
         FROM geo_object s
         WHERE s.district_id = o.district_id AND s.street_key = o.street_key AND s.status = 'ACTIVE'
       ) street ON o.street_key IS NOT NULL
       )
       SELECT release.data_version AS "dataVersion", result.*
       FROM release LEFT JOIN result ON true ORDER BY result.position`,
      [cityId, toTextQuery(query), query.houseNumbers, limit + 1, offset],
    );
    // A published city gives at least one row, which is empty if nothing has been found.
    const [first] = rows;
    if (!first) return null;
    if (first.dataVersion < MAP_DATA_VERSION) {
      throw new SearchUnavailableError('The city has no search data yet');
    }
    const found = rows.filter((row): row is ResultRow & FoundRow => row.id !== null);
    return { items: found.slice(0, limit).map(toResult), hasMore: found.length > limit };
  }
}

function toResult(row: FoundRow): SearchResult {
  const { id, districtId, districtName, type, title, detail, bbox } = toObject(row);
  const { segmentCount, streetBbox } = row;
  const shared = { id, districtId, districtName, type, title, segmentCount };
  if (segmentCount === null) return { ...shared, kind: 'OBJECT', detail, bbox };
  // Details belong to a section. A street with one section is that section.
  return {
    ...shared,
    kind: 'STREET',
    detail: segmentCount === 1 ? detail : null,
    bbox: streetBbox ?? bbox,
  };
}
