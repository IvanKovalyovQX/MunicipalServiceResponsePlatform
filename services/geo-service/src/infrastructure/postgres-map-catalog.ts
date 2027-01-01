import { sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { MapCatalog } from '../application/map-catalog.ts';
import type {
  BoundingBox,
  City,
  District,
  KnownCity,
  LocalizedText,
  PreparedCity,
} from '../domain/map.ts';
import { toPage, type Page, type PageRequest } from '../domain/page.ts';

type BoxColumns = { west: number; south: number; east: number; north: number };
type CityRow = {
  id: string;
  name: LocalizedText;
  timezone: string;
  default_language: City['defaultLanguage'];
  release_id: string;
} & BoxColumns;
type DistrictRow = {
  id: string;
  city_id: string;
  name: LocalizedText;
  release_id: string;
} & BoxColumns;

const box = (column: SQL) => sql`
  ST_XMin(${column}) AS west, ST_YMin(${column}) AS south,
  ST_XMax(${column}) AS east, ST_YMax(${column}) AS north`;

const latestRelease = sql`
  CROSS JOIN LATERAL (
    SELECT id FROM map_release WHERE city_id = c.id ORDER BY published_at DESC LIMIT 1
  ) r`;

const toBbox = (row: BoxColumns): BoundingBox => [row.west, row.south, row.east, row.north];

export class PostgresMapCatalog implements MapCatalog {
  constructor(private readonly db: NodePgDatabase) {}

  async listCities({ afterId, limit }: PageRequest): Promise<Page<City>> {
    const { rows } = await this.db.execute<CityRow>(sql`
      SELECT c.id, c.name, c.timezone, c.default_language, r.id AS release_id, ${box(sql`c.boundary`)}
      FROM city c ${latestRelease}
      WHERE c.status = 'ACTIVE' AND (${afterId}::uuid IS NULL OR c.id > ${afterId}::uuid)
      ORDER BY c.id LIMIT ${limit + 1}`);
    const cities = rows.map((row) => ({
      id: row.id,
      name: row.name,
      timezone: row.timezone,
      defaultLanguage: row.default_language,
      bbox: toBbox(row),
      releaseId: row.release_id,
    }));
    return toPage(cities, limit);
  }

  async listDistricts(cityId: string, request: PageRequest): Promise<Page<District> | null> {
    const { afterId, limit } = request;
    const published = await this.db.execute(sql`
      SELECT 1 FROM city c ${latestRelease} WHERE c.id = ${cityId} AND c.status = 'ACTIVE'`);
    if (published.rows.length === 0) return null;

    const { rows } = await this.db.execute<DistrictRow>(sql`
      SELECT d.id, d.city_id, d.name, r.id AS release_id, ${box(sql`d.boundary`)}
      FROM district d JOIN city c ON c.id = d.city_id ${latestRelease}
      WHERE d.city_id = ${cityId} AND d.status = 'ACTIVE'
        AND (${afterId}::uuid IS NULL OR d.id > ${afterId}::uuid)
      ORDER BY d.id LIMIT ${limit + 1}`);
    const districts = rows.map((row) => ({
      id: row.id,
      cityId: row.city_id,
      name: row.name,
      bbox: toBbox(row),
      releaseId: row.release_id,
    }));
    return toPage(districts, limit);
  }

  async allCities(): Promise<KnownCity[]> {
    type Row = { [Field in keyof KnownCity]: KnownCity[Field] };
    const { rows } = await this.db.execute<Row>(sql`
      SELECT c.id, c.name, c.timezone, c.status = 'ACTIVE' AS enabled,
             EXISTS (SELECT 1 FROM map_release r WHERE r.city_id = c.id) AS "hasMap"
      FROM city c ORDER BY c.id`);
    return rows;
  }

  async preparedCities(): Promise<PreparedCity[]> {
    type Row = { [Field in keyof PreparedCity]: PreparedCity[Field] };
    const { rows } = await this.db.execute<Row>(sql`
      SELECT c.id, (
        SELECT coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) ORDER BY d.id), '[]')
        FROM district d WHERE d.city_id = c.id AND d.status = 'ACTIVE') AS districts
      FROM city c
      WHERE c.awaits_opening AND EXISTS (SELECT 1 FROM map_release r WHERE r.city_id = c.id)
      ORDER BY c.id`);
    return rows;
  }

  async ping(): Promise<void> {
    await this.db.execute(sql`SELECT 1`);
  }
}
