/**
 * The API and browser tests use their own databases, broker space, Redis space and ports, so a
 * running `pnpm dev` is never touched and never answers a test.
 */
export const VHOST = 'msrp-api';
export const PORTS = {
  gateway: 4000,
  geo: 4002,
  identity: 4003,
  notification: 4004,
  catalog: 4005,
  identityClock: 4013,
  google: 4099,
  citizenWeb: 5273,
  servicePortal: 5274,
} as const;
export const url = (name: keyof typeof PORTS) => `http://localhost:${PORTS[name]}`;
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

export function stackEnv() {
  return {
    GEO_DATABASE_URL: withPath('GEO_DATABASE_URL', '/geo_api'),
    IDENTITY_DATABASE_URL: withPath('IDENTITY_DATABASE_URL', '/identity_api'),
    CATALOG_DATABASE_URL: withPath('CATALOG_DATABASE_URL', '/catalog_api'),
    NOTIFICATION_DATABASE_URL: withPath('NOTIFICATION_DATABASE_URL', '/notification_api'),
    RABBITMQ_URL: withPath('RABBITMQ_URL', `/${VHOST}`),
    REDIS_URL: withPath('REDIS_URL', '/1'),
    API_GATEWAY_PORT: String(PORTS.gateway),
    GEO_SERVICE_PORT: String(PORTS.geo),
    GEO_SERVICE_URL: url('geo'),
    IDENTITY_SERVICE_PORT: String(PORTS.identity),
    IDENTITY_SERVICE_URL: url('identity'),
    IDENTITY_TEST_CLOCK_PORT: String(PORTS.identityClock),
    CATALOG_SERVICE_PORT: String(PORTS.catalog),
    CATALOG_SERVICE_URL: url('catalog'),
    CATALOG_GATEWAY_TOKEN: 'api-tests-catalog-gateway',
    CATALOG_IDENTITY_TOKEN: 'api-tests-catalog-identity',
    CATALOG_SYNC_SECONDS: '1',
    CATALOG_SYNC_RETRY_SECONDS: '1',
    NOTIFICATION_SERVICE_PORT: String(PORTS.notification),
    CITIZEN_WEB_URL: url('citizenWeb'),
    SERVICE_PORTAL_URL: url('servicePortal'),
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
