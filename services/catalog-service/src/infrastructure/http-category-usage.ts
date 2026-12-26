import type { CategoryUse } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { CategoryUsage } from '../application/category-admin.ts';

const LIMIT_MS = 1_500;

/** The internal API of complaint-service. Anything but a clear answer is an error (spec 5.4). */
export class HttpCategoryUsage implements CategoryUsage {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async hasComplaints(categoryId: string): Promise<boolean> {
    const response = await fetch(`${this.baseUrl}/internal/categories/${categoryId}/complaints`, {
      headers: { [SERVICE_TOKEN_HEADER]: this.token },
      redirect: 'error',
      // Also covers reading the answer.
      signal: AbortSignal.timeout(LIMIT_MS),
    });
    const text = await response.text();
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    const { hasComplaints } = (JSON.parse(text) ?? {}) as Partial<CategoryUse>;
    if (typeof hasComplaints !== 'boolean') throw new Error('No clear answer');
    return hasComplaints;
  }
}
