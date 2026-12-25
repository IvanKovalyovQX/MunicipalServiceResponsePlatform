import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import type {
  ComplaintHistoryPage,
  ComplaintSubscription,
  OwnComplaint,
  OwnComplaintPage,
  Problem,
  PublicComplaint,
  SimilarComplaintPage,
  SubmitComplaint,
  SubmittedComplaint,
} from '@msrp/contracts';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
  type Actor,
} from '@msrp/service-kit';
import { keys } from 'media-service/test-harness';
import { expectSchema } from './contract.ts';
import { K, O1 } from './stand-ins.ts';

export const GATEWAY_TOKEN = 'complaint-gateway-token';
export const TEXT = "Яма біля під'їзду, MARKER-4471";

export interface Reply<T> {
  readonly status: number;
  readonly body: T;
  readonly retryAfter: number | null;
}
export const problem = ({ body }: Reply<unknown>) => body as Problem;
export const content = (
  mediaIds: readonly string[],
  over: Partial<SubmitComplaint> = {},
): SubmitComplaint => ({
  ...{ objectId: O1, categoryId: K, description: TEXT, mediaIds: [...mediaIds] },
  ...over,
});

/** What the gateway can call, at any address. */
export class Client {
  constructor(readonly url: string) {}

  async call<T>(
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: unknown,
  ): Promise<Reply<T>> {
    const response = await fetch(`${this.url}${path}`, {
      method,
      headers: { ...headers, ...(body !== undefined && { 'content-type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    const retryAfter = response.headers.get('retry-after');
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : null) as T,
      retryAfter: retryAfter === null ? null : Number(retryAfter),
    };
  }

  async as<T>(
    actor: Actor,
    method: string,
    path: string,
    { body, headers = {}, audience = 'complaint-service' }: AsOptions = {},
  ): Promise<Reply<T>> {
    const signed = signAssertion(actor, audience, keys.privateKey, systemClock);
    const known = { [SERVICE_TOKEN_HEADER]: GATEWAY_TOKEN, [ASSERTION_HEADER]: signed };
    return this.call<T>(method, `/api/v1${path}`, { ...known, ...headers }, body);
  }

  async submit(actor: Actor, body: unknown, key: string = randomUUID()) {
    const headers = { 'Idempotency-Key': key };
    const reply = await this.as<SubmittedComplaint>(actor, 'POST', '/complaints', {
      ...{ body, headers },
    });
    if (reply.status < 300) expectSchema('SubmittedComplaint', reply.body);
    return reply;
  }
  /** As a client repeats it: after an answer that names a time, for at most ten seconds. */
  async repeat(actor: Actor, body: unknown, key: string) {
    const endsAt = Date.now() + 10_000;
    for (;;) {
      const reply = await this.submit(actor, body, key).catch(() => null);
      const isRunning = reply === null || (reply.status === 409 && reply.retryAfter !== null);
      if (!isRunning || Date.now() > endsAt) {
        if (!reply) throw new Error('No answer');
        return reply;
      }
      await pause((reply?.retryAfter ?? 1) * 1000);
    }
  }
  /** The ID of a new complaint. Fails when it is refused. */
  async submitted(actor: Actor, body: unknown): Promise<string> {
    const { status, body: answer } = await this.submit(actor, body);
    if (status !== 201) throw new Error(`Refused: ${status} ${JSON.stringify(answer)}`);
    return answer.id;
  }

  private async read<T>(schema: string, reply: Promise<Reply<T>>): Promise<Reply<T>> {
    const found = await reply;
    expectSchema(found.status === 200 ? schema : 'Problem', found.body);
    return found;
  }
  private open = <T>(path: string) =>
    this.call<T>('GET', `/api/v1${path}`, { [SERVICE_TOKEN_HEADER]: GATEWAY_TOKEN });

  history = (objectId: string, query = '') =>
    this.read(
      'ComplaintHistoryPage',
      this.open<ComplaintHistoryPage>(`/objects/${objectId}/complaints${query}`),
    );
  page = (id: string) =>
    this.read('PublicComplaint', this.open<PublicComplaint>(`/complaints/${id}`));
  own = (actor: Actor, query = '') =>
    this.read(
      'OwnComplaintPage',
      this.as<OwnComplaintPage>(actor, 'GET', `/me/complaints${query}`),
    );
  ownPage = (actor: Actor, id: string) =>
    this.read('OwnComplaint', this.as<OwnComplaint>(actor, 'GET', `/me/complaints/${id}`));
  similar = (actor: Actor, query: string) =>
    this.read(
      'SimilarComplaintPage',
      this.as<SimilarComplaintPage>(actor, 'GET', `/me/similar-complaints${query}`),
    );
  subscription = (actor: Actor, id: string) =>
    this.read(
      'ComplaintSubscription',
      this.as<ComplaintSubscription>(actor, 'GET', `/complaints/${id}/subscription`),
    );
  subscribe = (actor: Actor, id: string) =>
    this.as<null>(actor, 'PUT', `/complaints/${id}/subscription`);
  unsubscribe = (actor: Actor, id: string) =>
    this.as<null>(actor, 'DELETE', `/complaints/${id}/subscription`);
}
interface AsOptions {
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
  readonly audience?: string;
}
