import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, K, O1, problem, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  h.catalog.settings.complaintsPerDay = 1000;
  service = await h.instance();
});
afterAll(() => h.end());

const r1 = resident();

test('AC-01 LIF-01, LIF-10, SLA-01: what is saved with a complaint', async () => {
  const photo = await h.photo(r1);
  const { status, body } = await service.submit(r1, content([photo]));
  expect(status).toBe(201);
  expect(body.number).toBeGreaterThanOrEqual(100_001);
  const [row] = await h.rows<Record<string, Date>>('SELECT * FROM complaint WHERE id = $1', [
    body.id,
  ]);
  expect(row).toMatchObject({
    ...{ status: 'OPEN', moderation_status: 'PENDING', is_priority: false },
    ...{ author_id: r1.accountId, number: body.number },
  });
  const [due, created] = [row?.due_at, row?.created_at].map((time) => time?.getTime() ?? 0);
  expect((due ?? 0) - (created ?? 0)).toBe(336 * 3_600_000);
  const log = await h.rows('SELECT * FROM complaint_log WHERE complaint_id = $1', [body.id]);
  expect(log).toMatchObject([
    { action: 'submit', actor_type: 'RESIDENT', actor_id: null, from_status: null },
  ]);
  expect(await h.mediaRow(photo)).toMatchObject({
    ...{ complaint_id: body.id, purpose: 'REPORT', expires_at: null },
  });
  expect(h.catalog.lastToken).toBe('catalog-complaint-token');
});

test.each([
  ['10 characters', 'a'.repeat(10)],
  ['2000 characters', 'b'.repeat(2000)],
  ['spaces around them', `  ${'c'.repeat(10)}\n `],
  ['10 emoji', '💡'.repeat(10)],
  ['2000 emoji', '💡'.repeat(2000)],
])('AC-02 CMP-02: a description of %s is stored trimmed', async (_name, description) => {
  const id = await service.submitted(r1, content([await h.photo(r1)], { description }));
  const [row] = await h.rows('SELECT description FROM complaint WHERE id = $1', [id]);
  expect(row).toEqual({ description: description.trim() });
});

const photo = randomUUID();
const many = (count: number) => Array.from({ length: count }, () => randomUUID());
test.each<[string, object, string, string]>([
  ['9 characters', { description: 'a'.repeat(9) }, 'description', 'TOO_SHORT'],
  ['9 and spaces', { description: ` ${'a'.repeat(9)}  ` }, 'description', 'TOO_SHORT'],
  ['only spaces', { description: ' '.repeat(40) }, 'description', 'TOO_SHORT'],
  ['2001 characters', { description: 'a'.repeat(2001) }, 'description', 'TOO_LONG'],
  ['a zero character', { description: 'a zero \0 character' }, 'description', 'INVALID'],
  ['half a character', { description: 'half a \ud800 character' }, 'description', 'INVALID'],
  ['a number as text', { description: 1234567890 }, 'description', 'INVALID'],
  ['no description', { description: undefined }, 'description', 'REQUIRED'],
  ['no files', { mediaIds: undefined }, 'mediaIds', 'REQUIRED'],
  ['an empty list', { mediaIds: [] }, 'mediaIds', 'REQUIRED'],
  ['31 files', { mediaIds: many(31) }, 'mediaIds', 'INVALID'],
  ['one file twice', { mediaIds: [photo, photo.toUpperCase()] }, 'mediaIds', 'INVALID'],
  ['a malformed file', { mediaIds: ['abc'] }, 'mediaIds', 'INVALID'],
  ['no category', { categoryId: undefined }, 'categoryId', 'REQUIRED'],
  ['a malformed object', { objectId: 'abc' }, 'objectId', 'INVALID'],
])('AC-02 CMP-02, CMP-03: %s is refused', async (_name, over, field, reason) => {
  const before = await h.state();
  const calls = h.geo.calls.length;
  const { status, body } = await service.submit(r1, { ...content([photo]), ...over });
  expect([status, problem({ status, body, retryAfter: null }).code]).toEqual([
    400,
    'VALIDATION_FAILED',
  ]);
  expect(body).toMatchObject({ errors: [{ field, reason }] });
  expect(await h.state()).toEqual(before);
  expect(h.geo.calls).toHaveLength(calls);
});

test('AC-03 CMP-09, ROLE-02: an extra field and a bad key are refused, not ignored', async () => {
  const own = await h.photo(r1);
  const before = await h.state(own);
  const extras = {
    ...{ authorId: randomUUID(), cityId: randomUUID(), districtId: randomUUID() },
    ...{ unitId: randomUUID(), status: 'CLOSED', number: 1 },
  };
  for (const [name, value] of Object.entries(extras)) {
    expect((await service.submit(r1, { ...content([own]), [name]: value })).status, name).toBe(400);
  }
  for (const key of ['abc', `${randomUUID()}, ${randomUUID()}`, '']) {
    const reply = await service.submit(r1, content([own]), key);
    expect(reply.status, key).toBe(400);
    expect(problem(reply).errors?.[0]?.field).toBe('Idempotency-Key');
  }
  for (const body of [[], 'text', null, 1]) {
    expect((await service.submit(r1, body)).status).toBe(400);
  }
  const missing = await service.as(r1, 'POST', '/complaints', { body: content([own]) });
  expect(missing.status).toBe(400);
  expect(await h.state(own)).toEqual(before);
});

test('IDs in upper case are the same IDs', async () => {
  const own = await h.photo(r1);
  const upper = { objectId: O1.toUpperCase(), categoryId: K.toUpperCase() };
  const id = await service.submitted(r1, content([own.toUpperCase()], upper));
  expect((await h.filesOf(id)).map(({ media_id }) => media_id)).toEqual([own]);
  expect((await service.history(O1)).body.items[0]?.id).toBe(id);
});
