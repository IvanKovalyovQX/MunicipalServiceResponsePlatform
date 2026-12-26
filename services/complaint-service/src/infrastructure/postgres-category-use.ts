import type pg from 'pg';
import type { CategoryUseStore } from '../application/category-use.ts';

export class PostgresCategoryUse implements CategoryUseStore {
  constructor(private readonly pool: pg.Pool) {}

  async hasComplaints(categoryId: string): Promise<boolean> {
    const { rows } = await this.pool.query<{ used: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM complaint WHERE category_id = $1) AS used',
      [categoryId],
    );
    const [row] = rows;
    // Never a guess: the caller deletes the category when it hears "no".
    if (!row) throw new Error('The database did not say whether a category has complaints');
    return row.used;
  }
}
