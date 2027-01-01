import { requireEnv, requirePort } from '@msrp/service-kit';

function readSeconds(name: string, byDefault: number): number {
  const text = process.env[name];
  if (text === undefined || text === '') return byDefault;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > 86_400) {
    throw new Error(`${name} must be a whole number from 1 to 86400`);
  }
  return value;
}

/** Longer than a request lives, with its lease. A younger attempt may still be running. */
const YOUNGEST_ABANDONED = 7;

/** A complaint becomes a priority at most 15 minutes after its deadline (SLA-02). */
const SLOWEST_OVERDUE = 600;
/** Statistics are at most 5 minutes behind (ANL-08). Older `.env` files hold 300. */
const SLOWEST_FOR_STATISTICS = 240;

/** Technical times. Deadlines and limits are settings of the city, in the catalog. */
export function readTimes() {
  const recoveryAfterSeconds = readSeconds('COMPLAINT_RECOVERY_AFTER_SECONDS', 120);
  if (recoveryAfterSeconds < YOUNGEST_ABANDONED) {
    throw new Error(`COMPLAINT_RECOVERY_AFTER_SECONDS must be at least ${YOUNGEST_ABANDONED}`);
  }
  const overdueSeconds = readSeconds('COMPLAINT_OVERDUE_SECONDS', 60);
  if (overdueSeconds > SLOWEST_OVERDUE) {
    throw new Error(`COMPLAINT_OVERDUE_SECONDS must be at most ${SLOWEST_OVERDUE}`);
  }
  if (overdueSeconds > SLOWEST_FOR_STATISTICS) {
    const message = `COMPLAINT_OVERDUE_SECONDS is ${overdueSeconds}, ${SLOWEST_FOR_STATISTICS} is used`;
    console.warn(JSON.stringify({ service: 'complaint-service', level: 'warn', message }));
  }
  return {
    recoverySeconds: readSeconds('COMPLAINT_RECOVERY_SECONDS', 30),
    recoveryAfterSeconds,
    citySyncSeconds: readSeconds('COMPLAINT_CITY_SYNC_SECONDS', 60),
    overdueSeconds: Math.min(overdueSeconds, SLOWEST_FOR_STATISTICS),
  };
}

/** Each caller has its own routes, which equal credentials would open to both. */
export function readTokens() {
  const gatewayToken = requireEnv('COMPLAINT_GATEWAY_TOKEN');
  const notificationToken = requireEnv('COMPLAINT_NOTIFICATION_TOKEN');
  const categoryToken = requireEnv('COMPLAINT_CATALOG_TOKEN');
  const analyticsToken = requireEnv('COMPLAINT_ANALYTICS_TOKEN');
  const mapToken = requireEnv('COMPLAINT_GEO_TOKEN');
  const tokens = { gatewayToken, notificationToken, categoryToken, analyticsToken, mapToken };
  if (new Set(Object.values(tokens)).size < Object.keys(tokens).length) {
    throw new Error(
      'COMPLAINT_GATEWAY_TOKEN, COMPLAINT_NOTIFICATION_TOKEN, COMPLAINT_CATALOG_TOKEN, COMPLAINT_ANALYTICS_TOKEN and COMPLAINT_GEO_TOKEN must differ',
    );
  }
  return tokens;
}

/** For the list of every city. It must open nothing else that this service can open. */
export function readGeoToken(): string {
  const geoToken = requireEnv('GEO_COMPLAINT_TOKEN');
  const others = [
    ...Object.values(readTokens()),
    ...['CATALOG_COMPLAINT_TOKEN', 'MEDIA_COMPLAINT_TOKEN', 'IDENTITY_COMPLAINT_TOKEN'].map(
      requireEnv,
    ),
  ];
  if (others.includes(geoToken)) {
    throw new Error('GEO_COMPLAINT_TOKEN must differ from every other token of complaint-service');
  }
  return geoToken;
}

export const readSettings = () => ({
  port: requirePort('COMPLAINT_SERVICE_PORT'),
  databaseUrl: requireEnv('COMPLAINT_DATABASE_URL'),
  rabbitUrl: requireEnv('RABBITMQ_URL'),
  geoUrl: requireEnv('GEO_SERVICE_URL'),
  geoToken: readGeoToken(),
  catalogUrl: requireEnv('CATALOG_SERVICE_URL'),
  catalogToken: requireEnv('CATALOG_COMPLAINT_TOKEN'),
  mediaUrl: requireEnv('MEDIA_SERVICE_URL'),
  mediaToken: requireEnv('MEDIA_COMPLAINT_TOKEN'),
  identityUrl: requireEnv('IDENTITY_SERVICE_URL'),
  identityToken: requireEnv('IDENTITY_COMPLAINT_TOKEN'),
  ...readTokens(),
  assertionPublicKey: requireEnv('ASSERTION_PUBLIC_KEY'),
  ...readTimes(),
});
export type Settings = ReturnType<typeof readSettings>;
