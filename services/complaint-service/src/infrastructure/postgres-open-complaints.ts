import type pg from 'pg';
import type { OpenComplaintCounts, OpenComplaintStore } from '../application/open-complaints.ts';

export class PostgresOpenComplaints implements OpenComplaintStore {
  constructor(private readonly pool: pg.Pool) {}

  /** One statement, so both lists count the same complaints. */
  async count(cityId: string): Promise<OpenComplaintCounts> {
    const { rows } = await this.pool.query<{
      objectId: string | null;
      districtId: string | null;
      count: number;
    }>(
      `SELECT object_id AS "objectId", district_id AS "districtId", count(*)::int AS count
       FROM complaint WHERE city_id = $1 AND status IN ('OPEN', 'IN_PROGRESS')
       GROUP BY GROUPING SETS ((object_id), (district_id))`,
      [cityId],
    );
    return {
      objects: rows.flatMap(({ objectId, count }) => (objectId ? [{ objectId, count }] : [])),
      districts: rows.flatMap(({ districtId, count }) =>
        districtId ? [{ districtId, count }] : [],
      ),
    };
  }
}
