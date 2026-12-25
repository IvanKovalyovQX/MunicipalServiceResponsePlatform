import type { Category, LocalizedText, Unit } from '@msrp/contracts';
import type { CityUnit, FileLimits } from '@msrp/contracts/internal';
import type pg from 'pg';
import {
  unitName,
  type CatalogReader,
  type PageRequest,
  type Refusal,
} from '../application/catalog.ts';

interface UnitRow {
  readonly id: string;
  readonly district_id: string;
  readonly department: LocalizedText;
  readonly district: LocalizedText;
  readonly active: boolean;
}

const UNITS = `
  SELECT u.id, u.district_id, p.name AS department, d.name AS district,
         d.active AND c.published AS active
  FROM unit u
  JOIN department p ON p.id = u.department_id
  JOIN district d ON d.id = u.district_id
  JOIN city c ON c.id = d.city_id
  WHERE d.city_id = $1`;
const UNIT_ORDER = 'ORDER BY u.district_id, p.position, u.id';

const toUnit = ({ id, district_id, department, district }: UnitRow): Unit => ({
  id,
  districtId: district_id,
  name: unitName(department, district),
});

export class PostgresCatalogReader implements CatalogReader {
  constructor(private readonly pool: pg.Pool) {}

  async isReady(): Promise<boolean> {
    const { rows } = await this.pool.query<{ ready: boolean }>(
      'SELECT first_synced_at IS NOT NULL AS ready FROM catalog_state',
    );
    return rows[0]?.ready === true;
  }

  async activeUnits(cityId: string, { afterId, limit }: PageRequest): Promise<Unit[] | Refusal> {
    const refusal = await this.refusal(cityId, true);
    if (refusal) return refusal;
    // An inactive unit still marks a place in the order, so a walk goes on after a change.
    if (afterId && !(await this.exists(`${UNITS} AND u.id = $2`, cityId, afterId))) {
      return 'UNKNOWN_CURSOR';
    }
    const { rows } = await this.pool.query<UnitRow>(
      `${UNITS} AND d.active AND c.published
         AND ($2::uuid IS NULL OR (u.district_id, p.position, u.id) > (
           SELECT u.district_id, p.position, u.id
           FROM unit u JOIN department p ON p.id = u.department_id WHERE u.id = $2))
       ${UNIT_ORDER} LIMIT $3`,
      [cityId, afterId, limit + 1],
    );
    return rows.map(toUnit);
  }

  async categories(cityId: string, { afterId, limit }: PageRequest): Promise<Category[] | Refusal> {
    const refusal = await this.refusal(cityId, true);
    if (refusal) return refusal;
    const known = 'SELECT 1 FROM category WHERE city_id = $1 AND id = $2';
    if (afterId && !(await this.exists(known, cityId, afterId))) return 'UNKNOWN_CURSOR';
    const { rows } = await this.pool.query<Category>(
      `SELECT id, name, examples, status = 'ENABLED' AS enabled
       FROM category
       WHERE city_id = $1 AND ($2::uuid IS NULL
         OR (position, id) > (SELECT position, id FROM category WHERE id = $2))
       ORDER BY position, id LIMIT $3`,
      [cityId, afterId, limit + 1],
    );
    return rows;
  }

  async allUnits(cityId: string): Promise<CityUnit[] | Refusal> {
    const refusal = await this.refusal(cityId, false);
    if (refusal) return refusal;
    const { rows } = await this.pool.query<UnitRow>(`${UNITS} ${UNIT_ORDER}`, [cityId]);
    return rows.map((row) => ({ ...toUnit(row), active: row.active }));
  }

  async fileLimits(cityId: string): Promise<FileLimits | Refusal> {
    const refusal = await this.refusal(cityId, false);
    if (refusal) return refusal;
    const { rows } = await this.pool.query<{ published: boolean; limits: Record<string, number> }>(
      `SELECT c.published, jsonb_object_agg(s.key, s.value) AS limits
       FROM city c JOIN setting s ON s.city_id = c.id WHERE c.id = $1 GROUP BY c.id`,
      [cityId],
    );
    const { published = false, limits = {} } = rows[0] ?? {};
    const { max_photos, max_photo_bytes, max_videos, max_video_bytes } = limits;
    if (
      max_photos === undefined ||
      max_photo_bytes === undefined ||
      max_videos === undefined ||
      max_video_bytes === undefined
    ) {
      return 'NOT_READY';
    }
    return {
      published,
      maxPhotos: max_photos,
      maxPhotoBytes: max_photo_bytes,
      maxVideos: max_videos,
      maxVideoBytes: max_video_bytes,
    };
  }

  private async refusal(cityId: string, mustBePublished: boolean): Promise<Refusal | null> {
    const { rows } = await this.pool.query<{ published: boolean; is_read: boolean }>(
      'SELECT published, synced_at IS NOT NULL AS is_read FROM city WHERE id = $1',
      [cityId],
    );
    const [city] = rows;
    // Before the first run, an unknown city may simply not have been read yet.
    if (!city) return (await this.isReady()) ? 'UNKNOWN_CITY' : 'NOT_READY';
    if (mustBePublished && !city.published) return 'UNKNOWN_CITY';
    return city.is_read ? null : 'NOT_READY';
  }

  private async exists(query: string, ...values: string[]): Promise<boolean> {
    return (await this.pool.query(query, values)).rows.length > 0;
  }
}
