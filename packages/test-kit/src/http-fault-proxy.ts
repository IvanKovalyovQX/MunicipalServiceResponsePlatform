import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';

/** A request that reached the proxy. `status` is set once the target has answered it. */
export interface ProxiedCall {
  readonly method: string;
  readonly path: string;
  readonly body: string;
  status?: number;
}

/** Holds requests or answers until the test decides what happens to them. */
export class Gate {
  #count = 0;
  #decision?: 'release' | 'discard';
  readonly #waiting = new Set<() => void>();

  constructor(private readonly name: string) {}

  /** Resolves when `count` calls are held or have passed. A gate never reached fails the test. */
  async arrived(count = 1, timeoutMs = 10_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (this.#count < count) {
      if (Date.now() > deadline) {
        throw new Error(`${this.name}: ${this.#count} of ${count} calls arrived`);
      }
      await pause(5);
    }
  }

  /** Lets everything go on, also what arrives later. */
  release(): void {
    this.#decide('release');
  }

  /** Ends the connections: a held request never reaches the target, a held answer is lost. */
  discard(): void {
    this.#decide('discard');
  }

  /** For the proxy: true when the call goes on. */
  async pass(): Promise<boolean> {
    this.#count += 1;
    if (!this.#decision) await new Promise<void>((resolve) => this.#waiting.add(resolve));
    return this.#decision === 'release';
  }

  #decide(decision: 'release' | 'discard'): void {
    this.#decision ??= decision;
    for (const resolve of this.#waiting) resolve();
    this.#waiting.clear();
  }
}

interface Fault {
  readonly stage: 'request' | 'answer';
  readonly path: string;
  /** How many more calls it applies to. */
  left: number;
  readonly act: () => Promise<boolean>;
}

/**
 * An HTTP forwarder between a service and its dependency. It reads a request completely before it
 * acts, so it can still forward one whose caller has given up, as a slow network would.
 */
export class HttpFaultProxy {
  readonly calls: ProxiedCall[] = [];
  #server?: Server;
  #port = 0;
  #faults: Fault[] = [];
  /** Statuses that the proxy answers itself, by path. */
  readonly #answers = new Map<string, number>();
  readonly #gates = new Set<Gate>();

  constructor(private readonly target: string) {}

  get url(): string {
    return `http://127.0.0.1:${this.#port}`;
  }

  get port(): number {
    return this.#port;
  }

  async up(): Promise<this> {
    const server = createServer((req, res) => {
      this.#forward(req, res).catch(() => res.destroy());
    });
    await new Promise<void>((resolve) => server.listen(this.#port, '127.0.0.1', resolve));
    this.#port = (server.address() as AddressInfo).port;
    this.#server = server;
    return this;
  }

  /** Refuses connections, as a stopped dependency does. `up()` opens the same port again. */
  async down(): Promise<void> {
    const server = this.#server;
    if (!server) return;
    this.#server = undefined;
    for (const gate of this.#gates) gate.discard();
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await closed;
  }

  /** Requests to this path wait before they are forwarded. */
  holdRequest(path: string, times = 1): Gate {
    return this.#hold('request', path, times);
  }

  /** The target handles the request, but its answer waits. */
  holdAnswer(path: string, times = 1): Gate {
    return this.#hold('answer', path, times);
  }

  /** The target handles the request and the caller loses the connection. */
  dropAnswer(path: string, times = 1): void {
    this.#faults.push({ stage: 'answer', path, left: times, act: () => Promise.resolve(false) });
  }

  delayRequest(path: string, ms: number, times = Infinity): void {
    this.#faults.push({
      stage: 'request',
      path,
      left: times,
      act: () => pause(ms).then(() => true),
    });
  }

  /** Answers every call to this path with a status and no body. The target never sees them. */
  answer(path: string, status: number): void {
    this.#answers.set(path, status);
  }

  /** Later calls pass untouched. Calls that are held already keep waiting for their gate. */
  clear(): void {
    this.#faults = [];
    this.#answers.clear();
  }

  callsTo(path: string): ProxiedCall[] {
    return this.calls.filter((call) => call.path === path);
  }

  #hold(stage: Fault['stage'], path: string, times: number): Gate {
    const gate = new Gate(`${stage} ${path}`);
    this.#gates.add(gate);
    this.#faults.push({ stage, path, left: times, act: () => gate.pass() });
    return gate;
  }

  /** Applies the first fault of this stage and path. An empty path matches every call. */
  async #goesOn(stage: Fault['stage'], path: string): Promise<boolean> {
    const fault = this.#faults.find(
      (it) => it.stage === stage && it.left > 0 && (it.path === '' || it.path === path),
    );
    if (!fault) return true;
    fault.left -= 1;
    return fault.act();
  }

  async #forward(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const url = req.url ?? '/';
    const path = url.split('?')[0] ?? '/';
    const method = req.method ?? 'GET';
    const call: ProxiedCall = { method, path, body: body.toString() };
    this.calls.push(call);

    const own = this.#answers.get(path);
    if (own !== undefined) {
      call.status = own;
      return void res.writeHead(own).end();
    }

    if (!(await this.#goesOn('request', path))) return void res.destroy();
    const answer = await fetch(`${this.target}${url}`, {
      method,
      headers: passedHeaders(req),
      redirect: 'manual',
      ...(body.length > 0 && { body }),
    });
    const content = Buffer.from(await answer.arrayBuffer());
    call.status = answer.status;
    if (!(await this.#goesOn('answer', path))) return void res.destroy();

    res.statusCode = answer.status;
    for (const [name, value] of answer.headers) {
      if (!CONNECTION_HEADERS.has(name)) res.setHeader(name, value);
    }
    res.end(content);
  }
}

/** These describe one connection or the encoding of the body, which `fetch` has undone. */
const CONNECTION_HEADERS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'expect',
  'host',
  'keep-alive',
  'transfer-encoding',
]);

function passedHeaders(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || CONNECTION_HEADERS.has(name)) continue;
    headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  return headers;
}
