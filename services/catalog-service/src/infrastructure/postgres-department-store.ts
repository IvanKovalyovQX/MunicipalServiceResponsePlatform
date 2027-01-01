import type { AdminDepartment, LocalizedText } from '@msrp/contracts';
import type pg from 'pg';
import type { PageRequest, Refusal } from '../application/catalog.ts';
import type {
  DepartmentChange,
  DepartmentRecord,
  DepartmentStore,
} from '../application/department-admin.ts';
import type { Department, DepartmentUnit, DepartmentUse } from '../domain/department.ts';
import { inCity, readPage, writeAudit } from './admin-database.ts';
import { IN_PANEL } from './city-refusal.ts';
import { ADMIN_WRITE_MS } from './postgres-category-store.ts';

interface DepartmentRow {
  readonly id: string;
  readonly city_id: string;
  readonly code: string;
  readonly name: LocalizedText;
  readonly enabled: boolean;
  readonly version: number;
}
const COLUMNS = `p.id, p.city_id, p.code, p.name, p.status = 'ENABLED' AS enabled, p.version`;
const toDepartment = ({ city_id, ...row }: DepartmentRow): Department => ({
  ...{ id: row.id, cityId: city_id, code: row.code },
  ...{ name: row.name, enabled: row.enabled, version: row.version },
});

/** A deleted department is nowhere here: its row stays only for its units. */
export class PostgresDepartmentStore implements DepartmentStore {
  constructor(private readonly pool: pg.Pool) {}

  list(cityId: string, page: PageRequest): Promise<AdminDepartment[] | Refusal> {
    const list = {
      table: 'department' as const,
      columns: `id, name, status = 'ENABLED' AS enabled, version`,
      shown: 'deleted_at IS NULL',
    };
    return readPage<AdminDepartment>(this.pool, list, cityId, page);
  }

  async cityOf(id: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ city_id: string }>(
      `SELECT p.city_id FROM department p JOIN city c ON c.id = p.city_id
       WHERE p.id = $1 AND p.deleted_at IS NULL AND ${IN_PANEL}`,
      [id],
    );
    return rows[0]?.city_id ?? null;
  }

  inCity<T>(cityId: string, work: (change: DepartmentChange) => Promise<T>) {
    return inCity({ pool: this.pool, limitMs: ADMIN_WRITE_MS }, cityId, (client) =>
      work(new PostgresDepartmentChange(client, cityId)),
    );
  }
}

class PostgresDepartmentChange implements DepartmentChange {
  constructor(
    private readonly client: pg.PoolClient,
    private readonly cityId: string,
  ) {}

  async departments(): Promise<Department[]> {
    const { rows } = await this.client.query<DepartmentRow>(
      `SELECT ${COLUMNS} FROM department p WHERE p.city_id = $1 AND p.deleted_at IS NULL
       ORDER BY p.position, p.id`,
      [this.cityId],
    );
    return rows.map(toDepartment);
  }

  async districtIds(): Promise<string[]> {
    const { rows } = await this.client.query<{ id: string }>(
      'SELECT id FROM district WHERE city_id = $1 ORDER BY id',
      [this.cityId],
    );
    return rows.map(({ id }) => id);
  }

  async units(departmentId: string): Promise<DepartmentUnit[]> {
    const { rows } = await this.client.query<DepartmentUnit>(
      `SELECT district_id AS "districtId", id AS "unitId" FROM unit
       WHERE department_id = $1 ORDER BY district_id`,
      [departmentId],
    );
    return rows;
  }

  async useOf(departmentId: string): Promise<DepartmentUse> {
    const { rows } = await this.client.query<DepartmentUse>(
      `SELECT EXISTS (SELECT 1 FROM category WHERE department_id = $1) AS categories,
         EXISTS (SELECT 1 FROM routing_rule r JOIN unit u ON u.id = r.unit_id
                 WHERE u.department_id = $1) AS routes`,
      [departmentId],
    );
    if (!rows[0]) throw new Error('No answer about the use of a department');
    return rows[0];
  }

  async add(department: Department, units: readonly DepartmentUnit[]): Promise<void> {
    const { id, code, name, version } = department;
    await this.client.query(
      `INSERT INTO department (id, city_id, code, position, name, status, version)
       SELECT $1, $2, $3, coalesce(max(position), 0) + 1, $4, 'ENABLED', $5
       FROM department WHERE city_id = $2`,
      [id, this.cityId, code, name, version],
    );
    await this.client.query(
      `INSERT INTO unit (id, department_id, district_id)
       SELECT unit_id, $1, district_id FROM unnest($2::uuid[], $3::uuid[])
         AS wanted (unit_id, district_id)`,
      [id, units.map((it) => it.unitId), units.map((it) => it.districtId)],
    );
  }

  async rename({ id, name, version }: Department): Promise<void> {
    await this.client.query('UPDATE department SET name = $2, version = $3 WHERE id = $1', [
      ...[id, name, version],
    ]);
  }

  async close({ id, version }: Department, at: Date): Promise<void> {
    await this.client.query(
      `UPDATE department SET status = 'DISABLED', deleted_at = $2, version = $3 WHERE id = $1`,
      [id, at, version + 1],
    );
  }

  record({ departmentId, ...entry }: DepartmentRecord): Promise<void> {
    return writeAudit(this.client, { ...entry, entityType: 'DEPARTMENT', entityId: departmentId });
  }
}
