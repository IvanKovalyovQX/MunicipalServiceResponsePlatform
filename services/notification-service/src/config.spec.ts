import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readConfig } from './config.ts';

const SETTINGS = {
  NOTIFICATION_DATABASE_URL: 'postgres://db.test/notification',
  RABBITMQ_URL: 'amqp://broker.test',
  SMTP_URL: 'smtp://mail.test',
  MAIL_FROM: 'no-reply@msrp.example',
  IDENTITY_SERVICE_URL: 'http://identity.test',
  IDENTITY_NOTIFICATION_TOKEN: 'i-token',
  COMPLAINT_SERVICE_URL: 'http://complaint.test',
  COMPLAINT_NOTIFICATION_TOKEN: 'c-token',
  CATALOG_SERVICE_URL: 'http://catalog.test',
  CATALOG_NOTIFICATION_TOKEN: 'k-token',
  CITIZEN_WEB_URL: 'http://citizen.test/',
  SERVICE_PORTAL_URL: 'http://portal.test/some/path?x=1',
};
beforeEach(() => {
  for (const [name, value] of Object.entries(SETTINGS)) vi.stubEnv(name, value);
});
afterEach(() => vi.unstubAllEnvs());

test('stage2-threshold-email AC-10 D-02: the units are read with a credential of their own', () => {
  expect(readConfig()).toMatchObject({
    catalog: { baseUrl: 'http://catalog.test', token: 'k-token' },
    // Only the origin: the email adds its own path.
    servicePortalUrl: 'http://portal.test',
  });
});

test.each(['CATALOG_SERVICE_URL', 'CATALOG_NOTIFICATION_TOKEN', 'SERVICE_PORTAL_URL'])(
  'stage2-threshold-email AC-10: the service does not start without %s',
  (missing) => {
    vi.stubEnv(missing, '');
    expect(() => readConfig()).toThrow(missing);
  },
);
