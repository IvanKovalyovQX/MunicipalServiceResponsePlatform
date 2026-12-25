import { complaintRows, eventsOf, submitted } from './fixtures/complaints.ts';
import {
  authors,
  card,
  done,
  inCatalog,
  member,
  note,
  placeOf,
  send,
  stored,
  unitNamed,
  UNKNOWN,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { expectSchema } from './openapi.ts';

test('AC-24 LIF-02, D-03: a complaint without a route waits apart and is sent on', async ({
  root,
}) => {
  const unit = await unitNamed('Road');
  const [ex1, pa, controller, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'PORTAL_ADMIN'),
    member(root, 'CONTROLLER'),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const place = await placeOf(unit);
  const { rows: routes } = await inCatalog((catalog) =>
    catalog.query('DELETE FROM routing_rule WHERE unit_id = $1 RETURNING *', [unit.id]),
  );
  let isRestored = false;
  const restore = () =>
    inCatalog(async (catalog) => {
      if (isRestored) return;
      await catalog.query(
        `INSERT INTO routing_rule
         SELECT * FROM jsonb_populate_recordset(NULL::routing_rule, $1::jsonb)`,
        [JSON.stringify(routes)],
      );
      isRestored = true;
    });
  try {
    const { id } = await submitted(author, place);
    const unrouted = async () => {
      const answer = await pa.visitor.get('/staff/complaints?unrouted=true&limit=100', 200);
      return expectSchema('StaffComplaintPage', await answer.json()).items.map((it) => it.id);
    };
    expect(await unrouted()).toContain(id);
    // AC-03 T-8: for an executor it is the same as one that does not exist.
    const bodies = async (complaintId: string) => {
      const read = await ex1.visitor.get(`/staff/complaints/${complaintId}`, 404);
      const taken = await send(ex1, complaintId, 'take', { version: 1 }, 404);
      return Promise.all(
        [read, taken].map(async (answer) => ({
          ...((await answer.json()) as object),
          correlationId: null,
        })),
      );
    };
    expect(await bodies(id)).toEqual(await bodies(UNKNOWN));
    // AC-02
    await send(controller, id, 'take', { version: 1 }, 403);
    const before = await stored(id);
    const wish = {
      ...{ categoryId: place.categoryId, districtId: unit.districtId, comment: note('Send on') },
    };
    const refused = await send(pa, id, 'transfer', { version: 1, ...wish }, 409);
    expect(await refused.json()).toMatchObject({
      ...{ code: 'CONFLICT', errors: [{ field: 'districtId', reason: 'NO_DEPARTMENT' }] },
    });
    expect(await stored(id)).toEqual(before);
    await restore();
    await done(pa, id, 'transfer', wish);
    expect(await unrouted()).not.toContain(id);
    expect(await card(ex1, id)).toMatchObject({
      ...{ status: 'OPEN', unit: { id: unit.id }, districtId: unit.districtId },
      category: { id: place.categoryId },
    });
    const sent = async () =>
      (await eventsOf(id)).filter(({ type }) => type === 'complaint.transferred.v1').length;
    await expect.poll(sent, { timeout: 15_000 }).toBe(1);
    expect(
      await complaintRows('SELECT version FROM complaint WHERE id = $1 AND unit_id = $2', [
        id,
        unit.id,
      ]),
    ).toEqual([{ version: 2 }]);
  } finally {
    await restore();
  }
});
