import { randomUUID } from 'node:crypto';
import { requireEnv } from '@msrp/service-kit';
import { management } from '@msrp/test-kit';
import pg from 'pg';

/** The suite empties the table and blocks connections, so no other database is accepted. */
export const databaseUrl = requireEnv('NOTIFICATION_TEST_DATABASE_URL');
if (new URL(databaseUrl).pathname !== '/notification_test') throw new Error('Not a test database');

const smtp = new URL(requireEnv('SMTP_URL'));
export const smtpTarget = { host: smtp.hostname, port: Number(smtp.port) };
const MAILPIT = `http://${smtp.hostname}:8025`;

export async function brokerVersion(): Promise<string> {
  const overview = (await (await management('GET', 'overview')).json()) as {
    rabbitmq_version: string;
  };
  return overview.rabbitmq_version;
}

/** Runs SQL in the `postgres` database: it works while the test database refuses connections. */
async function administer(...statements: string[]): Promise<void> {
  const url = new URL(databaseUrl);
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}

/** The outage of spec 5.11. Only the test database is affected. */
export const stopDatabase = () =>
  administer(
    'ALTER DATABASE notification_test ALLOW_CONNECTIONS false',
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'notification_test'",
  );
export const startDatabase = () =>
  administer('ALTER DATABASE notification_test ALLOW_CONNECTIONS true');

export interface Email {
  readonly MessageID: string;
  readonly To: { readonly Address: string }[];
  readonly Subject: string;
  readonly Text: string;
  readonly HTML: string;
}

export async function emailsTo(recipient: string): Promise<Email[]> {
  const query = encodeURIComponent(`to:"${recipient}"`);
  const found = (await (await fetch(`${MAILPIT}/api/v1/search?query=${query}`)).json()) as {
    messages: { ID: string }[];
  };
  return Promise.all(
    found.messages.map(
      async ({ ID }) => (await (await fetch(`${MAILPIT}/api/v1/message/${ID}`)).json()) as Email,
    ),
  );
}

export const uniqueAddress = (name: string) => `${name}-${randomUUID()}@example.test`;
