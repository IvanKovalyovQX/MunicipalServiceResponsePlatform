import { systemEnv } from 'backup/test/support/system-env.ts';
import { SERVICES, type Service } from 'backup/test/support/services.ts';
import { assertOwnTargets } from 'backup/test/support/targets.ts';
import { expect, test } from 'vitest';
import { buildSettings, finalSettings, PUBLIC_HOSTS, realLimits, webSettings } from './settings.ts';

const web = { citizen: 50_001, portal: 50_002, admin: 50_003, storage: 50_004, google: 50_005 };
const made = systemEnv({
  ...{ database: (name) => `postgres://u:p@127.0.0.1:50010/${name}`, totp: { key: 'k', id: '1' } },
  storage: { endpoint: 'http://127.0.0.1:50011', accessKeyId: 'a', secretAccessKey: 'b' },
  buckets: { media: 'src-media', uploads: 'src-uploads', tiles: 'src-tiles' },
  ...{ broker: 'amqp://u:p@127.0.0.1:50012/x', redis: 'redis://127.0.0.1:50013/0' },
  ...{ smtpPort: 50_014, scannerPort: 50_015, webPort: 50_016 },
  service: Object.fromEntries(SERVICES.map((it) => [it, 50_020])) as Record<Service, number>,
});
const ports = new Set([
  ...Object.values(web),
  50_010,
  50_011,
  50_012,
  50_013,
  50_014,
  50_015,
  50_016,
  50_020,
]);
const final = finalSettings(made, web, { port: 50_006, secret: 's' });

test('AC-NFR-02: every address is of this system, and what a browser opens is https', () => {
  expect(() => assertOwnTargets(final, ports, PUBLIC_HOSTS)).not.toThrow();
  expect(() => assertOwnTargets(final, ports)).toThrow('Refusing');
  const open = { ...webSettings(web), ...buildSettings(web, 'city') };
  for (const name of ['CITIZEN_WEB_URL', 'SERVICE_PORTAL_URL', 'VITE_SERVICE_PORTAL_URL']) {
    expect(open[name]).toMatch(/^https:\/\/localhost:5000\d$/);
  }
  for (const name of ['S3_PUBLIC_ENDPOINT', 'TILES_PUBLIC_URL', 'GOOGLE_ISSUER']) {
    expect(final[name]).toMatch(/^https:\/\/localhost:5000\d/);
  }
  expect(final.S3_ENDPOINT).toBe('http://127.0.0.1:50011');
  const wrong = { ...final, GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1:5432/geo' };
  expect(() => assertOwnTargets(wrong, ports, PUBLIC_HOSTS)).toThrow('GEO_DATABASE_URL');
});

test('spec 4.6: limits and times are those of a real system, and no address comes from there', () => {
  const limits = realLimits();
  expect(final).toMatchObject(limits);
  expect(final).toMatchObject({ RATE_LOGIN_ACCOUNT_MAX: '5', COMPLAINT_OVERDUE_SECONDS: '60' });
  expect(made.RATE_LOGIN_ACCOUNT_MAX).toBe('1000');
  // Every limit of the tests is replaced.
  const numbers = Object.keys(made).filter((name) =>
    /^(RATE|SEARCH|NEARBY)_(?!KEY)|_SECONDS$/.test(name),
  );
  expect(numbers.length).toBeGreaterThan(20);
  expect(numbers.filter((name) => !(name in limits))).toEqual([]);
  expect(Object.keys(limits).filter((name) => /PORT|URL|HOST|TOTP|PROXY/.test(name))).toEqual([]);
});
