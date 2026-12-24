import { requireEnv } from '@msrp/service-kit';
import type { NotificationAppOptions } from './app.ts';

export function readConfig(): Omit<NotificationAppOptions, 'clock'> {
  return {
    databaseUrl: requireEnv('NOTIFICATION_DATABASE_URL'),
    rabbitmqUrl: requireEnv('RABBITMQ_URL'),
    smtp: { url: requireEnv('SMTP_URL'), from: requireEnv('MAIL_FROM') },
    identity: {
      baseUrl: requireEnv('IDENTITY_SERVICE_URL'),
      token: requireEnv('IDENTITY_NOTIFICATION_TOKEN'),
      linkOrigins: [requireEnv('CITIZEN_WEB_URL'), requireEnv('SERVICE_PORTAL_URL')].map(
        (url) => new URL(url).origin,
      ),
    },
  };
}
