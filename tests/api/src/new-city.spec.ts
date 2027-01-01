import type { AdminCity, City, CreateCity } from '@msrp/contracts';
import { PORTS } from '../stack/env.ts';
import { inGeo, requests } from './fixtures/map-update.ts';
import { accountId } from './fixtures/media.ts';
import {
  addedCity,
  changed,
  cityLog,
  cityNow,
  linkTo,
  mark,
  newRelation,
  refused,
  sendChange,
  sendNew,
  wanted,
} from './fixtures/new-city.ts';
import { askAllCities } from './fixtures/own-city.ts';
import { CITY_A, CITY_B, listAll, rootVisitor, signedInResident } from './fixtures/people.ts';
import { member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** stage3-new-city. No update is started here, so other files can run at the same time. */
let admin: Visitor;
test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
});

const allCities = () => listAll<AdminCity>(admin, '/admin/cities');
const named = async (name: CreateCity['name']) =>
  (await allCities()).filter((it) => it.name.uk === name.uk || it.name.en === name.en);
/** Rows about cities with this name, whatever their city. */
const logged = ({ uk }: CreateCity['name']) =>
  inGeo(`SELECT 1 FROM geo_audit_log WHERE new_value->'name'->>'uk' = $1`, [uk]);

test('stage3-new-city AC-01 (through the gateway) ADM-01 ROLE-02 D-04: only a platform admin adds a city or changes its source', async () => {
  const city = await addedCity(admin);
  const log = await cityLog(city.id);
  const body = wanted(newRelation());
  const { version, name, timezone, enabled } = city;
  const source = { boundary: String(newRelation()), districtLevel: 9 };
  const change = { version, name, timezone, enabled, source };
  const { visitor: resident } = await signedInResident();
  const staff = await Promise.all(
    (['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const).map((role) => member(admin, role)),
  );
  const untouched = async (who: string) => {
    expect(await named(body.name), who).toEqual([]);
    expect(await logged(body.name), who).toEqual([]);
    expect(await cityNow(admin, city.id), who).toEqual(city);
    expect(await cityLog(city.id), who).toEqual(log);
  };
  for (const [who, visitor, status] of [
    ['guest', await Visitor.open('adminPanel'), 401],
    ['resident', resident, 401],
    ...staff.map(({ visitor }) => ['staff', visitor, 403] as const),
  ] as const) {
    await sendNew(visitor, body, status);
    await visitor.call('PUT', `/admin/cities/${city.id}`, change, status);
    await untouched(who);
  }
  const noHeader = { 'x-msrp-csrf': '' };
  await admin.call('POST', '/admin/cities', body, 403, noHeader);
  await admin.call('PUT', `/admin/cities/${city.id}`, change, 403, noHeader);
  await untouched('without the header');

  // The same requests were right.
  await sendNew(admin, body, 201);
  const answer = await admin.call('PUT', `/admin/cities/${city.id}`, change, 200);
  expect(await answer.json()).toMatchObject({
    source: { relationId: Number(source.boundary), districtLevel: 9 },
  });
});

test('stage3-new-city AC-02 ADM-01 ADM-10 D-02 D-09: an added city waits to be opened', async () => {
  const relation = newRelation();
  const body = wanted(relation);
  const answer = await sendNew(admin, body, 201);
  expect(answer.headers()['cache-control']).toBe('no-store');
  const city = expectSchema('AdminCity', await answer.json());
  const { name, timezone, defaultLanguage } = body;
  const source = { relationId: relation, districtLevel: 10 };
  expect(city).toEqual({
    ...{ id: city.id, name, timezone, defaultLanguage, source, version: 1 },
    ...{ enabled: false, awaitsOpening: true, hasMap: false },
  });
  expect(await cityNow(admin, city.id)).toEqual(city);

  const internal = (await (await askAllCities()).json()) as { items: { id: string }[] };
  expect(internal.items.find(({ id }) => id === city.id)).toMatchObject({
    ...{ enabled: false, published: false },
  });
  const guest = await Visitor.open();
  expect((await listAll<City>(guest, '/cities')).map(({ id }) => id)).not.toContain(city.id);
  await guest.get(`/cities/${city.id}/districts`, 404);
  expect(await cityLog(city.id)).toEqual([
    {
      ...{ actor_id: await accountId(admin, 'staff'), action: 'created', old_value: null },
      new_value: { name, timezone, defaultLanguage, enabled: false, source },
    },
  ]);

  for (const id of [CITY_A, CITY_B]) {
    expect(await cityNow(admin, id)).toMatchObject({ awaitsOpening: false, enabled: true });
  }
  // G-3: nobody opens it past the rules, not even by hand.
  await expect(inGeo(`UPDATE city SET status = 'ACTIVE' WHERE id = $1`, [city.id])).rejects.toThrow(
    'city_awaits_opening',
  );
  expect(await cityNow(admin, city.id)).toEqual(city);
});

test('stage3-new-city AC-03 (no request to the map source) ADM-01 D-03: wrong input saves nothing', async () => {
  const accepted = [newRelation(), newRelation()] as const;
  const right = wanted(newRelation());
  const { name } = right;
  const boundary = (text: string) => ({ source: { ...right.source, boundary: text } });
  const own = `http://127.0.0.1:${PORTS.overpass}/relation/5`;
  const [B, L] = ['source.boundary', 'source.districtLevel'];
  for (const [over, errors] of [
    [boundary(''), [[B, 'REQUIRED']]],
    ...[
      ...['0', '1234567890', 'abc', 'https://www.openstreetmap.org/way/5', own],
      'https://evil.example/relation/5',
      'https://openstreetmap.org.evil.example/relation/5',
    ].map((text) => [boundary(text), [[B, 'INVALID']]] as const),
    [{ source: { boundary: right.source.boundary } }, [[L, 'REQUIRED']]],
    ...[0, 12, '10'].map(
      (level) => [{ source: { ...right.source, districtLevel: level } }, [[L, 'INVALID']]] as const,
    ),
    [{ name: { ...name, uk: 'М' } }, [['name.uk', 'TOO_SHORT']]],
    [{ name: { ...name, en: 'x'.repeat(81) } }, [['name.en', 'TOO_LONG']]],
    [{ timezone: undefined }, [['timezone', 'REQUIRED']]],
    [{ timezone: 'Mars/Base' }, [['timezone', 'INVALID']]],
    [{ defaultLanguage: 'de' }, [['defaultLanguage', 'INVALID']]],
    [
      { name: { uk: '', en: 'x' }, timezone: '', source: { boundary: 'abc', districtLevel: 0 } },
      [
        ...[['name.uk', 'REQUIRED'] as const, ['name.en', 'TOO_SHORT'] as const],
        ...[['timezone', undefined] as const, [B, 'INVALID'] as const, [L, 'INVALID'] as const],
      ],
    ],
  ] as const) {
    const sent = JSON.stringify(over);
    const answer = await sendNew(admin, { ...right, ...over }, 400);
    const problem = (await answer.json()) as { code: string; errors: object[] };
    expect(problem.code, sent).toBe('VALIDATION_FAILED');
    expect(problem.errors, sent).toHaveLength(errors.length);
    for (const [field, reason] of errors) {
      expect(problem.errors, sent).toContainEqual(
        expect.objectContaining({ field, ...(reason && { reason }) }),
      );
    }
  }
  expect(await named(name)).toEqual([]);
  expect(await logged(name)).toEqual([]);

  const [byNumber, byLink] = accepted;
  for (const [relation, text] of [
    [byNumber, String(byNumber)],
    [byLink, `openstreetmap.org/relation/${byLink}#map=11/50/30`],
  ] as const) {
    const answer = await sendNew(admin, wanted(relation, boundary(text)), 201);
    expect(await answer.json()).toMatchObject({ source: { relationId: relation } });
  }
  const seen = await requests();
  expect(seen.filter(({ path }) => path.includes('/relation/'))).toEqual([]);
  const typed = [5, ...accepted, Number(right.source.boundary.split('/').at(-1))];
  expect(seen.filter(({ relation }) => relation !== null && typed.includes(relation))).toEqual([]);
});

test('stage3-new-city AC-04 ADM-01 D-04: no two cities share a boundary or a name', async () => {
  const relation = newRelation();
  const [city, other] = [await addedCity(admin, relation), await addedCity(admin)];
  const again = { boundary: String(relation), districtLevel: 3 };
  const isRefused = async () => {
    const body = wanted(newRelation());
    const before = (await allCities()).length;
    for (const [over, field] of [
      [{ source: again }, 'source.boundary'],
      [{ name: { ...body.name, uk: city.name.uk.toUpperCase() } }, 'name.uk'],
    ] as const) {
      const answer = await sendNew(admin, { ...body, ...over }, 409);
      expect(await answer.json()).toMatchObject({
        ...{ code: 'CONFLICT', errors: [{ field, reason: 'REUSED' }] },
      });
    }
    expect(await named(body.name)).toEqual([]);
    expect((await allCities()).length).toBeGreaterThanOrEqual(before);
    await refused(admin, other.id, { source: again }, 'source.boundary', 'REUSED');
    const name = { ...other.name, uk: city.name.uk };
    await refused(admin, other.id, { name }, 'name.uk', 'REUSED');
  };
  await isRefused();
  // As after it was opened and disabled, which takes a map.
  await inGeo('INSERT INTO map_release (id, city_id, published_at) VALUES ($1, $1, now())', [
    city.id,
  ]);
  await changed(admin, city.id, { enabled: true });
  await changed(admin, city.id, { enabled: false });
  expect(await cityNow(admin, city.id)).toMatchObject({ enabled: false, awaitsOpening: false });
  await isRefused();
  await sendChange(admin, other.id, { source: { ...again, boundary: linkTo(newRelation()) } }, 200);

  const common = newRelation();
  const own = mark();
  const name = { uk: `Одне ${own}`, en: `One ${own}` };
  for (const pair of [
    [wanted(common), wanted(common)],
    [wanted(newRelation(), { name }), wanted(newRelation(), { name })],
  ]) {
    const answers = await Promise.all(pair.map((body) => sendNew(admin, body)));
    expect(answers.map((it) => it.status()).toSorted()).toEqual([201, 409]);
    const found = await Promise.all(pair.map((body) => named(body.name)));
    expect(new Set(found.flat().map(({ id }) => id)).size).toBe(1);
  }
});
