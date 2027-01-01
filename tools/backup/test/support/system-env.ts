import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { DATABASES } from '../../src/domain/databases.ts';
import { portSetting, SERVICES } from './services.ts';
import type { Env } from './targets.ts';

/** Settings of `.env.example` that no process of these tests gets, and why. */
export const NOT_USED: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    [
      'POSTGRES_USER',
      'POSTGRES_PASSWORD',
      'POSTGRES_PORT',
      'RABBITMQ_USER',
      'RABBITMQ_PASSWORD',
    ].map((name) => [name, 'only for the compose file']),
  ),
  ...Object.fromEntries(
    ['GEO', ...DATABASES.map((name) => name.toUpperCase())].map((name) => [
      `${name}_TEST_DATABASE_URL`,
      'another suite',
    ]),
  ),
  ...Object.fromEntries(
    ['VITE_API_PROXY_TARGET', 'VITE_DEFAULT_CITY_ID', 'VITE_SERVICE_PORTAL_URL'].map((name) => [
      name,
      'only for the applications',
    ]),
  ),
  ...Object.fromEntries(
    ['ISSUER', 'CLIENT_ID', 'CLIENT_SECRET', 'CALLBACK_URL', 'DOUBLE_PORT'].map((name) => [
      `GOOGLE_${name}`,
      'without it, sign-in with Google is off',
    ]),
  ),
  ...Object.fromEntries(
    ['ACCESS', 'SECRET'].map((name) => [
      `MAP_S3_${name}_KEY`,
      'without it, no map is published from the admin panel',
    ]),
  ),
};

export interface Places {
  readonly database: (name: (typeof DATABASES)[number]) => string;
  readonly storage: {
    readonly endpoint: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
  };
  readonly buckets: { readonly media: string; readonly uploads: string; readonly tiles: string };
  readonly broker: string;
  readonly redis: string;
  readonly smtpPort: number;
  readonly scannerPort: number;
  readonly service: Readonly<Record<(typeof SERVICES)[number], number>>;
  /** Nobody listens there: only links in emails name it. */
  readonly webPort: number;
  readonly totp: { readonly key: string; readonly id: string };
}

export const TOKENS = [
  ...['IDENTITY_GATEWAY', 'IDENTITY_NOTIFICATION', 'IDENTITY_COMPLAINT', 'CATALOG_GATEWAY'],
  ...['CATALOG_IDENTITY', 'CATALOG_MEDIA', 'CATALOG_COMPLAINT', 'MEDIA_GATEWAY'],
  ...['MEDIA_COMPLAINT', 'COMPLAINT_GATEWAY', 'COMPLAINT_NOTIFICATION', 'COMPLAINT_CATALOG'],
  ...['COMPLAINT_ANALYTICS', 'ANALYTICS_GATEWAY', 'CATALOG_ANALYTICS'],
  ...['CATALOG_NOTIFICATION', 'GEO_GATEWAY', 'GEO_ANALYTICS', 'GEO_IDENTITY', 'GEO_COMPLAINT'],
  ...['GEO_CATALOG', 'COMPLAINT_GEO'],
];

/** Every setting of one system. Nothing is taken from the environment or from `.env`. */
export function systemEnv(places: Places): Env {
  const { storage, buckets, service, totp } = places;
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const local = (port: number) => `http://127.0.0.1:${port}`;
  const web = local(places.webPort);
  return {
    ...Object.fromEntries(
      DATABASES.map((name) => [`${name.toUpperCase()}_DATABASE_URL`, places.database(name)]),
    ),
    ...Object.fromEntries(SERVICES.map((name) => [portSetting(name), String(service[name])])),
    ...Object.fromEntries(
      (['geo', 'identity', 'catalog', 'media', 'complaint', 'analytics'] as const).map((name) => [
        `${name.toUpperCase()}_SERVICE_URL`,
        local(service[name]),
      ]),
    ),
    ...Object.fromEntries(TOKENS.map((name) => [`${name}_TOKEN`, randomBytes(16).toString('hex')])),
    ...{ RABBITMQ_URL: places.broker, REDIS_URL: places.redis },
    ...{ S3_ENDPOINT: storage.endpoint, S3_PUBLIC_ENDPOINT: storage.endpoint },
    ...{ S3_REGION: 'us-east-1', S3_ACCESS_KEY: storage.accessKeyId },
    ...{ S3_SECRET_KEY: storage.secretAccessKey, MEDIA_BUCKET: buckets.media },
    ...{ MEDIA_UPLOAD_BUCKET: buckets.uploads, TILES_BUCKET: buckets.tiles },
    TILES_PUBLIC_URL: `${storage.endpoint}/${buckets.tiles}`,
    ...{
      SMTP_URL: `smtp://127.0.0.1:${places.smtpPort}`,
      MAIL_FROM: 'MSRP <no-reply@example.test>',
    },
    ...{ CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: String(places.scannerPort) },
    MEDIA_TOOLS_IMAGE: 'msrp-media-tools',
    ...{ CITIZEN_WEB_URL: web, SERVICE_PORTAL_URL: web, ADMIN_PANEL_URL: web },
    // Nobody listens there either: an update of a map fails at once, and no test reaches a real one.
    OVERPASS_URL: `${web}/`,
    ...{ ALLOWED_ORIGINS: web, TRUSTED_PROXY_HOPS: '1' },
    ASSERTION_PRIVATE_KEY: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    ASSERTION_PUBLIC_KEY: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
    LINK_HMAC_KEY: randomBytes(32).toString('base64url'),
    RATE_KEY_HMAC_KEY: randomBytes(32).toString('base64url'),
    ...{ TOTP_ENCRYPTION_KEY: totp.key, TOTP_KEY_ID: totp.id },
    // Short, so that a test does not wait. Waiting times that people notice stay as they are.
    ...{ CATALOG_SYNC_SECONDS: '1', CATALOG_SYNC_RETRY_SECONDS: '1' },
    ...{ MEDIA_RETRY_SECONDS: '1', MEDIA_SWEEP_SECONDS: '1', MEDIA_CLEANUP_SECONDS: '1' },
    ...{ MEDIA_LEASE_SECONDS: '60', MEDIA_PHOTO_TIMEOUT_SECONDS: '60' },
    ...{ MEDIA_VIDEO_TIMEOUT_SECONDS: '1200', COMPLAINT_RECOVERY_SECONDS: '1' },
    ...{ COMPLAINT_RECOVERY_AFTER_SECONDS: '10', COMPLAINT_CITY_SYNC_SECONDS: '1' },
    COMPLAINT_OVERDUE_SECONDS: '1',
    ...{ SEARCH_TIMEOUT_MS: '2000', SEARCH_MIN_CHARS: '3', SEARCH_MAX_CHARS: '150' },
    ...{ SEARCH_MAX_WORDS: '20', NEARBY_RADIUS_METRES: '100', NEARBY_LIMIT: '20' },
    STAFF_SESSION_WARNING_SECONDS: '300',
    ...{ RATE_LOGIN_ACCOUNT_MAX: '1000', RATE_LOGIN_IP_MAX: '1000' },
    RATE_LOGIN_WINDOW_SECONDS: '900',
    ...{ RATE_EMAIL_REGISTER_MAX: '1000', RATE_EMAIL_RECOVERY_MAX: '1000' },
    ...{ RATE_EMAIL_STAFF_RECOVERY_MAX: '1000', RATE_EMAIL_ACCESS_REQUEST_MAX: '1000' },
    ...{ RATE_EMAIL_WINDOW_SECONDS: '3600', RATE_PUBLIC_IP_MAX: '10000' },
    RATE_PUBLIC_IP_WINDOW_SECONDS: '3600',
  };
}
