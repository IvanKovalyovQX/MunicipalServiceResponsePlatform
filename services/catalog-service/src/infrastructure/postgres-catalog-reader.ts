import type { Category, CityLimits, LocalizedText, RejectionReason, Unit } from '@msrp/contracts';
import {
  FILE_CEILING_BYTES,
  type CityFilters,
  type CityStructure,
  type CityUnit,
  type FileLimits,
  type SubmissionRules,
} from '@msrp/contracts/internal';
import type pg from 'pg';
import {
  unitName,
  type CatalogReader,
  type PageRequest,
  type Refusal,
} from '../application/catalog.ts';
import type { INITIAL_SETTINGS } from '../domain/initial-data.ts';
import { cityRefusal, IN_PANEL, isCatalogReady, type Audience } from './city-refusal.ts';

interface UnitRow {
  readonly id: string;
  readonly district_id: string;
  readonly department: LocalizedText;
  readonly district: LocalizedText;
  readonly active: boolean;
}

/** A unit with new staff and new complaints. Its department is `p`, its district `d` (ADM-06). */
const ACTIVE = 'd.active AND c.published AND p.deleted_at IS NULL';
/** The same, and staff can be given to it before its city is opened. */
const ACTIVE_FOR_ROLES = `d.active AND ${IN_PANEL} AND p.deleted_at IS NULL`;

const unitsWith = (active: string) => `
  SELECT u.id, u.district_id, p.name AS department, d.name AS district,
         ${active} AS active
  FROM unit u
  JOIN department p ON p.id = u.department_id
  JOIN district d ON d.id = u.district_id
  JOIN city c ON c.id = d.city_id
  WHERE d.city_id = $1`;
const UNITS = unitsWith(ACTIVE);
const UNIT_ORDER = 'ORDER BY u.district_id, p.position, u.id';

const toUnit = ({ id, district_id, department, district }: UnitRow): Unit => ({
  id,
  districtId: district_id,
  name: unitName(department, district),
});

interface RulesRow {
  readonly category: SubmissionRules['category'];
  readonly district: SubmissionRules['district'];
  readonly unit_id: string | null;
  readonly reasons: SubmissionRules['rejectionReasons'];
}

/** A category or route of another city is none. An inactive unit takes no new complaints. */
const RULES = `
  SELECT
    (SELECT jsonb_build_object('id', id, 'name', name, 'enabled', status = 'ENABLED')
     FROM category WHERE id = $2 AND city_id = c.id) AS category,
    (SELECT jsonb_build_object('id', id, 'name', name)
     FROM district WHERE id = $3 AND city_id = c.id AND active) AS district,
    (SELECT u.id
     FROM routing_rule r
     JOIN category k ON k.id = r.category_id AND k.city_id = c.id
     JOIN district place ON place.id = r.district_id AND place.city_id = c.id
     JOIN unit u ON u.id = r.unit_id
     JOIN department p ON p.id = u.department_id
     JOIN district d ON d.id = u.district_id AND d.city_id = c.id
     WHERE r.category_id = $2 AND r.district_id = $3 AND ${ACTIVE}) AS unit_id,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name)
                               ORDER BY position, code), '[]')
     FROM rejection_reason WHERE city_id = c.id AND status = 'ENABLED') AS reasons
  FROM city c WHERE c.id = $1`;

const REASONS = `
  SELECT code, name FROM rejection_reason
  WHERE city_id = $1 AND status = 'ENABLED' ORDER BY position, code`;

const STRUCTURE = `
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active)
                               ORDER BY id), '[]')
     FROM district WHERE city_id = $1) AS districts,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name,
                                                  'active', deleted_at IS NULL)
                               ORDER BY position, id), '[]')
     FROM department WHERE city_id = $1) AS departments,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'departmentId', u.department_id,
                                                  'districtId', u.district_id,
                                                  'overdueThresholdPercent',
                                                  u.overdue_threshold_percent)
                               ORDER BY u.id), '[]')
     FROM unit u JOIN department p ON p.id = u.department_id WHERE p.city_id = $1) AS units`;

const FILTERS = `
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name,
                                                  'enabled', status = 'ENABLED')
                               ORDER BY position, id), '[]')
     FROM category WHERE city_id = $1) AS categories,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY id), '[]')
     FROM district WHERE city_id = $1 AND active) AS districts`;

class MissingSetting extends Error {}

function orNotReady<T>(build: () => T): T | Refusal {
  try {
    return build();
  } catch (error) {
    if (error instanceof MissingSetting) return 'NOT_READY';
    throw error;
  }
}

export class PostgresCatalogReader implements CatalogReader {
  constructor(private readonly pool: pg.Pool) {}

  isReady(): Promise<boolean> {
    return isCatalogReady(this.pool);
  }

  async activeUnits(cityId: string, { afterId, limit }: PageRequest): Promise<Unit[] | Refusal> {
    const refusal = await this.refusal(cityId, 'RESIDENTS');
    if (refusal) return refusal;
    // An inactive unit still marks a place in the order, so a walk goes on after a change.
    if (afterId && !(await this.exists(`${UNITS} AND u.id = $2`, cityId, afterId))) {
      return 'UNKNOWN_CURSOR';
    }
    const { rows } = await this.pool.query<UnitRow>(
      `${UNITS} AND ${ACTIVE}
         AND ($2::uuid IS NULL OR (u.district_id, p.position, u.id) > (
           SELECT u.district_id, p.position, u.id
           FROM unit u JOIN department p ON p.id = u.department_id WHERE u.id = $2))
       ${UNIT_ORDER} LIMIT $3`,
      [cityId, afterId, limit + 1],
    );
    return rows.map(toUnit);
  }

  async categories(cityId: string, { afterId, limit }: PageRequest): Promise<Category[] | Refusal> {
    const refusal = await this.refusal(cityId, 'RESIDENTS');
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

  async allUnits(cityId: string, audience: 'ROLES' | 'SERVICES'): Promise<CityUnit[] | Refusal> {
    const refusal = await this.refusal(cityId, audience);
    if (refusal) return refusal;
    const units = audience === 'ROLES' ? unitsWith(ACTIVE_FOR_ROLES) : UNITS;
    const { rows } = await this.pool.query<UnitRow>(`${units} ${UNIT_ORDER}`, [cityId]);
    return rows.map((row) => ({ ...toUnit(row), active: row.active }));
  }

  async structure(cityId: string): Promise<CityStructure | Refusal> {
    const refusal = await this.refusal(cityId, 'SERVICES');
    if (refusal) return refusal;
    const { rows } = await this.pool.query<CityStructure>(STRUCTURE, [cityId]);
    return rows[0] ?? 'NOT_READY';
  }

  async filters(cityId: string): Promise<CityFilters | Refusal> {
    const refusal = await this.refusal(cityId, 'SERVICES');
    if (refusal) return refusal;
    const { rows } = await this.pool.query<CityFilters>(FILTERS, [cityId]);
    return rows[0] ?? 'NOT_READY';
  }

  async fileLimits(cityId: string): Promise<FileLimits | Refusal> {
    const settings = await this.settings(cityId, 'SERVICES');
    if (typeof settings === 'string') return settings;
    const { published, value } = settings;
    return orNotReady(() => ({
      published,
      maxPhotos: value('max_photos'),
      maxPhotoBytes: value('max_photo_bytes'),
      maxVideos: value('max_videos'),
      maxVideoBytes: value('max_video_bytes'),
    }));
  }

  async cityLimits(cityId: string): Promise<CityLimits | Refusal> {
    const settings = await this.settings(cityId, 'RESIDENTS');
    if (typeof settings === 'string') return settings;
    const { value } = settings;
    return orNotReady(() => ({
      maxPhotos: value('max_photos'),
      maxPhotoBytes: Math.min(value('max_photo_bytes'), FILE_CEILING_BYTES),
      maxVideos: value('max_videos'),
      maxVideoBytes: Math.min(value('max_video_bytes'), FILE_CEILING_BYTES),
      complaintsPerDay: value('complaints_per_day'),
    }));
  }

  async rejectionReasons(cityId: string): Promise<RejectionReason[] | Refusal> {
    const refusal = await this.refusal(cityId, 'SERVICES');
    if (refusal) return refusal;
    return (await this.pool.query<RejectionReason>(REASONS, [cityId])).rows;
  }

  async submissionRules(
    cityId: string,
    categoryId: string,
    districtId: string,
  ): Promise<SubmissionRules | Refusal> {
    const settings = await this.settings(cityId, 'SERVICES');
    if (typeof settings === 'string') return settings;
    const { rows } = await this.pool.query<RulesRow>(RULES, [cityId, categoryId, districtId]);
    const { category = null, district = null, unit_id = null, reasons = [] } = rows[0] ?? {};
    const { value } = settings;
    return orNotReady(() => ({
      category,
      district,
      unitId: unit_id,
      resolutionHours: value('resolution_hours'),
      reopenWindowHours: value('reopen_window_hours'),
      complaintsPerDay: value('complaints_per_day'),
      maxPhotos: value('max_photos'),
      maxVideos: value('max_videos'),
      rejectionReasons: reasons,
    }));
  }

  /** Every setting of a city. `value` throws for a missing one: there is no built-in value. */
  private async settings(cityId: string, audience: Audience) {
    const refusal = await this.refusal(cityId, audience);
    if (refusal) return refusal;
    const { rows } = await this.pool.query<{
      published: boolean;
      settings: Record<string, number>;
    }>(
      `SELECT c.published, jsonb_object_agg(s.key, s.value) AS settings
       FROM city c JOIN setting s ON s.city_id = c.id WHERE c.id = $1 GROUP BY c.id`,
      [cityId],
    );
    const { published = false, settings = {} } = rows[0] ?? {};
    const value = (key: keyof typeof INITIAL_SETTINGS): number => {
      const found = settings[key];
      if (found === undefined) throw new MissingSetting();
      return found;
    };
    return { published, value };
  }

  private refusal(cityId: string, audience: Audience): Promise<Refusal | null> {
    return cityRefusal(this.pool, cityId, { audience });
  }

  private async exists(query: string, ...values: string[]): Promise<boolean> {
    return (await this.pool.query(query, values)).rows.length > 0;
  }
}
