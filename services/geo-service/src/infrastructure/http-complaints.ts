import type { OpenComplaints as Answer } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { OpenComplaintCounts, OpenComplaints } from '../application/map-effects.ts';

/** The gateway waits 5 seconds, and two reads of the database come first. */
export const COMPLAINTS_LIMIT_MS = 2_000;

const isCount = (value: unknown) => Number.isInteger(value) && Number(value) > 0;

/** Every item has an ID and a count, or the whole answer counts as none. */
function readCounts(items: unknown, key: string): Map<string, number> {
  if (!Array.isArray(items)) throw new Error('No clear answer');
  return new Map(
    (items as unknown[]).map((item) => {
      const { [key]: id, count } = (item ?? {}) as Record<string, unknown>;
      if (typeof id !== 'string' || !isCount(count)) throw new Error('No clear answer');
      return [id, Number(count)];
    }),
  );
}

/** The internal API of complaint-service. Anything but a clear answer is an error. */
export class HttpComplaints implements OpenComplaints {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async count(cityId: string): Promise<OpenComplaintCounts> {
    const response = await fetch(`${this.baseUrl}/internal/cities/${cityId}/open-complaints`, {
      headers: { [SERVICE_TOKEN_HEADER]: this.token },
      redirect: 'error',
      // Also covers reading the answer.
      signal: AbortSignal.timeout(COMPLAINTS_LIMIT_MS),
    });
    const text = await response.text();
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    const { objects, districts } = (JSON.parse(text) ?? {}) as Partial<Answer>;
    return {
      objects: readCounts(objects, 'objectId'),
      districts: readCounts(districts, 'districtId'),
    };
  }
}
