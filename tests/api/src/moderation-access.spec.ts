import { CITY_A, CITY_B, listAll } from './fixtures/people.ts';
import { choices, decidable, decide, refusalOf } from './fixtures/moderation.ts';
import { authors, member, stored, UNKNOWN, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('stage1-moderation AC-01 ROLE-02 D-06: only the portal admin of the city decides', async ({
  root,
}) => {
  test.setTimeout(180_000);
  const road = await unitNamed('Road');
  const [ex1, co, pa, paB, [author], guest] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'CONTROLLER'),
    member(root, 'PORTAL_ADMIN'),
    member(root, 'PORTAL_ADMIN', { cityId: CITY_B }),
    authors(1),
    Visitor.open('servicePortal'),
  ]);
  if (!author) throw new Error('No resident');
  const { id, photos } = await decidable(author, road);
  const body = { text: 'SHOW', files: choices(photos) };
  const before = await stored(id);
  const refused = [
    [guest, 401, 'UNAUTHENTICATED'],
    [author, 401, 'UNAUTHENTICATED'],
    [ex1.visitor, 403, 'FORBIDDEN'],
    [co.visitor, 403, 'FORBIDDEN'],
    [root, 403, 'FORBIDDEN'],
  ] as const;
  for (const [visitor, status, code] of refused) {
    expect(await (await visitor.get('/staff/moderation', status)).json()).toMatchObject({ code });
    for (const wish of [body, {}]) {
      const answer = await decide({ visitor }, id, wish, status);
      expect(await answer.json()).toMatchObject({ code });
    }
  }
  const real = await refusalOf(await decide(paB, id, body, 404));
  const invented = await refusalOf(await decide(paB, UNKNOWN, body, 404));
  expect(real).toEqual(invented);
  for (const [header, value] of [
    ['x-msrp-csrf', ''],
    ['origin', 'https://evil.example'],
  ] as const) {
    const path = `/staff/complaints/${id}/moderation`;
    const wish = { moderationVersion: 0, ...body };
    const answer = await pa.visitor.call('POST', path, wish, 403, { [header]: value });
    expect(await answer.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  }
  expect(await stored(id)).toEqual(before);

  const idsFor = async (visitor: Visitor) =>
    (await listAll<{ id: string }>(visitor, '/staff/moderation')).map((it) => it.id);
  expect(await idsFor(paB.visitor)).not.toContain(id);
  expect(await idsFor(pa.visitor)).toContain(id);
  const response = await pa.visitor.get('/staff/moderation?limit=5', 200);
  expect(response.headers()['cache-control']).toBe('no-store');
  expectSchema('ModerationPage', await response.json());
  await pa.visitor.get(`/staff/moderation?cityId=${CITY_A}`, 400);
  await decide(pa, id, body, 200);
});
