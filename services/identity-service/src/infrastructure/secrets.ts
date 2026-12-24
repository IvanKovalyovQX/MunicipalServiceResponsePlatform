import {
  argon2,
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const argon2Async = promisify(argon2);

export const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');
/** 256 random bits for session and challenge cookies. Only the hash is stored. */
export const newToken = () => randomBytes(32).toString('base64url');

const PASSWORD = { memory: 19 * 1024, passes: 2, parallelism: 1, tagLength: 32 };
const PREFIX = `$argon2id$v=19$m=${PASSWORD.memory},t=${PASSWORD.passes},p=${PASSWORD.parallelism}$`;

const derive = (password: string, nonce: Buffer) =>
  argon2Async('argon2id', { message: password.normalize('NFC'), nonce, ...PASSWORD });

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const tag = await derive(password, nonce);
  return `${PREFIX}${nonce.toString('base64url')}$${tag.toString('base64url')}`;
}

const DUMMY_HASH = `${PREFIX}${randomBytes(16).toString('base64url')}$${randomBytes(32).toString('base64url')}`;

/** Does the same work without a stored hash, so that response times do not reveal accounts. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const hash = stored ?? DUMMY_HASH;
  if (!hash.startsWith(PREFIX)) throw new Error('Unknown password hash format');
  const [nonce = '', tag = ''] = hash.slice(PREFIX.length).split('$');
  const actual = await derive(password, Buffer.from(nonce, 'base64url'));
  return timingSafeEqual(actual, Buffer.from(tag, 'base64url')) && stored !== null;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Link tokens can be rebuilt from the request ID, so a retried email has the same link (5.7). */
export class LinkTokens {
  constructor(private readonly key: string) {}

  create(id: string, kind: string): string {
    return `${id}.${this.signature(id, kind).toString('base64url')}`;
  }

  /** The request ID the token claims. `matches` must confirm it for the stored kind. */
  readId(token: string): string | null {
    const id = token.split('.')[0] ?? '';
    return UUID.test(id) ? id : null;
  }

  matches(token: string, id: string, kind: string): boolean {
    const expected = Buffer.from(this.create(id, kind));
    const received = Buffer.from(token);
    return expected.length === received.length && timingSafeEqual(expected, received);
  }

  private signature(id: string, kind: string): Buffer {
    return createHmac('sha256', this.key).update(`${kind}:${id}`).digest();
  }
}

/** AES-256-GCM for authenticator keys. The staff ID is bound in, so rows cannot be swapped. */
export class TotpCipher {
  private readonly key: Buffer;

  constructor(
    key: string,
    readonly keyId: string,
  ) {
    this.key = Buffer.from(key, 'base64url');
    if (this.key.length !== 32) throw new Error('TOTP_ENCRYPTION_KEY must hold 32 bytes');
  }

  encrypt(secret: string, staffId: string): string {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce).setAAD(Buffer.from(staffId));
    const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64url');
  }

  decrypt(stored: string, keyId: string, staffId: string): string {
    if (keyId !== this.keyId) throw new Error('Unknown TOTP key ID');
    const bytes = Buffer.from(stored, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', this.key, bytes.subarray(0, 12))
      .setAAD(Buffer.from(staffId))
      .setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
  }
}
