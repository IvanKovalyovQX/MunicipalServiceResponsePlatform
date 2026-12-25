import { afterAll, beforeAll, expect, test } from 'vitest';
import type { StaffAction } from '../../../../src/domain/staff-access.ts';
import {
  DISTRICT,
  Harness,
  KE,
  portalAdmin,
  problem,
  staff,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

const cases: [string, typeof ex1, StaffAction, object][] = [
  ['release', ex1, 'release', {}],
  ['return', portalAdmin(), 'release', {}],
  ['transfer', ex1, 'transfer', { categoryId: KE, districtId: DISTRICT }],
  ['reject', ex1, 'reject', { reason: 'SPAM' }],
  ['close', ex1, 'close', {}],
];

test.each(cases)(
  'AC-68 D-10: the comment of "%s" has 1000 characters, and only storable ones',
  async (_name, actor, action, body) => {
    const id = await h.taken(service, ex1);
    const photo = await h.photo(ex1);
    const wish = { ...body, ...(action === 'close' && { evidenceMediaIds: [photo] }) };
    const before = await h.trace(id);
    for (const [comment, reason] of [
      ['🙂'.repeat(1001), 'TOO_LONG'],
      ['a\u0000b', 'INVALID'],
      ['a\ud83d', 'INVALID'],
      [7, 'INVALID'],
      [null, 'INVALID'],
    ] as const) {
      const reply = await h.act(service, actor, id, action, { ...wish, comment });
      expect(reply.status).toBe(400);
      expect(problem(reply).errors).toEqual([{ field: 'comment', reason }]);
    }
    expect(await h.trace(id)).toEqual(before);
    expect((await h.mediaRow(photo)).complaint_id).toBeNull();

    const comment = '🙂'.repeat(500) + 'я'.repeat(500);
    const accepted = await h.act(service, actor, id, action, { ...wish, comment: ` ${comment} ` });
    expect(accepted.status).toBe(200);
    expect((await h.trace(id)).log.at(-1)?.payload.comment).toBe(comment);
  },
);
