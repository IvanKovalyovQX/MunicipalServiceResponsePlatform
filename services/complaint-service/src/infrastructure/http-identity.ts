import type { StaffNames, StaffNamesRequest } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { Identity } from '../application/ports.ts';
import { call } from './http-call.ts';

/** The most that identity-service names at once. */
const BATCH = 100;

export class HttpIdentity implements Identity {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async staffNames(ids: readonly string[], limitMs: number): Promise<ReadonlyMap<string, string>> {
    const batches: string[][] = [];
    for (let at = 0; at < ids.length; at += BATCH) batches.push(ids.slice(at, at + BATCH));
    const answers = await Promise.all(
      batches.map(async (batch) => {
        const request: StaffNamesRequest = { ids: batch };
        const { body } = await call(`${this.baseUrl}/internal/staff/names`, {
          ...{ dependency: 'identity', limitMs, accept: [200], body: request },
          headers: { [SERVICE_TOKEN_HEADER]: this.token },
        });
        return (body as StaffNames).items;
      }),
    );
    return new Map(answers.flat().map(({ id, name }) => [id, name]));
  }
}
