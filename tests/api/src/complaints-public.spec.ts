import { randomUUID } from 'node:crypto';
import { url } from '../stack/env.ts';
import { closeAs, MARKER, objectNo, reject, submitted } from './fixtures/complaints.ts';
import { accountId } from './fixtures/media.ts';
import { activeStaff, CITY_A, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('AC-29 AC-NFR-02 PRV-01, HIS-01: everybody gets the same public answers', async ({ root }) => {
  const [{ visitor: author }, { visitor: neighbour }, guest] = await Promise.all([
    signedInResident(),
    signedInResident(),
    Visitor.open(),
  ]);
  const object = await objectNo(2);
  const { id, number } = await submitted(author, { objectId: object.id });
  const paths = [`/objects/${object.id}/complaints`, `/complaints/${id}`];
  const broken = { cookie: '__Host-msrp_resident=broken; __Host-msrp_staff=broken' };
  for (const [path, schema] of [
    [paths[0], 'ComplaintHistoryPage'],
    [paths[1], 'PublicComplaint'],
  ] as const) {
    const texts = [];
    for (const visitor of [guest, neighbour, author, root]) {
      texts.push(await (await visitor.get(path ?? '', 200)).text());
    }
    texts.push(await (await guest.call('GET', path ?? '', undefined, 200, broken)).text());
    expect(new Set(texts).size, path).toBe(1);
    const text = texts[0] ?? '';
    expect(text).toContain(id);
    expectSchema(schema, JSON.parse(text));
    const hidden = [MARKER, `${number}`, await accountId(author, 'resident'), 'http'];
    for (const value of hidden) expect(text.includes(value), path).toBe(false);
    expect(text).not.toMatch(/unit|due|author|number/i);
  }
});

test('AC-32 HIS-02, HIS-03: closed ones first, and rejected ones not at all', async ({ root }) => {
  test.setTimeout(180_000);
  const [{ visitor }, { visitor: executor }] = await Promise.all([
    signedInResident(),
    activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A }),
  ]);
  const { id: objectId } = await objectNo(3);
  const ids: string[] = [];
  for (let count = 0; count < 5; count++) ids.push((await submitted(visitor, { objectId })).id);
  const [one = '', two = '', three = '', four = '', five = ''] = ids;
  await closeAs(executor, two);
  await closeAs(executor, one);
  await reject(four);
  const read = async (query: string) =>
    expectSchema(
      'ComplaintHistoryPage',
      await (await visitor.get(`/objects/${objectId}/complaints${query}`, 200)).json(),
    );
  const expected = [one, two, five, three];
  expect((await read('')).items.map(({ id }) => id)).toEqual(expected);
  const first = await read('?limit=2');
  const second = await read(`?limit=2&cursor=${first.nextCursor}`);
  expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(expected);
  expect(second.nextCursor).toBeNull();
});

test('AC-40 CMP-06: joining and leaving through the gateway', async () => {
  const [{ visitor: author }, { visitor }] = await Promise.all([
    signedInResident(),
    signedInResident(),
  ]);
  const { id } = await submitted(author);
  const path = `/complaints/${id}/subscription`;
  const relation = async (person: Visitor) =>
    expectSchema('ComplaintSubscription', await (await person.get(path, 200)).json());
  await visitor.call('PUT', path, undefined, 204);
  expect(await relation(visitor)).toEqual({ own: false, subscribed: true });
  await author.call('PUT', path, undefined, 409);
  expect(await relation(author)).toEqual({ own: true, subscribed: false });
  await visitor.call('PUT', `/complaints/${randomUUID()}/subscription`, undefined, 404);
  await visitor.call('DELETE', path, undefined, 204);
  expect(await relation(visitor)).toEqual({ own: false, subscribed: false });
});

test('AC-42 CMP-11, D-07: the limits of a city are public', async ({ request }) => {
  const read = (cityId: string) => request.get(`${url('gateway')}/api/v1/cities/${cityId}/limits`);
  const limits = await read(CITY_A);
  expect(limits.status()).toBe(200);
  expect(expectSchema('CityLimits', await limits.json())).toEqual({
    ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
    complaintsPerDay: 10,
  });
  expect((await read(randomUUID())).status()).toBe(404);
});
