import { readPublicKey, requireEnv, requirePort } from '@msrp/service-kit';

/** What the rebuild needs as well. */
export const readSources = () => ({
  databaseUrl: requireEnv('ANALYTICS_DATABASE_URL'),
  complaintUrl: requireEnv('COMPLAINT_SERVICE_URL'),
  complaintToken: requireEnv('COMPLAINT_ANALYTICS_TOKEN'),
});

/** One credential for two purposes would open more than it should (S-3). */
function readTokens() {
  const tokens = {
    gatewayToken: requireEnv('ANALYTICS_GATEWAY_TOKEN'),
    catalogToken: requireEnv('CATALOG_ANALYTICS_TOKEN'),
  };
  const all = [readSources().complaintToken, ...Object.values(tokens)];
  if (new Set(all).size < all.length) {
    throw new Error(
      'ANALYTICS_GATEWAY_TOKEN, COMPLAINT_ANALYTICS_TOKEN and CATALOG_ANALYTICS_TOKEN must differ',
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
  assertionKey: readPublicKey(requireEnv('ASSERTION_PUBLIC_KEY')),
});
export type Settings = ReturnType<typeof readSettings>;
