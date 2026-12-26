import type { CityLimits, CitySettings, MediaKind } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import {
  categoryIn,
  complaintRows,
  contentOf,
  photoInCity,
  send as submit,
  submitted,
} from './fixtures/complaints.ts';
import {
  base,
  itemOf,
  photoBytes,
  requestUpload,
  sendForm,
  videoBytes,
  type Side,
} from './fixtures/media.ts';
import { ownPage, reopened, resolved } from './fixtures/moderation.ts';
import { ownCity, unitCount, type OwnCity } from './fixtures/own-city.ts';
import { rootVisitor, unitsOf } from './fixtures/people.ts';
import {
  authors,
  done,
  evidence,
  member,
  send,
  stored,
  versionOf,
  type Member,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

const INITIAL: CitySettings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
const MB = 1_048_576;
const HOUR = 3_600_000;
const ROADS = 'Road surfacing';

let city: OwnCity;
let admin: Visitor;
let executor: Member;

test.beforeAll(async () => {
  [city, admin] = await Promise.all([ownCity(), rootVisitor('adminPanel')]);
  await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
  // Those that get "Road surfacing", in both districts.
  const units = (await unitsOf(city.id)).filter(({ name }) => name.en.startsWith('Road service'));
  expect(units).toHaveLength(2);
  executor = await member(admin, 'EXECUTOR', { cityId: city.id, units });
});
// A test that failed leaves no limit for the next one.
test.beforeEach(() => saved(INITIAL));
test.afterAll(() => city.close());

const path = () => `/admin/cities/${city.id}/settings`;
const settings = async () =>
  expectSchema('CitySettings', await (await admin.get(path(), 200)).json());
/** Nothing below waits for the change. */
async function saved(over: Partial<CitySettings>): Promise<void> {
  const seen = await settings();
  const wanted = { ...seen, ...over };
  expect(await (await admin.call('PUT', path(), { seen, wanted }, 200)).json()).toEqual(wanted);
}
async function twoAuthors(): Promise<[Visitor, Visitor]> {
  const [r1, r2] = await authors(2);
  if (!r1 || !r2) throw new Error('No residents');
  return [r1, r2];
}
/** What a resident sends about "Road surfacing". A new photo is made when none is given. */
async function content(author: Visitor, mediaIds?: string[]) {
  const files = mediaIds ?? [await photoInCity(author, city.id, await photo('png', 80, 60))];
  const objectId = city.places[0]?.objectId ?? '';
  return contentOf(author, {
    ...{ objectId, mediaIds: files, categoryId: await categoryIn(author, city.id, ROADS) },
  });
}
const report = async (author: Visitor, mediaIds?: string[]) =>
  (await submitted(author, await content(author, mediaIds))).id;
/** An upload that is completed. A submission does not wait for its processing. */
async function uploaded(author: Visitor, kind: MediaKind, bytes: Buffer): Promise<string> {
  const ticket = await requestUpload(author, 'resident', kind, bytes.length, city.id);
  expect(await sendForm(ticket, bytes)).toBe(204);
  await author.post(`/media/${ticket.id}/complete`, {}, 200);
  return ticket.id;
}
const photos = async (author: Visitor, count: number) => {
  const bytes = await photoBytes();
  return Promise.all(Array.from({ length: count }, () => uploaded(author, 'PHOTO', bytes)));
};
const limits = async (visitor: Visitor) =>
  visitor.json<CityLimits>(visitor.get(`/cities/${city.id}/limits`, 200));

/** Hours from the last recorded action to the deadline, and from the closing to its window's end. */
async function timesOf(id: string) {
  const [row] = await complaintRows<{
    created: Date;
    last: Date;
    due: Date;
    closed: Date;
    end: Date;
  }>(
    `SELECT created_at AS created, due_at AS due, closed_at AS closed, reopen_until AS "end",
       (SELECT max(created_at) FROM complaint_log WHERE complaint_id = c.id) AS last
     FROM complaint c WHERE id = $1`,
    [id],
  );
  if (!row) throw new Error('No such complaint');
  const hours = (from: Date | null, to: Date | null) =>
    from && to && (to.getTime() - from.getTime()) / HOUR;
  return {
    dueAfterSubmission: hours(row.created, row.due),
    dueAfterLastAction: hours(row.last, row.due),
    window: hours(row.closed, row.end),
  };
}

test('stage1-admin-settings AC-01 AC-05 AC-06 SLA-05 LIF-09: new times apply to what happens after the save', async () => {
  test.setTimeout(180_000);
  await admin.get(`/cities/${city.id}/settings`, 404);
  const portalAdmin = await member(admin, 'PORTAL_ADMIN', { cityId: city.id });
  const [r1, r2] = await twoAuthors();
  const n0 = await report(r2);
  const [w1, w2, c1, c2] = [await report(r1), await report(r1), await report(r1), await report(r1)];
  await resolved(executor, w2);
  await resolved(executor, c1);
  expect((await timesOf(n0)).dueAfterSubmission).toBe(336);
  expect((await timesOf(c1)).window).toBe(168);

  await saved({ resolutionHours: 720, reopenWindowHours: 720 });
  const n = await report(r2);
  await done(portalAdmin, w1, 'transfer', {
    categoryId: await categoryIn(r1, city.id, 'Repair works'),
    ...{ districtId: city.places[0]?.districtId, comment: 'For the repair service' },
  });
  await reopened(r1, w2);
  await resolved(executor, c2);
  expect((await timesOf(n)).dueAfterSubmission).toBe(720);
  expect((await timesOf(w1)).dueAfterSubmission).toBe(336);
  expect((await timesOf(w2)).dueAfterLastAction).toBe(720);
  expect((await timesOf(n0)).dueAfterSubmission).toBe(336);
  expect((await timesOf(c2)).window).toBe(720);
  expect((await timesOf(c1)).window).toBe(168);
  // As the author is told.
  for (const [id, hours] of [
    [c1, 168],
    [c2, 720],
  ] as const) {
    const { reopenUntil, closedAt } = await ownPage(r1, id);
    expect(Date.parse(reopenUntil ?? '') - Date.parse(closedAt ?? '')).toBe(hours * HOUR);
  }
});

test('stage1-admin-settings AC-07 CMP-10 CMP-03 LIF-05: new numbers count for the next submission and closing', async () => {
  test.setTimeout(180_000);
  const [r1, r2] = await twoAuthors();
  const three = await report(r2, await photos(r2, 3));
  const z = await report(r2);
  await done(executor, z, 'take');
  const proof = [await evidence(executor), await evidence(executor), await evidence(executor)];
  await report(r1);
  await report(r1);

  await saved({ complaintsPerDay: 2 });
  const third = await content(r1);
  const refused = await submit(r1, third);
  expect(refused.status()).toBe(429);
  expect(await refused.json()).toMatchObject({ code: 'DAILY_LIMIT_REACHED' });
  await saved({ complaintsPerDay: 3 });
  await submitted(r1, third);

  await saved({ maxPhotos: 2, maxVideos: 2 });
  expect(await limits(r2)).toMatchObject({ maxPhotos: 2, maxVideos: 2 });
  const EXCEEDED = { code: 'MEDIA_LIMIT_EXCEEDED' };
  const files = await photos(r2, 3);
  const tooMany = await submit(r2, await content(r2, files));
  expect([tooMany.status(), await tooMany.json()]).toMatchObject([422, EXCEEDED]);
  const film = await videoBytes();
  const videos = [await uploaded(r2, 'VIDEO', film), await uploaded(r2, 'VIDEO', film)];
  await report(r2, [...files.slice(0, 2), ...videos]);

  const before = await stored(z);
  const close = { version: await versionOf(z), evidenceMediaIds: proof };
  const notClosed = await send(executor, z, 'close', close, 422);
  expect(await notClosed.json()).toMatchObject(EXCEEDED);
  expect(await stored(z)).toEqual(before);
  await done(executor, z, 'close', { evidenceMediaIds: proof.slice(0, 2) });
  expect((await ownPage(r2, three)).files).toHaveLength(3);
});

test('stage1-admin-settings AC-08 CMP-03 LIF-05: new sizes count for the next upload', async () => {
  test.setTimeout(120_000);
  const [, r2] = await twoAuthors();
  const ask = (who: Visitor, side: Side, kind: MediaKind, size: number) =>
    who.post(`${base(side)}/uploads`, {
      ...{ kind, size, ...(side === 'resident' && { cityId: city.id }) },
    });
  const people = [
    [r2, 'resident'],
    [executor.visitor, 'staff'],
  ] as const;
  // Real picture data, and the rest is filled up.
  const picture = await photoBytes();
  const large = Buffer.concat([picture, Buffer.alloc(3_000_000 - picture.length)]);
  const earlier = await requestUpload(r2, 'resident', 'PHOTO', large.length, city.id);
  const over: [MediaKind, number][] = [
    ['PHOTO', MB + 1],
    ['VIDEO', 2 * MB + 1],
  ];
  for (const [who, side] of people) {
    for (const [kind, size] of over) expect((await ask(who, side, kind, size)).status()).toBe(201);
  }

  await saved({ maxPhotoBytes: MB, maxVideoBytes: 2 * MB });
  for (const [who, side] of people) {
    for (const [kind, size] of over) {
      const refused = await ask(who, side, kind, size);
      expect(refused.status(), `${side} ${kind}`).toBe(422);
      expect(await refused.json()).toMatchObject({
        ...{ code: 'MEDIA_LIMIT_EXCEEDED', errors: [{ field: 'size', reason: 'INVALID' }] },
      });
    }
    expect((await ask(who, side, 'PHOTO', MB)).status()).toBe(201);
  }
  expect(await limits(r2)).toMatchObject({ maxPhotoBytes: MB, maxVideoBytes: 2 * MB });
  expect(await sendForm(earlier, large)).toBe(204);
  await r2.post(`/media/${earlier.id}/complete`, {}, 200);
  await expect
    .poll(async () => (await itemOf(r2, 'resident', earlier.id)).status, { timeout: 60_000 })
    .toBe('READY');
  await report(r2, [earlier.id]);

  await saved({ maxPhotoBytes: 20 * MB });
  expect((await ask(r2, 'resident', 'PHOTO', 15_000_000)).status()).toBe(201);
});
