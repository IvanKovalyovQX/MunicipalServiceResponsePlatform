import { BackupKey } from './crypto.ts';
import { DATABASES, type Database } from './databases.ts';
import { refuse } from './failure.ts';

export type Values = Readonly<Record<string, string | undefined>>;
export type Command = 'create' | 'check' | 'prune';

export interface Source {
  readonly databases: Readonly<Record<Database, string>>;
  readonly container: string;
  readonly storage: {
    readonly endpoint: string;
    readonly region: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
  };
  readonly buckets: { readonly media: string; readonly tiles: string };
  readonly totpKeyId: string;
}

const KEY = /^[A-Za-z0-9+/]{43}=$/;
const CONTAINER = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/**
 * Settings come from the environment, then from the env file. The two keys come from the
 * environment only: the env file lives beside the data, and the check has to prove the copy that a
 * person keeps. No message ever holds a value.
 */
export class Settings {
  constructor(
    private readonly env: Values,
    private readonly file: Values,
  ) {
    if (file.BACKUP_KEY !== undefined) {
      throw refuse('BACKUP_KEY must not be in the .env file. Remove it there and keep it apart');
    }
  }

  /** Null when nobody has chosen a folder. */
  get folder(): string | null {
    const folder = this.find('BACKUP_DIR');
    if (folder === undefined) return null;
    if (!folder.startsWith('/')) throw refuse('BACKUP_DIR must be an absolute path');
    return folder;
  }

  get backupKey(): BackupKey {
    const value = this.fromPerson('BACKUP_KEY');
    if (!KEY.test(value)) {
      throw refuse('BACKUP_KEY must be 32 random bytes in base64. See docs/app-core/BACKUP.md');
    }
    return new BackupKey(Buffer.from(value, 'base64'));
  }

  get totpKey(): string {
    const value = this.fromPerson('TOTP_ENCRYPTION_KEY');
    if (Buffer.from(value, 'base64url').length !== 32) {
      throw refuse('TOTP_ENCRYPTION_KEY must hold 32 bytes');
    }
    return value;
  }

  get totpKeyId(): string {
    return this.require('TOTP_KEY_ID');
  }

  get retentionDays(): number {
    return this.wholeNumber('BACKUP_RETENTION_DAYS', 30, 1, 3650);
  }

  get checkMemoryMb(): number {
    return this.wholeNumber('BACKUP_CHECK_MEMORY_MB', 4096, 512, 1024 * 1024);
  }

  get source(): Source {
    const container = this.find('BACKUP_POSTGRES_CONTAINER') ?? 'msrp-postgres-1';
    if (!CONTAINER.test(container)) {
      throw refuse('BACKUP_POSTGRES_CONTAINER is not a name of a container');
    }
    const url = (name: string, protocols: readonly string[]) => {
      const value = this.require(name);
      if (!URL.canParse(value) || !protocols.includes(new URL(value).protocol)) {
        throw refuse(`${name} is not an address of the expected kind`);
      }
      return value;
    };
    const databases = Object.fromEntries(
      DATABASES.map((name) => [
        name,
        url(`${name.toUpperCase()}_DATABASE_URL`, ['postgres:', 'postgresql:']),
      ]),
    ) as Record<Database, string>;
    return {
      databases,
      container,
      storage: {
        endpoint: url('S3_ENDPOINT', ['http:', 'https:']),
        region: this.require('S3_REGION'),
        accessKeyId: this.require('S3_ACCESS_KEY'),
        secretAccessKey: this.require('S3_SECRET_KEY'),
      },
      buckets: { media: this.require('MEDIA_BUCKET'), tiles: this.require('TILES_BUCKET') },
      totpKeyId: this.totpKeyId,
    };
  }

  private find(name: string): string | undefined {
    return this.env[name] || this.file[name] || undefined;
  }

  private require(name: string): string {
    const value = this.find(name);
    if (value === undefined) throw refuse(`${name} is not set`);
    return value;
  }

  private fromPerson(name: string): string {
    const value = this.env[name];
    if (!value) throw refuse(`${name} is not set in the environment of this command`);
    return value;
  }

  private wholeNumber(name: string, byDefault: number, min: number, max: number): number {
    // An empty value is not the default: somebody may have meant 0.
    const value = this.env[name] ?? this.file[name];
    if (value === undefined) return byDefault;
    const number = /^\d{1,7}$/.test(value) ? Number(value) : NaN;
    if (!(number >= min && number <= max)) {
      throw refuse(`${name} must be a whole number from ${min} to ${max}`);
    }
    return number;
  }
}
