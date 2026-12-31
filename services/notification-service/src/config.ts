import { requireEnv } from '@msrp/service-kit';
import type { NotificationAppOptions } from './app.ts';

const originOf = (name: string) => new URL(requireEnv(name)).origin;

export function readConfig(): Omit<NotificationAppOptions, 'clock'> {
  return {
    databaseUrl: requireEnv('NOTIFICATION_DATABASE_URL'),
    rabbitmqUrl: requireEnv('RABBITMQ_URL'),
    smtp: { url: requireEnv('SMTP_URL'), from: requireEnv('MAIL_FROM') },
    identity: {
      baseUrl: requireEnv('IDENTITY_SERVICE_URL'),
      token: requireEnv('IDENTITY_NOTIFICATION_TOKEN'),
      linkOrigins: [originOf('CITIZEN_WEB_URL'), originOf('SERVICE_PORTAL_URL')],
    },
    complaints: {
      baseUrl: requireEnv('COMPLAINT_SERVICE_URL'),
      token: requireEnv('COMPLAINT_NOTIFICATION_TOKEN'),
    },
    catalog: {
      baseUrl: requireEnv('CATALOG_SERVICE_URL'),
      token: requireEnv('CATALOG_NOTIFICATION_TOKEN'),
    },
    citizenWebUrl: originOf('CITIZEN_WEB_URL'),
    servicePortalUrl: originOf('SERVICE_PORTAL_URL'),
  };
}
