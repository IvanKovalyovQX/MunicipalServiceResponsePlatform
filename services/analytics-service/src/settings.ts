import { requireEnv, requirePort } from '@msrp/service-kit';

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
});
export type Settings = ReturnType<typeof readSettings>;
