import { fileURLToPath } from 'node:url';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
} from '@msrp/service-kit';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { ago, keys, staffActor } from '../integration/admin-support.ts';
import { Harness, NOW, TOKENS, type Instance } from '../integration/harness.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
let h: Harness;
let service: Instance;

beforeAll(async () => {
  h = await Harness.create();
  const name = { uk: 'Подільський район', en: 'Podilskyi District' };
  const districts = [{ id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11', name }];
  h.geo.cities = [{ id: CITY, districts }];
  service = await h.instance();
  await h.sync(service);
});
afterAll(() => h.close());

const wasRead = (at: Date | null) => async () => {
  await h.sql.query('UPDATE city SET synced_at = $1', [at]);
};

/** The agreed ID for a category with a unit. No other table but the routes refers to it. */
async function withCategoryId(id: string): Promise<void> {
  const client = await h.sql.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<Record<string, unknown>>(
      `DELETE FROM routing_rule WHERE category_id =
         (SELECT id FROM category WHERE city_id = $1 AND code = 'road') RETURNING *`,
      [CITY],
    );
    await client.query(`UPDATE category SET id = $2 WHERE city_id = $1 AND code = 'road'`, [
      CITY,
      id,
    ]);
    for (const row of rows) {
      await client.query(
        'INSERT INTO routing_rule SELECT * FROM jsonb_populate_record(NULL::routing_rule, $1)',
        [{ ...row, category_id: id }],
      );
    }
    await client.query('COMMIT');
  } finally {
    client.release();
  }
}

/** The agreed category of the admin routes, in its own state each time. */
const withAdminCategory =
  (version: number, disabledAt: () => Date | null) => async (parameters: unknown) => {
    await wasRead(NOW)();
    const { id, department } = parameters as { id: string; department: string };
    const texts = JSON.stringify({ uk: 'Категорія', en: 'Category' });
    const at = disabledAt();
    await h.rows('DELETE FROM routing_rule WHERE category_id = $1', [id]);
    await h.rows('DELETE FROM category WHERE id = $1', [id]);
    await h.rows(
      `INSERT INTO category (id, city_id, code, position, department_id, name, examples, status,
         version, disabled_at) VALUES ($1, $2, 'contract', 99, $3, $4, $4, $5, $6, $7)`,
      [id, CITY, department, texts, at ? 'DISABLED' : 'ENABLED', version, at],
    );
  };

/** The agreed department of the admin routes, in its own state each time. */
const withAdminDepartment =
  (version: number, use?: 'category' | 'route') => async (parameters: unknown) => {
    await wasRead(NOW)();
    const { id } = parameters as { id: string };
    // What an earlier interaction left behind: names must be free, and nothing may lead to it.
    await h.rows(`DELETE FROM category WHERE department_id = $1`, [id]);
    await h.rows(
      `UPDATE routing_rule r SET unit_id = own.id
       FROM category k, unit own, unit wrong
       WHERE wrong.id = r.unit_id AND wrong.department_id = $1 AND k.id = r.category_id
         AND own.department_id = k.department_id AND own.district_id = r.district_id`,
      [id],
    );
    await h.rows(
      `DELETE FROM unit WHERE department_id IN
         (SELECT id FROM department WHERE id = $1 OR code LIKE 'added-%')`,
      [id],
    );
    await h.rows(`DELETE FROM department WHERE id = $1 OR code LIKE 'added-%'`, [id]);
    await h.rows(
      `INSERT INTO department (id, city_id, code, position, name, status, version)
       VALUES ($1, $2, 'contract', 99, $3, 'ENABLED', $4)`,
      [id, CITY, JSON.stringify({ uk: 'Служба', en: 'Contract department' }), version],
    );
    if (use === 'category') {
      await h.rows(
        `INSERT INTO category (id, city_id, code, position, department_id, name, examples, status)
         VALUES (gen_random_uuid(), $1, 'contract-use', 98, $2, $3, $3, 'DISABLED')`,
        [CITY, id, JSON.stringify({ uk: 'Чия', en: 'Whose' })],
      );
    }
    if (use === 'route') {
      await h.rows(
        `WITH made AS (INSERT INTO unit (id, department_id, district_id)
           SELECT gen_random_uuid(), $1, id FROM district WHERE city_id = $2 LIMIT 1
           RETURNING id, district_id)
         UPDATE routing_rule r SET unit_id = made.id FROM made, category k
         WHERE k.id = r.category_id AND k.code = 'repair' AND r.district_id = made.district_id`,
        [id, CITY],
      );
    }
  };

/** The agreed category with a route to a unit of the agreed department. */
async function withAdminRoute(parameters: unknown): Promise<void> {
  const { id, routedTo, unit, district } = parameters as Record<string, string>;
  await withAdminDepartment(1)({ id: routedTo });
  await withAdminCategory(1, () => null)(parameters);
  await h.rows('INSERT INTO unit (id, department_id, district_id) VALUES ($1, $2, $3)', [
    ...[unit, routedTo, district],
  ]);
  await h.rows('INSERT INTO routing_rule (category_id, district_id, unit_id) VALUES ($1, $2, $3)', [
    ...[id, district, unit],
  ]);
}
/** An earlier interaction may have changed one. */
async function withFirstSettings(): Promise<void> {
  await wasRead(NOW)();
  await h.rows(
    `UPDATE setting s SET value = first.value FROM (VALUES
       ('resolution_hours', 336), ('reopen_window_hours', 168), ('complaints_per_day', 10),
       ('max_photos', 5), ('max_photo_bytes', 10485760), ('max_videos', 1),
       ('max_video_bytes', 104857600)) AS first (key, value)
     WHERE s.key = first.key AND s.city_id = $1`,
    [CITY],
  );
}
/** The agreed reason of the admin routes, enabled, in its own state each time. */
const withAdminReason =
  (version: number, isOnlyEnabled = false) =>
  async (parameters: unknown) => {
    await wasRead(NOW)();
    const { id } = parameters as { id: string };
    await h.rows(`DELETE FROM rejection_reason WHERE id = $1 OR code LIKE 'ADDED%'`, [id]);
    await h.rows('UPDATE rejection_reason SET status = $1', [
      isOnlyEnabled ? 'DISABLED' : 'ENABLED',
    ]);
    await h.rows(
      `INSERT INTO rejection_reason (id, city_id, code, position, name, status, version)
       VALUES ($1, $2, 'CONTRACT', 99, $3, 'ENABLED', $4)`,
      [id, CITY, JSON.stringify({ uk: 'Причина', en: 'Contract reason' }), version],
    );
  };
/** Those that earlier interactions added have none. */
async function withoutAddedCategories(): Promise<void> {
  await wasRead(NOW)();
  await h.rows(`DELETE FROM routing_rule WHERE category_id IN
    (SELECT id FROM category WHERE code LIKE 'contract%')`);
  await h.rows(`DELETE FROM category WHERE code LIKE 'contract%'`);
}

/** A city that is no longer published, beside the one that has a whole catalog. */
async function withPastParts(parameters: unknown): Promise<void> {
  const { cityId, hidden, deleted, unit } = parameters as Record<string, string>;
  const name = JSON.stringify({ uk: 'Назва', en: 'Name' });
  await h.rows('INSERT INTO city (id, published, synced_at) VALUES ($1, false, $2)', [cityId, NOW]);
  await h.rows('INSERT INTO district (id, city_id, name, active) VALUES ($1, $2, $3, false)', [
    ...[hidden, cityId, name],
  ]);
  await h.rows(
    `INSERT INTO department (id, city_id, code, position, name, status, deleted_at)
     VALUES ($1, $2, 'contract', 1, $3, 'DISABLED', $4)`,
    [deleted, cityId, name, NOW],
  );
  await h.rows(
    `INSERT INTO unit (id, department_id, district_id, overdue_threshold_percent)
     VALUES ($1, $2, $3, 35)`,
    [unit, deleted, hidden],
  );
}

/** Written as a run of the synchronisation writes it, so a 404 is not the answer of an empty city. */
async function withPreparedCity(parameters: unknown): Promise<void> {
  const { cityId } = parameters as { cityId: string };
  await wasRead(NOW)();
  const name = { uk: 'Район', en: 'District' };
  const districts = [{ id: 'd0000000-0000-4000-8000-0000000000f4', name }];
  await service.lock.exclusively((writer) =>
    writer.applyPreparedCity({ id: cityId, districts }, NOW),
  );
  const [stored] = await h.rows<{ units: number }>(
    `SELECT count(*)::int AS units FROM unit u JOIN district d ON d.id = u.district_id
     JOIN city c ON c.id = d.city_id WHERE c.id = $1 AND c.awaits_opening AND NOT c.published`,
    [cityId],
  );
  if (stored?.units !== 5) throw new Error('The city was not prepared');
}

test.each([
  ['api-gateway', TOKENS.gateway],
  ['identity-service', TOKENS.identity],
  ['media-service', TOKENS.media],
  ['complaint-service', TOKENS.complaint],
  ['analytics-service', TOKENS.analytics],
  ['notification-service', TOKENS.notification],
])('catalog-service honours the %s contract', { timeout: 60_000 }, async (consumer, token) => {
  const file = `../../../../pacts/${consumer}-catalog-service.json`;
  await new Verifier({
    provider: 'catalog-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    // The contract holds an example credential: the real one is set here.
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = token;
      if (req.headers[ASSERTION_HEADER]) {
        const actor = staffActor();
        const signed = signAssertion(actor, 'catalog-service', keys.privateKey, systemClock);
        req.headers[ASSERTION_HEADER] = signed;
      }
      next();
    },
    stateHandlers: {
      'the city has a catalog': wasRead(NOW),
      'only a hidden district and a deleted department': withPastParts,
      'the city has a catalog and a category': async (parameters) => {
        await wasRead(NOW)();
        await withCategoryId((parameters as { id: string }).id);
      },
      'a category was added': withAdminCategory(1, () => null),
      'a category was changed': withAdminCategory(2, () => null),
      'a category was disabled long ago': withAdminCategory(1, () => ago(3_600_000)),
      'a category was disabled just now': withAdminCategory(1, () => ago(0)),
      'a department was added': withAdminDepartment(1),
      'a department was changed': withAdminDepartment(2),
      'a category has a department': withAdminDepartment(1, 'category'),
      'a route leads to a department': withAdminDepartment(1, 'route'),
      'a category has a route': withAdminRoute,
      // Its unit is made anew each time, so it has the initial threshold.
      'a unit has a threshold of 20%': withAdminRoute,
      'every category has its routes': withoutAddedCategories,
      'the city has its first settings': withFirstSettings,
      'a reason was added': withAdminReason(1),
      'a reason was changed': withAdminReason(2),
      'a reason is the only enabled one': withAdminReason(1, true),
      'the city has a map and is not open': withPreparedCity,
      'the city does not exist': wasRead(NOW),
      'the catalog is not ready': wasRead(null),
    },
    logLevel: 'warn',
  }).verifyProvider();
});
