import type { ComplaintHistoryPage, SimilarComplaintPage } from '@msrp/contracts';
import { MARKER, TEXT } from './fixtures/complaints.ts';
import { listAll } from './fixtures/people.ts';
import { choices, decidable, decided, publicPage } from './fixtures/moderation.ts';
import { authors, member, placeOf, stored, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('stage1-moderation AC-04 PRV-02 PRV-04: what is shown is public at once', async ({ root }) => {
  test.setTimeout(180_000);
  const road = await unitNamed('Road');
  const [pa, [author, neighbour], guest, place] = await Promise.all([
    member(root, 'PORTAL_ADMIN'),
    authors(2),
    Visitor.open(),
    placeOf(road, 3),
  ]);
  if (!author || !neighbour) throw new Error('No residents');
  const { id, photos } = await decidable(author, road, place);
  const similarPath = `/me/similar-complaints?objectId=${place.objectId}&categoryId=${place.categoryId}`;
  const lists = async () => {
    const history = await guest.json<ComplaintHistoryPage>(
      guest.get(`/objects/${place.objectId}/complaints`, 200),
    );
    const similar = await neighbour.json<SimilarComplaintPage>(neighbour.get(similarPath, 200));
    return [history.items, similar.items].map((items) => items.find((it) => it.id === id));
  };
  const waiting = await publicPage(guest, id);
  expect([waiting.files, waiting.description]).toEqual([[], undefined]);
  expect(JSON.stringify(await lists())).not.toContain(MARKER);

  const [before] = await stored(id);
  const answer = await decided(pa, id, { text: 'SHOW', files: choices(photos) });
  expect(answer).toEqual({ id, moderationVersion: 1 });
  const page = await publicPage(guest, id);
  expect(page.description).toBe(TEXT);
  expect(page).not.toHaveProperty('notShown');
  expect(page.files.map(({ file }) => file?.url ?? '')).toEqual(
    photos.map((photo): unknown => expect.stringContaining(photo)),
  );
  for (const { file, preview } of page.files) {
    for (const link of [file, preview]) {
      const response = await fetch(link?.url ?? '');
      expect([response.status, (await response.arrayBuffer()).byteLength > 100]).toEqual([
        200,
        true,
      ]);
    }
  }
  for (const item of await lists()) expect(item?.description).toBe(TEXT);
  const left = await listAll<{ id: string }>(pa.visitor, '/staff/moderation');
  expect(left.map((it) => it.id)).not.toContain(id);

  const [after] = await stored(id);
  type Row = Record<string, unknown>;
  const { moderation_status, moderation_version, ...rest } = after?.complaint as Row;
  expect(moderation_version).toBe(1);
  expect(moderation_status).not.toBe('PENDING');
  expect(before?.complaint).toEqual({
    ...{ ...rest, moderation_status: 'PENDING', moderation_version: 0 },
  });
  expect(after?.events).toBe(before?.events);
});
