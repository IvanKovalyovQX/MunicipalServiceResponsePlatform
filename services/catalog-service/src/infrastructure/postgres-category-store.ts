import type { AdminCategory, LocalizedText } from '@msrp/contracts';
import type pg from 'pg';
import type { PageRequest, Refusal } from '../application/catalog.ts';
import type { AuditRecord, CategoryStore, CityChange } from '../application/category-admin.ts';
import type { Category } from '../domain/category.ts';
import type { Route, Unit } from '../domain/routes.ts';
import { inCity, readPage, writeAudit } from './admin-database.ts';
import { IN_PANEL } from './city-refusal.ts';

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
    return readPage<AdminCategory>(this.pool, { table: 'category', columns }, cityId, page);
  }

  async find(id: string): Promise<Category | null> {
    const { rows } = await this.pool.query<CategoryRow>(
      `SELECT ${COLUMNS} FROM category k JOIN city c ON c.id = k.city_id
       WHERE k.id = $1 AND ${IN_PANEL}`,
      [id],
    );
    return rows[0] ? toCategory(rows[0]) : null;
  }

  inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | Refusal> {
    return inCity({ pool: this.pool, limitMs: ADMIN_WRITE_MS }, cityId, (client) =>
      work(new PostgresCityChange(client, cityId)),
    );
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
      `SELECT status = 'ENABLED' AS enabled FROM department
       WHERE id = $1 AND city_id = $2 AND deleted_at IS NULL`,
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

  record({ categoryId, ...entry }: AuditRecord): Promise<void> {
    return writeAudit(this.client, { ...entry, entityType: 'CATEGORY', entityId: categoryId });
  }
}
