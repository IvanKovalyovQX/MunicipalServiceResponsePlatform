import type { AdminCategoryRouting, AdminRoutingRule, AdminUnit } from '@msrp/contracts';
import type pg from 'pg';
import type { PageRequest, Refusal } from '../application/catalog.ts';
import type {
  RouteChange,
  RoutePlace,
  RouteRecord,
  RouteStore,
} from '../application/route-admin.ts';
import { inCity, readPage, writeAudit } from './admin-database.ts';
import { cityRefusal } from './city-refusal.ts';
import { ADMIN_WRITE_MS } from './postgres-category-store.ts';

/**
 * One route of a district `place`, with its unit if there is one. `active` is what a submission
 * takes for an active unit: `ACTIVE` in `postgres-catalog-reader.ts`, in a published city.
 */
const RULE = `jsonb_build_object(
  'district', jsonb_build_object('id', place.id, 'name', place.name, 'active', place.active),
  'unit', CASE WHEN u.id IS NOT NULL THEN jsonb_build_object(
    'id', u.id, 'departmentId', p.id, 'departmentName', p.name,
    'districtId', d.id, 'districtName', d.name,
    'active', d.active AND d.city_id = place.city_id AND p.deleted_at IS NULL) END)`;
const rulesOf = (category: string) => `district place
  LEFT JOIN routing_rule r ON r.district_id = place.id AND r.category_id = ${category}
  LEFT JOIN unit u ON u.id = r.unit_id
  LEFT JOIN department p ON p.id = u.department_id
  LEFT JOIN district d ON d.id = u.district_id`;

export class PostgresRouteStore implements RouteStore {
  constructor(private readonly pool: pg.Pool) {}

  routing(cityId: string, page: PageRequest): Promise<AdminCategoryRouting[] | Refusal> {
    const columns = `id, name, status = 'ENABLED' AS enabled, department_id AS "departmentId",
      (SELECT coalesce(jsonb_agg(${RULE} ORDER BY place.id), '[]') FROM ${rulesOf('category.id')}
       WHERE place.city_id = category.city_id) AS rules`;
    return readPage<AdminCategoryRouting>(this.pool, { table: 'category', columns }, cityId, page);
  }

  async units(cityId: string, { afterId, limit }: PageRequest): Promise<AdminUnit[] | Refusal> {
    const refusal = await cityRefusal(this.pool, cityId, { mustBePublished: true });
    if (refusal) return refusal;
    const all = `FROM unit u JOIN department p ON p.id = u.department_id
      JOIN district d ON d.id = u.district_id WHERE d.city_id = $1`;
    if (afterId) {
      // Also one whose department was deleted meanwhile: it still marks its place.
      const known = await this.pool.query(`SELECT 1 ${all} AND u.id = $2`, [cityId, afterId]);
      if (known.rows.length === 0) return 'UNKNOWN_CURSOR';
    }
    const { rows } = await this.pool.query<AdminUnit>(
      `SELECT u.id, u.district_id AS "districtId", u.department_id AS "departmentId" ${all}
         AND p.deleted_at IS NULL
         AND ($2::uuid IS NULL OR (u.district_id, p.position, u.id) >
           (SELECT u.district_id, p.position, u.id ${all} AND u.id = $2))
       ORDER BY u.district_id, p.position, u.id LIMIT $3`,
      [cityId, afterId, limit + 1],
    );
    return rows;
  }

  async cityOf(categoryId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ city_id: string }>(
      `SELECT k.city_id FROM category k JOIN city c ON c.id = k.city_id
       WHERE k.id = $1 AND c.published`,
      [categoryId],
    );
    return rows[0]?.city_id ?? null;
  }

  inCity<T>(cityId: string, work: (change: RouteChange) => Promise<T>) {
    return inCity({ pool: this.pool, limitMs: ADMIN_WRITE_MS }, cityId, (client) =>
      work(new PostgresRouteChange(client, cityId)),
    );
  }
}

class PostgresRouteChange implements RouteChange {
  constructor(
    private readonly client: pg.PoolClient,
    private readonly cityId: string,
  ) {}

  async hasCategory(id: string): Promise<boolean> {
    const found = 'SELECT 1 FROM category WHERE id = $1 AND city_id = $2';
    return (await this.client.query(found, [id, this.cityId])).rows.length > 0;
  }

  async rule({ categoryId, districtId }: RoutePlace): Promise<AdminRoutingRule | null> {
    const { rows } = await this.client.query<{ rule: AdminRoutingRule }>(
      `SELECT ${RULE} AS rule FROM ${rulesOf('$1')} WHERE place.id = $2 AND place.city_id = $3`,
      [categoryId, districtId, this.cityId],
    );
    return rows[0]?.rule ?? null;
  }

  async unit(id: string): Promise<{ districtId: string; isClosed: boolean } | null> {
    const { rows } = await this.client.query<{ districtId: string; isClosed: boolean }>(
      `SELECT u.district_id AS "districtId", p.deleted_at IS NOT NULL AS "isClosed"
       FROM unit u JOIN department p ON p.id = u.department_id WHERE u.id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async set({ categoryId, districtId }: RoutePlace, unitId: string): Promise<void> {
    await this.client.query(
      `INSERT INTO routing_rule (category_id, district_id, unit_id) VALUES ($1, $2, $3)
       ON CONFLICT (category_id, district_id) DO UPDATE SET unit_id = excluded.unit_id`,
      [categoryId, districtId, unitId],
    );
  }

  async remove({ categoryId, districtId }: RoutePlace): Promise<void> {
    await this.client.query(
      'DELETE FROM routing_rule WHERE category_id = $1 AND district_id = $2',
      [categoryId, districtId],
    );
  }

  record({ categoryId, ...entry }: RouteRecord): Promise<void> {
    return writeAudit(this.client, { ...entry, entityType: 'CATEGORY', entityId: categoryId });
  }
}
