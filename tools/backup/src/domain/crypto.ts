import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  type DecipherGCM,
} from 'node:crypto';

/*
 * An encrypted file: magic, format version, key ID, salt, nonce | ciphertext | tag.
 * Each file has a key of its own, derived from the backup key and the salt. The header and the role
 * of the file are authenticated, so files cannot be changed, cut or swapped.
 */
const MAGIC = Buffer.from('MSRPBAK');
const VERSION = 1;
const [KEY_ID_BYTES, SALT_BYTES, NONCE_BYTES, TAG_BYTES] = [8, 16, 12, 16];
const FIXED = MAGIC.length + 1;
export const HEADER_BYTES = FIXED + KEY_ID_BYTES + SALT_BYTES + NONCE_BYTES;
/** One nonce of AES-GCM covers at most 2^36 - 32 bytes. */
export const MAX_PLAIN_BYTES = 2 ** 36 - 32;

export type CryptoProblem = 'FORMAT' | 'KEY' | 'DAMAGED' | 'TOO_LARGE';
export class CryptoError extends Error {
  constructor(
    readonly problem: CryptoProblem,
    readonly neededKeyId?: string,
  ) {
    super(problem);
  }
}

/** What a file is for. A file does not open in another place. */
export const ROLES = {
  manifest: (set: string) => `manifest:${set}`,
  checked: (set: string) => `checked:${set}`,
  dump: (set: string, database: string) => `dump:${set}:${database}`,
  file: (storedName: string) => `file:${storedName}`,
};

const mac = (key: Buffer, label: string) => createHmac('sha256', key).update(label).digest();

export class BackupKey {
  /** Says which key a backup needs, and nothing about the key itself. */
  readonly id: string;

  constructor(private readonly bytes: Buffer) {
    if (bytes.length !== 32) throw new Error('A backup key has 32 bytes');
    this.id = mac(bytes, 'msrp-backup key id').subarray(0, KEY_ID_BYTES).toString('hex');
  }

  fileKey(salt: Buffer): Buffer {
    return Buffer.from(hkdfSync('sha256', this.bytes, salt, 'msrp-backup file', 32));
  }

  /** Recognises another secret later without storing it. */
  fingerprint(secret: string): string {
    return mac(this.bytes, `msrp-backup fingerprint:${secret}`).toString('hex').slice(0, 32);
  }
}

const aad = (header: Buffer, role: string) => Buffer.concat([header, Buffer.from(role)]);

export async function* encrypt(
  source: AsyncIterable<Buffer>,
  key: BackupKey,
  role: string,
  limit = MAX_PLAIN_BYTES,
): AsyncGenerator<Buffer> {
  const [salt, nonce] = [randomBytes(SALT_BYTES), randomBytes(NONCE_BYTES)];
  const keyId = Buffer.from(key.id, 'hex');
  const header = Buffer.concat([MAGIC, Buffer.from([VERSION]), keyId, salt, nonce]);
  const cipher = createCipheriv('aes-256-gcm', key.fileKey(salt), nonce).setAAD(aad(header, role));
  yield header;
  let length = 0;
  for await (const chunk of source) {
    length += chunk.length;
    if (length > limit) throw new CryptoError('TOO_LARGE');
    yield cipher.update(chunk);
  }
  cipher.final();
  yield cipher.getAuthTag();
}

/** The key that a file needs. Throws when the file is not ours or of a newer version. */
export function readHeader(header: Buffer): { keyId: string; salt: Buffer; nonce: Buffer } {
  if (header.length < HEADER_BYTES || !header.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new CryptoError('FORMAT');
  }
  if (header[MAGIC.length] !== VERSION) throw new CryptoError('FORMAT');
  const salt = FIXED + KEY_ID_BYTES;
  return {
    keyId: header.subarray(FIXED, salt).toString('hex'),
    salt: header.subarray(salt, salt + SALT_BYTES),
    nonce: header.subarray(salt + SALT_BYTES, HEADER_BYTES),
  };
}

/** The last bytes are the tag, so they are held back. Trust the output only after the end. */
export async function* decrypt(
  source: AsyncIterable<Buffer>,
  key: BackupKey,
  role: string,
): AsyncGenerator<Buffer> {
  let held = Buffer.alloc(0);
  let decipher: DecipherGCM | undefined;
  const start = (header: Buffer) => {
    const { keyId, salt, nonce } = readHeader(header);
    if (keyId !== key.id) throw new CryptoError('KEY', keyId);
    const options = { authTagLength: TAG_BYTES };
    return createDecipheriv('aes-256-gcm', key.fileKey(salt), nonce, options).setAAD(
      aad(header, role),
    );
  };
  for await (const chunk of source) {
    held = Buffer.concat([held, chunk]);
    if (!decipher) {
      if (held.length < HEADER_BYTES) continue;
      decipher = start(held.subarray(0, HEADER_BYTES));
      held = held.subarray(HEADER_BYTES);
    }
    if (held.length <= TAG_BYTES) continue;
    const ready = held.subarray(0, held.length - TAG_BYTES);
    held = held.subarray(held.length - TAG_BYTES);
    yield decipher.update(ready);
  }
  if (!decipher) throw new CryptoError('FORMAT');
  if (held.length !== TAG_BYTES) throw new CryptoError('DAMAGED');
  try {
    decipher.setAuthTag(held);
    decipher.final();
  } catch {
    throw new CryptoError('DAMAGED');
  }
}
