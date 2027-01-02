import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { LOGS, ROOT, stackEnv } from '../stack/env.ts';
import { requestSearch, search } from './fixtures/map.ts';
import { complaintEvents, complaintRows } from './fixtures/complaints.ts';
import { remembered } from './fixtures/secrets.ts';

const passwordOf = (address: string) => decodeURIComponent(new URL(address).password);

/** Credentials of the services themselves (stage1-catalog AC-NFR-03). */
function serviceSecrets() {
  const env = stackEnv();
  const databases = [
    env.CATALOG_DATABASE_URL,
    env.IDENTITY_DATABASE_URL,
    env.MEDIA_DATABASE_URL,
    env.COMPLAINT_DATABASE_URL,
    env.NOTIFICATION_DATABASE_URL,
    env.ANALYTICS_DATABASE_URL,
  ];
  return [
    { kind: 'service token', value: env.GEO_GATEWAY_TOKEN },
    { kind: 'service token', value: env.GEO_ANALYTICS_TOKEN },
    { kind: 'service token', value: env.GEO_IDENTITY_TOKEN },
    { kind: 'service token', value: env.GEO_COMPLAINT_TOKEN },
    { kind: 'service token', value: env.GEO_CATALOG_TOKEN },
    { kind: 'service token', value: env.CATALOG_GATEWAY_TOKEN },
    { kind: 'service token', value: env.CATALOG_IDENTITY_TOKEN },
    { kind: 'service token', value: env.CATALOG_MEDIA_TOKEN },
    { kind: 'service token', value: env.CATALOG_COMPLAINT_TOKEN },
    { kind: 'service token', value: env.CATALOG_ANALYTICS_TOKEN },
    { kind: 'service token', value: env.CATALOG_NOTIFICATION_TOKEN },
    { kind: 'service token', value: env.COMPLAINT_GATEWAY_TOKEN },
    { kind: 'service token', value: env.COMPLAINT_NOTIFICATION_TOKEN },
    { kind: 'service token', value: env.COMPLAINT_CATALOG_TOKEN },
    { kind: 'service token', value: env.COMPLAINT_ANALYTICS_TOKEN },
    { kind: 'service token', value: env.COMPLAINT_GEO_TOKEN },
    { kind: 'service token', value: env.ANALYTICS_GATEWAY_TOKEN },
    { kind: 'service token', value: process.env.IDENTITY_NOTIFICATION_TOKEN ?? '' },
    { kind: 'service token', value: env.IDENTITY_COMPLAINT_TOKEN },
    { kind: 'service token', value: env.MEDIA_GATEWAY_TOKEN },
    { kind: 'service token', value: env.MEDIA_COMPLAINT_TOKEN },
    { kind: 'storage password', value: process.env.S3_SECRET_KEY ?? '' },
    { kind: 'storage password', value: process.env.MAP_S3_SECRET_KEY ?? '' },
    ...databases.map((value) => ({ kind: 'connection string', value })),
    ...databases.map((value) => ({ kind: 'database password', value: passwordOf(value) })),
  ];
}

const ANALYTICS = ['analytics-service-again.log', 'analytics-service.log'];
/** Logs that may not hold the ID of a member of staff. */
const STAFFLESS = ['complaint-service.log', 'notification-service.log', ...ANALYTICS];
/** Logs that may not even hold the ID of a resident. */
const NAMELESS = ['complaint-service.log', 'notification-service.log', ...ANALYTICS];

/** Of the container that this stack uses. */
function scannerLog(): string {
  const label = 'label=com.docker.compose.service=clamav';
  const project = 'label=com.docker.compose.project=msrp';
  const list = ['ps', '-q', '--filter', label, '--filter', project];
  const id = execFileSync('docker', list, { encoding: 'utf8' }).trim();
  return execFileSync('sh', ['-c', `docker logs --since 1h ${id} 2>&1`], { encoding: 'utf8' });
}

test('AC-NFR-09 MAP-06: no service printed the text of a search', async ({ request }) => {
  // A search text can be a home address. A shorter number can occur in a random ID.
  const marker = 'Таємна вулиця 771234567890';
  expect((await search(request, marker)).items).toEqual([]);
  expect((await requestSearch(request, `${marker} `.repeat(9))).status()).toBe(400);
  for (const file of readdirSync(LOGS).filter((name) => name.endsWith('.log'))) {
    const text = readFileSync(new URL(file, LOGS), 'utf8');
    for (const part of ['Таємна', '771234567890', encodeURIComponent('Таємна')]) {
      expect(text.includes(part), file).toBe(false);
    }
  }
});

test('AC-NFR-09 AUTH-03 STF-05: no service printed personal data or a secret', () => {
  const values = [
    ...remembered(),
    { kind: 'email', value: ROOT.email },
    { kind: 'password', value: ROOT.password },
    ...serviceSecrets(),
  ];
  for (const kind of [
    'email',
    'password',
    'link token',
    'cookie',
    'TOTP key',
    'recovery code',
    'database password',
    'storage password',
    'upload policy',
    'signature',
    'file tag',
    'file name',
    'complaint text',
    'idempotency key',
    'resident ID',
    'staff name',
    'staff comment',
    'reopening reason',
    'hiding comment',
    'boundary name',
  ]) {
    expect(values.filter((entry) => entry.kind === kind).length, kind).toBeGreaterThan(0);
  }
  const files = readdirSync(LOGS).filter((name) => name.endsWith('.log'));
  expect(files.sort()).toEqual([
    ...ANALYTICS,
    'api-gateway-complaints.log',
    'api-gateway-lost-answer.log',
    'api-gateway.log',
    'catalog-service.log',
    'complaint-service.log',
    'geo-import.log',
    'geo-service-complaints.log',
    'geo-service.log',
    'google-double.log',
    'identity-service.log',
    'media-service.log',
    'notification-service.log',
    'overpass-double.log',
  ]);
  expect(values.filter(({ value }) => value === '')).toEqual([]);
  const found: string[] = [];
  const texts = files.map((file) => [file, readFileSync(new URL(file, LOGS), 'utf8')] as const);
  for (const [file, text] of [...texts, ['scanner', scannerLog()] as const]) {
    if (file !== 'google-double.log') expect(text.length, file).toBeGreaterThan(100);
    // Reports the kind and the place, never the value.
    const kinds = values
      .filter(({ value }) => text.includes(value))
      .map(({ kind }) => kind)
      // Other logs may hold the ID of a member of staff (stage1-queue 5.5). These services may not
      // (stage2-facts AC-NFR-02, stage2-threshold-email AC-NFR-01).
      .filter((kind) => kind !== 'staff ID' || STAFFLESS.includes(file))
      // Other services may name an account. These may not (stage1-complaints and stage1-emails
      // AC-NFR-01).
      .filter((kind) => kind !== 'resident ID' || NAMELESS.includes(file));
    found.push(...new Set(kinds.map((kind) => `${kind} in ${file}`)));
    if (/\$argon2|@example\.test/.test(text)) found.push(`hash or address in ${file}`);
    if (/X-Amz-/i.test(text)) found.push(`signed link in ${file}`);
    // The scanner itself may name what it found. The service may not (DF-18).
    if (file !== 'scanner' && /eicar|signature.*FOUND/i.test(text))
      found.push(`virus name in ${file}`);
  }
  expect(found).toEqual([]);
});

test('stage1-complaints AC-NFR-01 PRV-07: events and the log of complaints name no resident', async () => {
  const known = remembered();
  const values = known.filter(({ kind }) => ['resident ID', 'complaint text'].includes(kind));
  const events = await complaintEvents();
  expect(events.length).toBeGreaterThan(20);
  const [stored] = await complaintRows<{ log: string; outbox: string }>(
    `SELECT (SELECT string_agg(l::text, ' ') FROM complaint_log l) AS log,
       (SELECT string_agg(o::text, ' ') FROM outbox o) AS outbox`,
  );
  for (const [place, text] of Object.entries({ ...stored, events: JSON.stringify(events) })) {
    expect(text.length, place).toBeGreaterThan(1_000);
    const kinds = values.filter(({ value }) => text.includes(value)).map(({ kind }) => kind);
    expect(kinds, place).toEqual([]);
  }
  // The history of a complaint does hold the work of staff. What leaves the service may not.
  const words = ['reopening reason', 'hiding comment'];
  const ofStaff = known.filter(({ kind }) => kind.startsWith('staff ') || words.includes(kind));
  expect(ofStaff.length).toBeGreaterThan(20);
  for (const text of [stored?.outbox ?? '', JSON.stringify(events)]) {
    expect(ofStaff.filter(({ value }) => text.includes(value)).map(({ kind }) => kind)).toEqual([]);
  }
});

test('stage1-emails AC-NFR-01: the reads for emails are logged without the resident', () => {
  const residents = remembered().filter(({ kind }) => kind === 'resident ID');
  for (const [file, route] of [
    ['identity-service.log', '/internal/residents/:id/contact'],
    ['complaint-service.log', '/internal/complaints/:id/recipients/:residentId'],
  ] as const) {
    const lines = readFileSync(new URL(file, LOGS), 'utf8')
      .split('\n')
      .filter((line) => /internal\/(residents|complaints)/.test(line));
    expect(lines.filter((line) => line.includes(route)).length, file).toBeGreaterThan(0);
    const named = lines.filter((line) => residents.some(({ value }) => line.includes(value)));
    expect(named.length, file).toBe(0);
  }
});
