import { readPublicKey, requireEnv, requirePort } from '@msrp/service-kit';

/** What the rebuild needs as well. */
export const readSources = () => ({
  databaseUrl: requireEnv('ANALYTICS_DATABASE_URL'),
  complaintUrl: requireEnv('COMPLAINT_SERVICE_URL'),
  complaintToken: requireEnv('COMPLAINT_ANALYTICS_TOKEN'),
});

/** The pause between two checks of the overdue thresholds. */
function readThresholdSeconds(): number {
  const name = 'ANALYTICS_THRESHOLD_SECONDS';
  const value = Number(process.env[name] || 60);
  if (!Number.isInteger(value) || value < 1 || value > 86_400) {
    throw new Error(`${name} must be a whole number from 1 to 86400`);
  }
  return value;
}

/** One credential for two purposes would open more than it should (S-3). */
function readTokens() {
  const tokens = {
    gatewayToken: requireEnv('ANALYTICS_GATEWAY_TOKEN'),
    catalogToken: requireEnv('CATALOG_ANALYTICS_TOKEN'),
    geoToken: requireEnv('GEO_ANALYTICS_TOKEN'),
  };
  const all = [readSources().complaintToken, ...Object.values(tokens)];
  if (new Set(all).size < all.length) {
    throw new Error(
      'ANALYTICS_GATEWAY_TOKEN, COMPLAINT_ANALYTICS_TOKEN, CATALOG_ANALYTICS_TOKEN and GEO_ANALYTICS_TOKEN must differ',
    );
  }
  return tokens;
}

export const readSettings = () => ({
  ...readSources(),
  ...readTokens(),
  port: requirePort('ANALYTICS_SERVICE_PORT'),
  rabbitUrl: requireEnv('RABBITMQ_URL'),
  geoUrl: requireEnv('GEO_SERVICE_URL'),
  catalogUrl: requireEnv('CATALOG_SERVICE_URL'),
  thresholdSeconds: readThresholdSeconds(),
  assertionKey: readPublicKey(requireEnv('ASSERTION_PUBLIC_KEY')),
});
export type Settings = ReturnType<typeof readSettings>;
