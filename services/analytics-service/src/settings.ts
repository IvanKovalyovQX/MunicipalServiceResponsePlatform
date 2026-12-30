import { readPublicKey, requireEnv, requirePort } from '@msrp/service-kit';

/** What the rebuild needs as well. */
export const readSources = () => ({
  databaseUrl: requireEnv('ANALYTICS_DATABASE_URL'),
  complaintUrl: requireEnv('COMPLAINT_SERVICE_URL'),
  complaintToken: requireEnv('COMPLAINT_ANALYTICS_TOKEN'),
});

export const readSettings = () => ({
  ...readSources(),
  port: requirePort('ANALYTICS_SERVICE_PORT'),
  rabbitUrl: requireEnv('RABBITMQ_URL'),
  geoUrl: requireEnv('GEO_SERVICE_URL'),
  gatewayToken: requireEnv('ANALYTICS_GATEWAY_TOKEN'),
  assertionKey: readPublicKey(requireEnv('ASSERTION_PUBLIC_KEY')),
});
export type Settings = ReturnType<typeof readSettings>;
