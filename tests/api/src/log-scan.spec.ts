import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { LOGS, ROOT } from '../stack/env.ts';
import { remembered } from './fixtures/secrets.ts';

test('AC-NFR-09 AUTH-03 STF-05: no service printed personal data or a secret', () => {
  const values = [
    ...remembered(),
    { kind: 'email', value: ROOT.email },
    { kind: 'password', value: ROOT.password },
  ];
  for (const kind of ['email', 'password', 'link token', 'cookie', 'TOTP key', 'recovery code']) {
    expect(values.filter((entry) => entry.kind === kind).length, kind).toBeGreaterThan(0);
  }
  const files = readdirSync(LOGS).filter((name) => name.endsWith('.log'));
  expect(files.sort()).toEqual([
    'api-gateway.log',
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
