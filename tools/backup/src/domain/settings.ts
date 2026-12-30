import { BackupKey } from './crypto.ts';
import { DATABASES, type Database } from './databases.ts';
import { refuse } from './failure.ts';
import type { TotpSettings } from './restore-keys.ts';

export type Values = Readonly<Record<string, string | undefined>>;
export type Command = 'create' | 'check' | 'prune' | 'restore' | 'verify';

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

/** Where a restore writes. */
export interface Target extends Source {
  readonly uploads: string;
  readonly broker: string;
  readonly ports: readonly number[];
}

const PORTS = [
  ...['API_GATEWAY_PORT', 'GEO_SERVICE_PORT', 'IDENTITY_SERVICE_PORT', 'NOTIFICATION_SERVICE_PORT'],
  ...['CATALOG_SERVICE_PORT', 'MEDIA_SERVICE_PORT', 'COMPLAINT_SERVICE_PORT'],
  'ANALYTICS_SERVICE_PORT',
];

/**
 * A character that is not encoded in a password moves a part of it to another place of the
 * address, and that place may be printed. So every part must look like what it should be.
 */
function isPlainAddress(value: string, needsDatabase: boolean): boolean {
  if (!URL.canParse(value)) return false;
  const { hostname, username, pathname, hash } = new URL(value);
  const isDatabase = /^\/[A-Za-z0-9_$.-]{1,63}$/.test(pathname);
  try {
    decodeURIComponent(username);
    return (
      hostname !== '' && hash === '' && !pathname.includes('@') && (!needsDatabase || isDatabase)
    );
  } catch {
    return false;
  }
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

  /**
   * For a restore: the services take these two from the env file, so nothing else counts. A
   * service that is started from this terminal would take an exported value instead.
   */
  get servicesTotp(): TotpSettings {
    const read = (name: string) => {
      const value = this.file[name];
      if (!value) throw refuse(`${name} is not set in the .env file`);
      return value;
    };
    const key = read('TOTP_ENCRYPTION_KEY');
    if (Buffer.from(key, 'base64url').length !== 32) {
      throw refuse('TOTP_ENCRYPTION_KEY must hold 32 bytes');
    }
    return { key, id: read('TOTP_KEY_ID') };
  }

  requireNoOtherTotp(): void {
    for (const name of ['TOTP_ENCRYPTION_KEY', 'TOTP_KEY_ID']) {
      const exported = this.env[name];
      if (exported !== undefined && exported !== this.file[name]) {
        throw refuse(`Refused: ${name} in this terminal differs from .env. Run: unset ${name}`);
      }
    }
  }

  get target(): Target {
    const { media, tiles } = this.source.buckets;
    const uploads = this.require('MEDIA_UPLOAD_BUCKET');
    if (new Set([media, tiles, uploads]).size < 3) {
      throw refuse('MEDIA_UPLOAD_BUCKET, MEDIA_BUCKET and TILES_BUCKET must differ');
    }
    const ports = PORTS.map((name) => {
      const port = Number(this.require(name));
      if (!Number.isInteger(port) || port < 1 || port > 65_535)
        throw refuse(`${name} is not a port`);
      return port;
    });
    return {
      ...this.source,
      uploads,
      broker: this.address('RABBITMQ_URL', ['amqp:', 'amqps:']),
      ports,
    };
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
    const databases = Object.fromEntries(
      DATABASES.map((name) => [
        name,
        this.address(`${name.toUpperCase()}_DATABASE_URL`, ['postgres:', 'postgresql:'], true),
      ]),
    ) as Record<Database, string>;
    // Each is told what to do with its database by name, up to removing the one of the statistics.
    const names = Object.values(databases).map((it) => new URL(it).pathname);
    if (new Set(names).size < DATABASES.length) {
      throw refuse('Two of the seven databases have the same name');
    }
    return {
      databases,
      container,
      storage: {
        endpoint: this.address('S3_ENDPOINT', ['http:', 'https:']),
        region: this.require('S3_REGION'),
        accessKeyId: this.require('S3_ACCESS_KEY'),
        secretAccessKey: this.require('S3_SECRET_KEY'),
      },
      buckets: { media: this.require('MEDIA_BUCKET'), tiles: this.require('TILES_BUCKET') },
      totpKeyId: this.totpKeyId,
    };
  }

  private address(name: string, protocols: readonly string[], needsDatabase = false): string {
    const value = this.require(name);
    if (!isPlainAddress(value, needsDatabase) || !protocols.includes(new URL(value).protocol)) {
      throw refuse(
        `${name} is not an address of the expected kind. Is a special character of the password not encoded?`,
      );
    }
    return value;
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
