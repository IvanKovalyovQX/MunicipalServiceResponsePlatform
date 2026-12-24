import { requireEnv } from '@msrp/service-kit';
import pg from 'pg';
import { expect, test, vi } from 'vitest';
import { Harness, newAddress, PASSWORD } from './harness.ts';

test('AC-NFR-09: registration errors reveal nothing, and the service recovers', async () => {
  const written: string[] = [];
  for (const method of ['log', 'error', 'warn'] as const) {
    vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
      written.push(parts.map(String).join(' '));
    });
  }
  const h = await Harness.create();
  const database = new URL(h.databaseUrl).pathname.slice(1);
  const administer = async (...statements: string[]) => {
    const url = new URL(requireEnv('IDENTITY_TEST_DATABASE_URL'));
    url.pathname = '/postgres';
    const client = new pg.Client({ connectionString: url.href });
    await client.connect();
    for (const statement of statements) await client.query(statement);
    await client.end();
  };
  const restore = () => administer(`ALTER DATABASE ${database} ALLOW_CONNECTIONS true`);
  const register = (email: string) =>
    h.browser().post('/auth/register', { email, password: PASSWORD, locale: 'uk' });
  const email = newAddress('leak-check');
  try {
    await register(newAddress());
    await administer(
      `ALTER DATABASE ${database} ALLOW_CONNECTIONS false`,
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${database}'`,
    );
    // More failures than the pool has connections: none of them may be lost.
    for (let i = 0; i < 25; i++) {
      const { status, body } = await register(i === 0 ? email : newAddress('leak-check'));
      expect(status).toBe(500);
      expect(JSON.stringify(body)).not.toMatch(/leak-check|insert|argon2/i);
    }
    await restore();
    const replies = await Promise.all(Array.from({ length: 25 }, () => register(newAddress())));
    expect(replies.map(({ status }) => status)).toEqual(Array(25).fill(202));
  } finally {
    await restore();
    await h.close();
    vi.restoreAllMocks();
  }
  const output = written.join('\n');
  expect(output).toContain('/api/v1/auth/register');
  expect(output).not.toMatch(/leak-check|argon2/);
  expect(output).not.toContain(PASSWORD);
}, 60_000);
