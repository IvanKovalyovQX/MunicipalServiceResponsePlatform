import { generateKeyPairSync, randomUUID } from 'node:crypto';
import type { MediaItem, MediaKind, UploadTicket } from '@msrp/contracts';
import type { MediaFacts, MediaLinks } from '@msrp/contracts/internal';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  type Actor,
} from '@msrp/service-kit';
import { CITY_A } from './catalog-stand-in.ts';
import { expectInternal } from './contract.ts';

export const keys = generateKeyPairSync('ed25519');
export const TOKENS = { gateway: 'gateway-token', complaint: 'complaint-token' };
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

const session = { sessionId: randomUUID(), sessionStartedAt: '2026-12-25T00:00:00.000Z' };
export const resident = (accountId = randomUUID()): Actor => ({
  type: 'RESIDENT',
  accountId,
  emailConfirmed: true,
  ...session,
});
export const executor = (cityId = CITY_A, accountId = randomUUID()): Actor => ({
  ...{ type: 'STAFF', role: 'EXECUTOR', accountId, cityId, unitIds: [] },
  ...session,
});

/** Real time plus a shift, so that storage accepts what is signed now. */
export class TestClock {
  shiftMs = 0;
  now = () => new Date(Date.now() + this.shiftMs);
}

export interface Reply<T = Record<string, unknown>> {
  readonly status: number;
  readonly body: T;
  readonly headers: Headers;
}
interface ProblemBody {
  readonly code: string;
  readonly detail?: string;
  readonly errors?: { field: string }[];
}
export const problem = ({ body }: Reply<unknown>) => body as ProblemBody;

/** What the gateway and complaint-service can call, at any address. */
export class Client {
  constructor(
    readonly url: string,
    private readonly clock: TestClock,
  ) {}

  async call<T>(method: string, path: string, headers: Record<string, string>, body?: unknown) {
    const response = await fetch(`${this.url}${path}`, {
      method,
      headers: { ...headers, ...(body !== undefined && { 'content-type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : null) as T,
      headers: response.headers,
    };
  }

  /** As the gateway calls it for this person. */
  as<T = MediaItem>(actor: Actor, method: string, path: string, body?: unknown): Promise<Reply<T>> {
    const prefix = actor.type === 'STAFF' ? '/api/v1/staff/media' : '/api/v1/media';
    const assertion = signAssertion(actor, 'media-service', keys.privateKey, this.clock);
    const headers = { [SERVICE_TOKEN_HEADER]: TOKENS.gateway, [ASSERTION_HEADER]: assertion };
    return this.call<T>(method, `${prefix}${path}`, headers, body);
  }

  request(actor: Actor, kind: MediaKind, size: number, cityId = CITY_A) {
    const body = { kind, size, ...(actor.type === 'RESIDENT' && { cityId }) };
    return this.as<UploadTicket>(actor, 'POST', '/uploads', body);
  }
  get = (actor: Actor, id: string) => this.as(actor, 'GET', `/${id}`);
  complete = (actor: Actor, id: string) => this.as(actor, 'POST', `/${id}/complete`);
  remove = (actor: Actor, id: string) => this.as<null>(actor, 'DELETE', `/${id}`);

  async ticket(actor: Actor, kind: MediaKind, size: number, cityId = CITY_A) {
    const { status, body } = await this.request(actor, kind, size, cityId);
    if (status !== 201) throw new Error(`Upload refused: ${status} ${JSON.stringify(body)}`);
    return body;
  }

  /** Request, form and complete. Returns the ID. */
  async upload(actor: Actor, kind: MediaKind, bytes: Buffer, cityId = CITY_A): Promise<string> {
    const ticket = await this.ticket(actor, kind, bytes.length, cityId);
    const sent = await send(ticket, bytes);
    if (sent.status !== 204) throw new Error(`Storage answered ${sent.status}`);
    const { status } = await this.complete(actor, ticket.id);
    if (status !== 200) throw new Error(`Complete answered ${status}`);
    return ticket.id;
  }

  async internal<T>(path: string, body: unknown, token = TOKENS.complaint): Promise<Reply<T>> {
    const headers = { [SERVICE_TOKEN_HEADER]: token };
    const reply = await this.call<T>('POST', `/internal/media/${path}`, headers, body);
    if (reply.status === 200) {
      expectInternal(path === 'links' ? 'MediaLinksList' : 'MediaFactsList', reply.body);
    }
    return reply;
  }

  attach(actor: Actor, mediaIds: string[], complaintId: string, extra: object = {}) {
    const isStaff = actor.type === 'STAFF';
    return this.internal<{ items: MediaFacts[] }>('attachments', {
      complaintId,
      ownerType: actor.type,
      ownerId: actor.accountId,
      cityId: CITY_A,
      purpose: isStaff ? 'EVIDENCE' : 'REPORT',
      ...(isStaff && { resolutionNo: 1 }),
      mediaIds,
      ...extra,
    });
  }
  release(mediaIds: string[], complaintId: string, extra: object = {}) {
    return this.internal<null>('releases', {
      ...{ complaintId, purpose: 'REPORT', mediaIds },
      ...extra,
    });
  }
  facts = (mediaIds: string[]) => this.internal<{ items: MediaFacts[] }>('query', { mediaIds });
  links = (complaintId: string, mediaIds: string[]) =>
    this.internal<{ items: MediaLinks[] }>('links', { complaintId, mediaIds });

  /** The cleaned file and preview, through the links that complaint-service gets. */
  async result(actor: Actor, id: string): Promise<{ file: Buffer; preview: Buffer }> {
    const complaintId = randomUUID();
    const attached = await this.attach(actor, [id], complaintId);
    if (attached.status !== 200) throw new Error(`Attach answered ${attached.status}`);
    const [item] = (await this.links(complaintId, [id])).body.items;
    const [file, preview] = [item?.file?.url, item?.preview?.url];
    if (!file || !preview) throw new Error(`No links: ${item?.status}`);
    return { file: await bytesOf(file), preview: await bytesOf(preview) };
  }
}

export const bytesOf = async (url: string) => Buffer.from(await (await fetch(url)).arrayBuffer());

/** Sends the form as a browser does: the file is the last field. */
export function send(
  { upload }: UploadTicket,
  bytes: Buffer,
  changes: Record<string, string> = {},
  url = upload.url,
): Promise<Response> {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...upload.fields, ...changes })) {
    form.append(name, value);
  }
  form.append('file', new Blob([new Uint8Array(bytes)]));
  return fetch(url, { method: 'POST', body: form });
}
