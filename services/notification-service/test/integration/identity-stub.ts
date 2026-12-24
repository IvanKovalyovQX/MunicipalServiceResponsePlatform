import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Notice } from '@msrp/contracts/internal';

export const TOKEN = 'integration-example-credential';
export const CITIZEN = 'http://localhost:5173';
export const PORTAL = 'http://localhost:5174';

interface Answer {
  readonly status: number;
  readonly body?: Notice | { readonly code: string };
}
type Responder = () => Promise<Answer>;

/** The internal API of identity-service. Each reference ID has its own answer. */
export class IdentityStub {
  readonly #answers = new Map<string, Responder>();
  readonly requests: string[] = [];
  readonly #server = createServer((req, res) => {
    const path = req.url ?? '';
    this.requests.push(path);
    const allowed = req.headers['x-msrp-service-token'] === TOKEN;
    const respond = this.#answers.get(path) ?? (() => Promise.resolve({ status: 404 }));
    const answer: Promise<Answer> = allowed ? respond() : Promise.resolve({ status: 401 });
    void answer.then(({ status, body }) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(body && JSON.stringify(body));
    });
  });

  async start(): Promise<void> {
    await new Promise<void>((resolve) => this.#server.listen(0, '127.0.0.1', resolve));
  }

  get url(): string {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  emailRequest(id: string, answer: Answer | Responder): void {
    const responder = typeof answer === 'function' ? answer : () => Promise.resolve(answer);
    this.#answers.set(`/internal/email-requests/${id}`, responder);
  }

  decision(id: string, answer: Answer): void {
    this.#answers.set(`/internal/access-requests/${id}/notice`, () => Promise.resolve(answer));
  }

  async stop(): Promise<void> {
    const closed = new Promise((resolve) => this.#server.close(resolve));
    this.#server.closeAllConnections();
    await closed;
  }
}
