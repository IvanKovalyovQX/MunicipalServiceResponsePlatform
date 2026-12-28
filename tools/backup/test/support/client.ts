import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { until } from './containers.ts';
import type { Env } from './targets.ts';

export const PASSWORD = 'Sunny-Harbor-2026';
export const newAddress = (label: string) =>
  `${label}-${randomBytes(6).toString('hex')}@example.test`;

/** The code that an authenticator app shows (RFC 6238). */
export function codeFor(secret: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.replace(/=+$/, '')]
    .map((it) => alphabet.indexOf(it).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = (hash.at(-1) ?? 0) & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export interface Answer<T> {
  readonly status: number;
  readonly body: T;
}

/** One browser of one person: its own cookies and its own network address. */
export class Visitor {
  readonly cookies = new Map<string, string>();
  private readonly address = [10, ...randomBytes(3)].join('.');

  constructor(private readonly env: Env) {}

  /** The same cookies at another system, as a browser would send them after a restore. */
  at(env: Env): Visitor {
    const moved = new Visitor(env);
    for (const [name, value] of this.cookies) moved.cookies.set(name, value);
    return moved;
  }

  async ask<T = unknown>(
    method: Method,
    path: string,
    data?: object,
    headers: Record<string, string> = {},
  ): Promise<Answer<T>> {
    const response = await fetch(`http://127.0.0.1:${this.env.API_GATEWAY_PORT}/api/v1${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...{ origin: this.env.CITIZEN_WEB_URL ?? '', 'x-msrp-csrf': '1' },
        'x-forwarded-for': this.address,
        cookie: [...this.cookies].map((pair) => pair.join('=')).join('; '),
        ...(data && { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(data && { body: JSON.stringify(data) }),
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (value === '' || /max-age=0/i.test(line)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
  }

  /** Fails when the answer has another status. */
  async do<T = unknown>(
    status: number,
    method: Method,
    path: string,
    data?: object,
    headers?: Record<string, string>,
  ): Promise<T> {
    const answer = await this.ask<T>(method, path, data, headers);
    if (answer.status !== status) {
      throw new Error(`${method} ${path}: ${answer.status} ${JSON.stringify(answer.body)}`);
    }
    return answer.body;
  }
}

/** The mail stub: what has arrived, newest first. */
export class Mailbox {
  constructor(private readonly port: number) {}

  private api = async <T>(path: string) =>
    (await (await fetch(`http://127.0.0.1:${this.port}/api/v1/${path}`)).json()) as T;

  async to(address: string): Promise<{ id: string; subject: string }[]> {
    const query = encodeURIComponent(`to:"${address}"`);
    const { messages } = await this.api<{ messages: { ID: string; Subject: string }[] }>(
      `search?query=${query}&limit=500`,
    );
    return messages.map(({ ID, Subject }) => ({ id: ID, subject: Subject }));
  }

  count = async () =>
    (await this.api<{ messages_count: number }>('messages?limit=1')).messages_count;

  /** Waits for that many emails and returns the one-time token in the newest. */
  async token(address: string, count = 1): Promise<string> {
    const found = await until(
      `email ${count} to ${address}`,
      async () => {
        const all = await this.to(address);
        return all.length >= count && all;
      },
      60_000,
    );
    const { Text } = await this.api<{ Text: string }>(`message/${found[0]?.id}`);
    const token = /#t=([^\s<>")]+)/.exec(Text)?.[1];
    if (!token) throw new Error('The email has no one-time link');
    return token;
  }
}

export interface Person {
  readonly email: string;
  readonly id: string;
  readonly visitor: Visitor;
}
export interface StaffPerson extends Person {
  readonly secret: string;
  readonly codes: string[];
}
interface Ticket {
  readonly id: string;
  readonly upload: { readonly url: string; readonly fields: Record<string, string> };
}
type Kind = 'PHOTO' | 'VIDEO';
type Listed<T> = { readonly items: T[]; readonly nextCursor: string | null };

type Invitation = [
  root: Person,
  role: 'EXECUTOR' | 'CONTROLLER' | 'PORTAL_ADMIN',
  place: { cityId: string; unitIds?: readonly string[]; email?: string; name?: string },
];

/** What people do in one running system. */
export class People {
  constructor(
    readonly env: Env,
    readonly mail: Mailbox,
    /** Of everybody. */
    private readonly password = PASSWORD,
  ) {}

  visitor = () => new Visitor(this.env);

  async resident(label = 'resident', email = newAddress(label)): Promise<Person> {
    const visitor = this.visitor();
    const credentials = { email, password: this.password };
    await visitor.do(202, 'POST', '/auth/register', { ...credentials, locale: 'uk' });
    const token = await this.mail.token(email);
    await visitor.do(200, 'POST', '/auth/email/confirm', { token, password: this.password });
    await visitor.do(200, 'POST', '/auth/login', credentials);
    const { id } = await visitor.do<{ id: string }>(200, 'GET', '/me');
    return { email, id, visitor };
  }

  /** The first sign-in with the setup of the second step. */
  async enrol(email: string): Promise<StaffPerson> {
    const visitor = this.visitor();
    await visitor.do(200, 'POST', '/staff/auth/login', { email, password: this.password });
    const { secret } = await visitor.do<{ secret: string }>(
      ...([200, 'POST', '/staff/auth/2fa/setup', {}] as const),
    );
    const { codes } = await visitor.do<{ codes: string[] }>(
      ...([200, 'POST', '/staff/auth/2fa/confirm', { code: codeFor(secret) }] as const),
    );
    await visitor.do(200, 'POST', '/staff/auth/2fa/recovery-codes/acknowledge', {});
    const { id } = await visitor.do<{ id: string }>(200, 'GET', '/staff/me');
    return { email, id, visitor, secret, codes };
  }

  /** The password is right, and the second step is still open. */
  async halfSignedIn(email: string): Promise<Visitor> {
    const visitor = this.visitor();
    await visitor.do(200, 'POST', '/staff/auth/login', { email, password: this.password });
    return visitor;
  }

  staff = async (...invitation: Invitation): Promise<StaffPerson> =>
    this.enrol(await this.invite(...invitation));

  /** With a password, and without the second step. Returns the address. */
  async invite(
    ...[
      root,
      role,
      { cityId, unitIds, email = newAddress('staff'), name = 'Petro Koval' },
    ]: Invitation
  ): Promise<string> {
    const request = { name, email, cityId, role, unitIds, locale: 'uk' };
    await this.visitor().do(202, 'POST', '/staff/access-requests', request);
    const pending = await this.all<{ id: string; email: string }>(
      root.visitor,
      '/staff/access-requests',
    );
    const id = pending.find((it) => it.email === email)?.id;
    await root.visitor.do(200, 'POST', `/staff/access-requests/${id}/decision`, {
      decision: 'APPROVE',
    });
    const token = await this.mail.token(email);
    const reset = { token, password: this.password };
    await this.visitor().do(204, 'POST', '/staff/auth/password/reset', reset);
    return email;
  }

  async all<T>(visitor: Visitor, path: string): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | null = null;
    do {
      const query: string = `limit=100${cursor ? `&cursor=${cursor}` : ''}`;
      const page: Listed<T> = await visitor.do(
        ...([200, 'GET', `${path}${path.includes('?') ? '&' : '?'}${query}`] as const),
      );
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  }

  /** Sent and completed. Its processing may still go on. */
  async upload(
    { visitor }: Person,
    bytes: Buffer,
    { kind = 'PHOTO', cityId }: { kind?: Kind; cityId?: string },
  ): Promise<string> {
    const base = cityId === undefined ? '/staff/media' : '/media';
    const ticket = await visitor.do<Ticket>(201, 'POST', `${base}/uploads`, {
      ...{ kind, size: bytes.length },
      ...(cityId !== undefined && { cityId }),
    });
    const form = new FormData();
    for (const [name, value] of Object.entries(ticket.upload.fields)) form.append(name, value);
    form.append('file', new Blob([new Uint8Array(bytes)]), 'file');
    const sent = await fetch(ticket.upload.url, { method: 'POST', body: form });
    if (sent.status !== 204) throw new Error(`The upload answered ${sent.status}`);
    await visitor.do(200, 'POST', `${base}/${ticket.id}/complete`, {});
    return ticket.id;
  }

  /** Uploaded and processed. */
  async file(person: Person, bytes: Buffer, wish: { kind?: Kind; cityId?: string }) {
    const id = await this.upload(person, bytes, wish);
    const base = wish.cityId === undefined ? '/staff/media' : '/media';
    await until(
      `file ${id}`,
      async () => {
        const { status } = await person.visitor.do<{ status: string }>(200, 'GET', `${base}/${id}`);
        if (status === 'FAILED') throw new Error(`The file ${id} was refused`);
        return status === 'READY';
      },
      120_000,
    );
    return id;
  }

  submit = ({ visitor }: Person, body: object) =>
    visitor.do<{ id: string; number: number }>(201, 'POST', '/complaints', body, {
      'idempotency-key': randomUUID(),
    });

  /** An action of staff with the version of now. */
  async act({ visitor }: Person, id: string, action: string, body: object = {}): Promise<void> {
    const { version } = await visitor.do<{ version: number }>(
      ...([200, 'GET', `/staff/complaints/${id}`] as const),
    );
    await visitor.do(200, 'POST', `/staff/complaints/${id}/${action}`, { version, ...body });
  }
}
