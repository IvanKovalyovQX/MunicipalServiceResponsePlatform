import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { LOGS, ROOT, stackEnv } from '../stack/env.ts';
import { requestSearch, search } from './fixtures/map.ts';
import { remembered } from './fixtures/secrets.ts';

const passwordOf = (address: string) => decodeURIComponent(new URL(address).password);

/** Credentials of the services themselves (stage1-catalog AC-NFR-03). */
function serviceSecrets() {
  const env = stackEnv();
  const databases = [env.CATALOG_DATABASE_URL, env.IDENTITY_DATABASE_URL];
  return [
    { kind: 'service token', value: env.CATALOG_GATEWAY_TOKEN },
    { kind: 'service token', value: env.CATALOG_IDENTITY_TOKEN },
    ...databases.map((value) => ({ kind: 'connection string', value })),
    ...databases.map((value) => ({ kind: 'database password', value: passwordOf(value) })),
  ];
}

test('AC-NFR-09 MAP-06: no service printed the text of a search', async ({ request }) => {
  // A search text can be a home address.
  const marker = 'Таємна вулиця 77123';
  expect((await search(request, marker)).items).toEqual([]);
  expect((await requestSearch(request, `${marker} `.repeat(9))).status()).toBe(400);
  for (const file of readdirSync(LOGS).filter((name) => name.endsWith('.log'))) {
    const text = readFileSync(new URL(file, LOGS), 'utf8');
    for (const part of ['Таємна', '77123', encodeURIComponent('Таємна')]) {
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
  ]) {
    expect(values.filter((entry) => entry.kind === kind).length, kind).toBeGreaterThan(0);
  }
  const files = readdirSync(LOGS).filter((name) => name.endsWith('.log'));
  expect(files.sort()).toEqual([
    'api-gateway.log',
    'catalog-service.log',
    'geo-service.log',
    'google-double.log',
    'identity-service.log',
    'notification-service.log',
  ]);
  const found: string[] = [];
  for (const file of files) {
    const text = readFileSync(new URL(file, LOGS), 'utf8');
    if (file !== 'google-double.log') expect(text.length, file).toBeGreaterThan(100);
    // Reports the kind and the place, never the value.
    const kinds = values.filter(({ value }) => text.includes(value)).map(({ kind }) => kind);
    found.push(...new Set(kinds.map((kind) => `${kind} in ${file}`)));
    if (/\$argon2|@example\.test/.test(text)) found.push(`hash or address in ${file}`);
  }
  expect(found).toEqual([]);
});
