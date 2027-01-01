import { fileURLToPath } from 'node:url';

/**
 * The API and browser tests use their own databases, broker space, Redis space and ports, so a
 * running `pnpm dev` is never touched and never answers a test.
 */
export const VHOST = 'msrp-api';
/** Keeps a copy of every event about a complaint. No service reads it. */
export const COMPLAINT_EVENTS = 'api-tests.complaint-events';
/** Keeps a copy of every event about a unit above its threshold. No service reads it. */
export const THRESHOLD_EVENTS = 'api-tests.threshold-events';
export const PORTS = {
  gateway: 4000,
  geo: 4002,
  identity: 4003,
  notification: 4004,
  catalog: 4005,
  media: 4006,
  complaint: 4007,
  analytics: 4008,
  identityClock: 4013,
  complaintClock: 4017,
  analyticsClock: 4018,
  overpass: 4098,
  google: 4099,
  citizenWeb: 5273,
  servicePortal: 5274,
  adminPanel: 5275,
} as const;
/**
 * Where `pnpm test:webkit` shows the applications and the file storage: WebKit keeps the session
 * cookies only over https. Its proxy passes everything on to the usual addresses.
 */
export const HTTPS_PORTS = {
  citizenWeb: 5373,
  servicePortal: 5374,
  adminPanel: 5375,
  storage: 5379,
} as const;
/** Set by `pnpm test:webkit` only. */
export const HTTPS_SWITCH = 'MSRP_TEST_HTTPS';
const isHttps = () => process.env[HTTPS_SWITCH] === 'true';

/** Where a server of the stack listens. */
export const innerUrl = (name: keyof typeof PORTS) => `http://localhost:${PORTS[name]}`;
/** Where a person or a service finds it. */
export const url = (name: keyof typeof PORTS) =>
  isHttps() && name in HTTPS_PORTS
    ? `https://localhost:${HTTPS_PORTS[name as keyof typeof HTTPS_PORTS]}`
    : innerUrl(name);
/** Where the stand-in for OpenStreetMap listens. No test may reach the real server. */
export const OVERPASS = `http://127.0.0.1:${PORTS.overpass}`;
/** Downloads of map updates. It is emptied before each run. */
export const MAP_UPDATES = new URL('../test-results/map-updates/', import.meta.url);
export const LOGS = new URL('../test-results/logs/', import.meta.url);
/** The first platform admin of the test stack. The value protects nothing. */
export const ROOT = { email: 'root@example.test', password: 'Root-Harbor-2026' };

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};
const withPath = (name: string, path: string) => {
  const changed = new URL(required(name));
  changed.pathname = path;
  return changed.href;
};

/** An https page may not load or send files over http. */
function httpsStorage() {
  const storage = `https://localhost:${HTTPS_PORTS.storage}`;
  const { pathname } = new URL(required('TILES_PUBLIC_URL'));
  return { S3_PUBLIC_ENDPOINT: storage, TILES_PUBLIC_URL: `${storage}${pathname}` };
}

export function stackEnv() {
  return {
    ...(isHttps() && httpsStorage()),
    GEO_DATABASE_URL: withPath('GEO_DATABASE_URL', '/geo_api'),
    IDENTITY_DATABASE_URL: withPath('IDENTITY_DATABASE_URL', '/identity_api'),
    CATALOG_DATABASE_URL: withPath('CATALOG_DATABASE_URL', '/catalog_api'),
    NOTIFICATION_DATABASE_URL: withPath('NOTIFICATION_DATABASE_URL', '/notification_api'),
    MEDIA_DATABASE_URL: withPath('MEDIA_DATABASE_URL', '/media_api'),
    COMPLAINT_DATABASE_URL: withPath('COMPLAINT_DATABASE_URL', '/complaint_api'),
    ANALYTICS_DATABASE_URL: withPath('ANALYTICS_DATABASE_URL', '/analytics_api'),
    RABBITMQ_URL: withPath('RABBITMQ_URL', `/${VHOST}`),
    REDIS_URL: withPath('REDIS_URL', '/1'),
    API_GATEWAY_PORT: String(PORTS.gateway),
    GEO_SERVICE_PORT: String(PORTS.geo),
    OVERPASS_URL: `${OVERPASS}/api/interpreter`,
    OVERPASS_DOUBLE_PORT: String(PORTS.overpass),
    MAP_UPDATE_DIR: fileURLToPath(MAP_UPDATES),
    MAP_UPDATE_POLL_SECONDS: '1',
    GEO_SERVICE_URL: url('geo'),
    GEO_GATEWAY_TOKEN: 'api-tests-geo-gateway',
    GEO_ANALYTICS_TOKEN: 'api-tests-geo-analytics',
    GEO_IDENTITY_TOKEN: 'api-tests-geo-identity',
    GEO_COMPLAINT_TOKEN: 'api-tests-geo-complaint',
    GEO_CATALOG_TOKEN: 'api-tests-geo-catalog',
    IDENTITY_SERVICE_PORT: String(PORTS.identity),
    IDENTITY_SERVICE_URL: url('identity'),
    IDENTITY_COMPLAINT_TOKEN: 'api-tests-identity-complaint',
    IDENTITY_TEST_CLOCK_PORT: String(PORTS.identityClock),
    CATALOG_SERVICE_PORT: String(PORTS.catalog),
    CATALOG_SERVICE_URL: url('catalog'),
    CATALOG_GATEWAY_TOKEN: 'api-tests-catalog-gateway',
    CATALOG_IDENTITY_TOKEN: 'api-tests-catalog-identity',
    CATALOG_MEDIA_TOKEN: 'api-tests-catalog-media',
    CATALOG_COMPLAINT_TOKEN: 'api-tests-catalog-complaint',
    CATALOG_ANALYTICS_TOKEN: 'api-tests-catalog-analytics',
    CATALOG_NOTIFICATION_TOKEN: 'api-tests-catalog-notification',
    CATALOG_SYNC_SECONDS: '1',
    CATALOG_SYNC_RETRY_SECONDS: '1',
    MEDIA_SERVICE_PORT: String(PORTS.media),
    MEDIA_SERVICE_URL: url('media'),
    MEDIA_GATEWAY_TOKEN: 'api-tests-media-gateway',
    MEDIA_COMPLAINT_TOKEN: 'api-tests-media-complaint',
    MEDIA_UPLOAD_BUCKET: 'media-uploads-api',
    MEDIA_BUCKET: 'media-files-api',
    MEDIA_RETRY_SECONDS: '1',
    MEDIA_SWEEP_SECONDS: '1',
    MEDIA_CLEANUP_SECONDS: '1',
    COMPLAINT_SERVICE_PORT: String(PORTS.complaint),
    COMPLAINT_SERVICE_URL: url('complaint'),
    COMPLAINT_GATEWAY_TOKEN: 'api-tests-complaint-gateway',
    COMPLAINT_NOTIFICATION_TOKEN: 'api-tests-complaint-notification',
    COMPLAINT_CATALOG_TOKEN: 'api-tests-complaint-catalog',
    COMPLAINT_ANALYTICS_TOKEN: 'api-tests-complaint-analytics',
    COMPLAINT_GEO_TOKEN: 'api-tests-complaint-geo',
    COMPLAINT_TEST_CLOCK_PORT: String(PORTS.complaintClock),
    COMPLAINT_RECOVERY_SECONDS: '1',
    COMPLAINT_RECOVERY_AFTER_SECONDS: '10',
    COMPLAINT_CITY_SYNC_SECONDS: '1',
    COMPLAINT_OVERDUE_SECONDS: '1',
    ANALYTICS_SERVICE_PORT: String(PORTS.analytics),
    ANALYTICS_SERVICE_URL: url('analytics'),
    ANALYTICS_GATEWAY_TOKEN: 'api-tests-analytics-gateway',
    ANALYTICS_THRESHOLD_SECONDS: '5',
    ANALYTICS_TEST_CLOCK_PORT: String(PORTS.analyticsClock),
    NOTIFICATION_SERVICE_PORT: String(PORTS.notification),
    CITIZEN_WEB_URL: url('citizenWeb'),
    SERVICE_PORTAL_URL: url('servicePortal'),
    ADMIN_PANEL_URL: url('adminPanel'),
    VITE_SERVICE_PORTAL_URL: url('servicePortal'),
    ALLOWED_ORIGINS: `${url('citizenWeb')},${url('servicePortal')}`,
    GOOGLE_ISSUER: url('google'),
    GOOGLE_CLIENT_ID: 'api-tests',
    GOOGLE_CLIENT_SECRET: 'api-tests-only',
    GOOGLE_CALLBACK_URL: `${url('citizenWeb')}/api/v1/auth/google/callback`,
    GOOGLE_DOUBLE_PORT: String(PORTS.google),
    // Each test visitor has its own address, sent as a proxy would send it.
    TRUSTED_PROXY_HOPS: '1',
    RATE_PUBLIC_IP_MAX: '10000',
    VITE_API_PROXY_TARGET: url('gateway'),
  };
}

/** The stack is emptied before each run, so it must never name anything of development. */
export function assertSeparate(
  stack: Readonly<Record<string, string>>,
  development: Readonly<Record<string, string | undefined>>,
): void {
  for (const [name, value] of Object.entries(stack)) {
    const isOwned = /_(DATABASE_URL|BUCKET)$|^(RABBITMQ|REDIS)_URL$/.test(name);
    if (isOwned && value === development[name])
      throw new Error(`${name} is the one of development`);
    if (name.endsWith('_BUCKET') && !value.endsWith('-api')) {
      throw new Error(`${name} must end with -api`);
    }
  }
  const taken = [
    development.MEDIA_UPLOAD_BUCKET,
    development.MEDIA_BUCKET,
    development.TILES_BUCKET,
  ];
  for (const name of ['MEDIA_UPLOAD_BUCKET', 'MEDIA_BUCKET']) {
    if (taken.includes(stack[name])) throw new Error(`${name} is a bucket of development`);
  }
}
