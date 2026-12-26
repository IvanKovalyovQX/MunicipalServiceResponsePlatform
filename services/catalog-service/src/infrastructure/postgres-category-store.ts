import { randomUUID } from 'node:crypto';
import type { AdminCategory, AdminDepartment, LocalizedText } from '@msrp/contracts';
import type pg from 'pg';
import type { PageRequest, Refusal } from '../application/catalog.ts';
import type { AuditRecord, CategoryStore, CityChange } from '../application/category-admin.ts';
import type { Category } from '../domain/category.ts';
import type { Route, Unit } from '../domain/routes.ts';
import { cityRefusal } from './city-refusal.ts';

/** The whole transaction, with its waiting for the city. `DELETION_WAIT_MS` counts on it. */
export const ADMIN_WRITE_MS = 3_000;

interface CategoryRow {
  readonly id: string;
  readonly city_id: string;
  readonly department_id: string;
  readonly name: LocalizedText;
  readonly examples: LocalizedText;
  readonly enabled: boolean;
  readonly version: number;
  readonly disabled_at: Date | null;
}
const COLUMNS = `k.id, k.city_id, k.department_id, k.name, k.examples,
  k.status = 'ENABLED' AS enabled, k.version, k.disabled_at`;
const toCategory = (row: CategoryRow): Category => ({
  ...{ id: row.id, cityId: row.city_id, departmentId: row.department_id },
  ...{ name: row.name, examples: row.examples, enabled: row.enabled },
  ...{ version: row.version, disabledAt: row.disabled_at },
});
const statusOf = ({ enabled }: Category) => (enabled ? 'ENABLED' : 'DISABLED');

export class PostgresCategoryStore implements CategoryStore {
  constructor(private readonly pool: pg.Pool) {}

  categories(cityId: string, page: PageRequest): Promise<AdminCategory[] | Refusal> {
    const columns = `id, name, examples, status = 'ENABLED' AS enabled,
      department_id AS "departmentId", version`;
    return this.page<AdminCategory>('category', columns, cityId, page);
  }

  departments(cityId: string, page: PageRequest): Promise<AdminDepartment[] | Refusal> {
    const columns = `id, name, status = 'ENABLED' AS enabled`;
    return this.page<AdminDepartment>('department', columns, cityId, page);
  }

  async find(id: string): Promise<Category | null> {
    const { rows } = await this.pool.query<CategoryRow>(
      `SELECT ${COLUMNS} FROM category k JOIN city c ON c.id = k.city_id
       WHERE k.id = $1 AND c.published`,
      [id],
    );
    return rows[0] ? toCategory(rows[0]) : null;
  }

  /**
   * The city comes first. A synchronisation that adds a district refers to the city, so either the
   * new district is seen here or that run sees the new category (spec 5.3).
   */
  async inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | Refusal> {
    const client = await this.pool.connect();
    let isBroken = false;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('transaction_timeout', $1, true)`, [
        String(ADMIN_WRITE_MS),
      ]);
      const refusal = await cityRefusal(client, cityId, {
        ...{ mustBePublished: true, lock: 'FOR UPDATE' },
      });
      const result = refusal ?? (await work(new PostgresCityChange(client, cityId)));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {
        isBroken = true;
      });
      throw error;
    } finally {
      client.release(isBroken);
    }
  }

  private async page<Row extends { readonly id: string }>(
    table: 'category' | 'department',
    columns: string,
    cityId: string,
    { afterId, limit }: PageRequest,
  ): Promise<Row[] | Refusal> {
    const refusal = await cityRefusal(this.pool, cityId, { mustBePublished: true });
    if (refusal) return refusal;
    if (afterId) {
      const known = `SELECT 1 FROM ${table} WHERE city_id = $1 AND id = $2`;
      if ((await this.pool.query(known, [cityId, afterId])).rows.length === 0) {
        return 'UNKNOWN_CURSOR';
      }
    }
    const { rows } = await this.pool.query<Row>(
      `SELECT ${columns} FROM ${table}
       WHERE city_id = $1 AND ($2::uuid IS NULL
         OR (position, id) > (SELECT position, id FROM ${table} WHERE id = $2))
       ORDER BY position, id LIMIT $3`,
      [cityId, afterId, limit + 1],
    );
    return rows;
  }
}

class PostgresCityChange implements CityChange {
  constructor(
    private readonly client: pg.PoolClient,
    private readonly cityId: string,
  ) {}

  async categories(): Promise<Category[]> {
    const { rows } = await this.client.query<CategoryRow>(
      `SELECT ${COLUMNS} FROM category k WHERE k.city_id = $1 ORDER BY k.position, k.id`,
      [this.cityId],
    );
    return rows.map(toCategory);
  }

  async department(id: string): Promise<{ enabled: boolean } | null> {
    const { rows } = await this.client.query<{ enabled: boolean }>(
      `SELECT status = 'ENABLED' AS enabled FROM department WHERE id = $1 AND city_id = $2`,
      [id, this.cityId],
    );
    return rows[0] ?? null;
  }

  async units(): Promise<Unit[]> {
    const { rows } = await this.client.query<Unit>(
      `SELECT u.id, u.department_id AS "departmentId", u.district_id AS "districtId"
       FROM unit u JOIN district d ON d.id = u.district_id
       WHERE d.city_id = $1 ORDER BY u.district_id, u.id`,
      [this.cityId],
    );
    return rows;
  }

  async routes(categoryId: string): Promise<Route[]> {
    const { rows } = await this.client.query<Route>(
      `SELECT district_id AS "districtId", unit_id AS "unitId" FROM routing_rule
       WHERE category_id = $1 ORDER BY district_id`,
      [categoryId],
    );
    return rows;
  }

  async add(category: Category, code: string, routes: readonly Route[]): Promise<void> {
    const { id, departmentId, name, examples, version, disabledAt } = category;
    await this.client.query(
      `INSERT INTO category (id, city_id, code, position, department_id, name, examples, status,
         version, disabled_at)
       SELECT $1, $2, $3, coalesce(max(position), 0) + 1, $4, $5, $6, $7, $8, $9
       FROM category WHERE city_id = $2`,
      [
        ...[id, this.cityId, code, departmentId, name, examples],
        ...[statusOf(category), version, disabledAt],
      ],
    );
    await this.client.query(
      `INSERT INTO routing_rule (category_id, district_id, unit_id)
       SELECT $1, * FROM unnest($2::uuid[], $3::uuid[])`,
      [id, routes.map((it) => it.districtId), routes.map((it) => it.unitId)],
    );
  }

  async save(category: Category): Promise<void> {
    const { id, departmentId, name, examples, version, disabledAt } = category;
    await this.client.query(
      `UPDATE category SET department_id = $2, name = $3, examples = $4, status = $5,
         version = $6, disabled_at = $7 WHERE id = $1`,
      [id, departmentId, name, examples, statusOf(category), version, disabledAt],
    );
  }

  async saveRoutes(categoryId: string, routes: readonly Route[]): Promise<void> {
    await this.client.query(
      `UPDATE routing_rule r SET unit_id = wanted.unit_id
       FROM unnest($2::uuid[], $3::uuid[]) AS wanted (district_id, unit_id)
       WHERE r.category_id = $1 AND r.district_id = wanted.district_id
         AND r.unit_id <> wanted.unit_id`,
      [categoryId, routes.map((it) => it.districtId), routes.map((it) => it.unitId)],
    );
  }

  async remove(categoryId: string): Promise<void> {
    await this.client.query('DELETE FROM routing_rule WHERE category_id = $1', [categoryId]);
    await this.client.query('DELETE FROM category WHERE id = $1', [categoryId]);
  }

  async record(entry: AuditRecord): Promise<void> {
    const { actorId, cityId, categoryId, action, before, after, at } = entry;
    await this.client.query(
      `INSERT INTO catalog_audit_log (id, actor_id, city_id, entity_type, entity_id, action,
         old_value, new_value, created_at)
       VALUES ($1, $2, $3, 'CATEGORY', $4, $5, $6, $7, $8)`,
      [randomUUID(), actorId, cityId, categoryId, action, before, after, at],
    );
  }
}
