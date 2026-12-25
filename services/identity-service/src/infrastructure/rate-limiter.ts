import { createHmac } from 'node:crypto';
import type { AccountType } from '@msrp/contracts/internal';
import { ProblemError } from '@msrp/service-kit';
import { createClient } from 'redis';

export interface RateLimits {
  readonly loginAccountMax: number;
  readonly loginIpMax: number;
  readonly loginWindowSeconds: number;
  readonly registerMax: number;
  readonly recoveryMax: number;
  readonly staffRecoveryMax: number;
  readonly accessRequestMax: number;
  readonly emailWindowSeconds: number;
  readonly publicIpMax: number;
  readonly publicIpWindowSeconds: number;
}

export type EmailCounter = 'register' | 'recovery' | 'staff-recovery' | 'access-request';

const TIMEOUT_MS = 1_000;

/** Counts and starts the window with the first hit. Later hits do not extend it. */
const HIT = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
  return { count, redis.call('PTTL', KEYS[1]) }`;
/** Takes back one hit, unless the window ended meanwhile. */
const RELEASE = `
  if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then redis.call('DECR', KEYS[1]) end
  return 0`;

const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Sign-in is temporarily unavailable');

export function openRedis(url: string) {
  const client = createClient({
    url,
    disableOfflineQueue: true,
    socket: { connectTimeout: 2_000, reconnectStrategy: (n) => Math.min(100 * 2 ** n, 2_000) },
  });
  // Errors repeat on every reconnect attempt; each request reports its own failure.
  client.on('error', () => undefined);
  // Not awaited: sessions and other routes work without Redis.
  client.connect().catch(() => undefined);
  return client;
}
export type Redis = ReturnType<typeof openRedis>;

/**
 * Attempt limits (5.9). A sign-in attempt is counted before the password is checked and taken
 * back on success, so parallel guesses cannot pass the limit together.
 */
export class RateLimiter {
  constructor(
    private readonly redis: Redis,
    private readonly limits: RateLimits,
    private readonly hmacKey: string,
    private readonly prefix = 'rate',
  ) {}

  async startSignIn(type: AccountType, email: string, ip: string): Promise<void> {
    const { loginAccountMax, loginIpMax, loginWindowSeconds } = this.limits;
    await this.hit(this.pairKey(type, email, ip), loginAccountMax, loginWindowSeconds);
    await this.hit(this.ipKey(type, ip), loginIpMax, loginWindowSeconds);
  }

  /** The password was right, but the sign-in is not finished. */
  async releaseSignIn(type: AccountType, email: string, ip: string): Promise<void> {
    await this.run(() =>
      Promise.all(
        [this.pairKey(type, email, ip), this.ipKey(type, ip)].map((key) =>
          this.redis.eval(RELEASE, { keys: [key] }),
        ),
      ),
    );
  }

  /** The sign-in succeeded: its earlier failures no longer count for this account. */
  async finishSignIn(type: AccountType, email: string, ip: string): Promise<void> {
    await this.releaseSignIn(type, email, ip);
    await this.run(() => this.redis.del(this.pairKey(type, email, ip)));
  }

  /** Every request counts, for known and unknown addresses alike (DF-24). */
  async countEmailRequest(counter: EmailCounter, email: string, ip: string): Promise<void> {
    const { limits } = this;
    const max = {
      register: limits.registerMax,
      recovery: limits.recoveryMax,
      'staff-recovery': limits.staffRecoveryMax,
      'access-request': limits.accessRequestMax,
    }[counter];
    await this.hit(`public-ip:${this.hash(ip)}`, limits.publicIpMax, limits.publicIpWindowSeconds);
    await this.hit(`${counter}:${this.hash(email)}`, max, limits.emailWindowSeconds);
  }

  /** Removes the counters of a resident who deletes the account (PRV-07). */
  async forgetResident(email: string): Promise<void> {
    const hash = this.hash(email);
    await this.run(async () => {
      const keys = [`register:${hash}`, `recovery:${hash}`].map((key) => `${this.prefix}:${key}`);
      const MATCH = `${this.prefix}:login:RESIDENT:${hash}:*`;
      for await (const found of this.redis.scanIterator({ MATCH, COUNT: 1_000 })) {
        keys.push(...found);
      }
      await this.redis.del(keys);
    });
  }

  private async hit(name: string, max: number, windowSeconds: number): Promise<void> {
    const key = name.startsWith(`${this.prefix}:`) ? name : `${this.prefix}:${name}`;
    const reply = await this.run(() =>
      this.redis.eval(HIT, { keys: [key], arguments: [String(windowSeconds)] }),
    );
    const [count, ttlMs] = reply as [number, number];
    if (count > max) {
      const retryAfter = Math.max(1, Math.ceil(ttlMs / 1000));
      throw new ProblemError(429, 'RATE_LIMITED', 'Too many attempts', undefined, retryAfter);
    }
  }

  private pairKey = (type: AccountType, email: string, ip: string) =>
    `${this.prefix}:login:${type}:${this.hash(email)}:${this.hash(ip)}`;
  private ipKey = (type: AccountType, ip: string) =>
    `${this.prefix}:login-ip:${type}:${this.hash(ip)}`;
  /** Keys never hold an address (AC-NFR-13). */
  private hash = (value: string) =>
    createHmac('sha256', this.hmacKey).update(value).digest('base64url');

  private async run<T>(command: () => Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Redis timeout')), TIMEOUT_MS);
    });
    try {
      return await Promise.race([command(), timeout]);
    } catch {
      throw unavailable();
    } finally {
      clearTimeout(timer);
    }
  }
}
