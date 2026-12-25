import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Notice, ResidentContact } from '@msrp/contracts/internal';

export const TOKEN = 'integration-example-credential';
export const CITIZEN = 'http://localhost:5173';
export const PORTAL = 'http://localhost:5174';

export interface Answer<Body = object> {
  readonly status: number;
  readonly body?: Body;
}
export type Responder = () => Promise<Answer>;

/** An internal API with an answer for each path, and 404 for the others. */
export class InternalStub {
  readonly #answers = new Map<string, Responder>();
  readonly requests: string[] = [];
  readonly #server = createServer((req, res) => {
    const path = req.url ?? '';
    this.requests.push(path);
    const allowed = req.headers['x-msrp-service-token'] === this.token;
    const respond = this.#answers.get(path) ?? (() => Promise.resolve({ status: 404 }));
    const answer: Promise<Answer> = allowed ? respond() : Promise.resolve({ status: 401 });
    void answer.then(({ status, body }) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(body && JSON.stringify(body));
    });
  });

  constructor(private readonly token: string) {}

  async start(): Promise<void> {
    await new Promise<void>((resolve) => this.#server.listen(0, '127.0.0.1', resolve));
  }

  get url(): string {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  respond(path: string, answer: Answer | Responder): void {
    const responder = typeof answer === 'function' ? answer : () => Promise.resolve(answer);
    this.#answers.set(path, responder);
  }
  requestsTo = (path: string): number => this.requests.filter((it) => it === path).length;

  async stop(): Promise<void> {
    const closed = new Promise((resolve) => this.#server.close(resolve));
    this.#server.closeAllConnections();
    await closed;
  }
}

type NoticeAnswer = Answer<Notice | { readonly code: string }>;
/** The internal API of identity-service. Each reference ID has its own answer. */
export class IdentityStub extends InternalStub {
  constructor() {
    super(TOKEN);
  }
  emailRequest(id: string, answer: NoticeAnswer | Responder): void {
    this.respond(`/internal/email-requests/${id}`, answer);
  }
  decision(id: string, answer: NoticeAnswer): void {
    this.respond(`/internal/access-requests/${id}/notice`, answer);
  }
  contact(residentId: string, answer: Answer<ResidentContact> | Responder): void {
    this.respond(contactPath(residentId), answer);
  }
}
export const contactPath = (residentId: string) => `/internal/residents/${residentId}/contact`;
