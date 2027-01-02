import type { StaffRole } from '@msrp/contracts';
import { findOne } from '../fixtures/map.ts';
import { complaintRows, contentOf, send, submitted } from '../fixtures/complaints.ts';
import { ownRow, sentFile } from '../fixtures/media.ts';
import {
  accountOf,
  activeStaff,
  approvedAccount,
  CITY_A,
  CITY_B,
  pendingRequest,
  requestAccess,
  signedInResident,
  signInAgain,
  type StaffPerson,
  unitsOf,
} from '../fixtures/people.ts';
import { stored, versionOf } from '../fixtures/staff-work.ts';
import { expect, test as base } from '../fixtures/test.ts';
import { Visitor } from '../fixtures/visitor.ts';
import { MATRIX, type Actor, type Target, type WorkTarget } from './matrix.ts';
import { WorkPlace } from './work.ts';

type StaffActorName = Exclude<Actor, 'guest' | 'resident'>;
const ROLES: Record<StaffActorName, StaffRole> = {
  executor: 'EXECUTOR',
  controller: 'CONTROLLER',
  portalAdmin: 'PORTAL_ADMIN',
  platformAdmin: 'PLATFORM_ADMIN',
};

interface Actors {
  /** Created on first use, then shared by the tests of a worker. All staff belong to city A. */
  staff(name: StaffActorName): Promise<StaffPerson>;
  visitor(name: Actor): Promise<Visitor>;
  /** Somebody else who can own files on this side. */
  stranger(side: 'resident' | 'staff'): Promise<Visitor>;
  /** One complaint of that resident, because a day has a limit. */
  strangersComplaint(): Promise<string>;
  readonly work: WorkPlace;
}
const test = base.extend<object, { actors: Actors }>({
  actors: [
    async ({ root }, use) => {
      const people = new Map<StaffActorName, Promise<StaffPerson>>();
      const staff = (name: StaffActorName) => {
        const known = people.get(name) ?? activeStaff(root, { role: ROLES[name], cityId: CITY_A });
        people.set(name, known);
        return known;
      };
      let resident: Promise<Visitor> | undefined;
      const visitor = async (name: Actor) => {
        if (name === 'guest') return Visitor.open();
        if (name !== 'resident') return (await staff(name)).visitor;
        resident ??= signedInResident().then((person) => person.visitor);
        return resident;
      };
      const strangers = new Map<string, Promise<Visitor>>();
      const stranger = (side: 'resident' | 'staff') => {
        const known = strangers.get(side);
        if (known) return known;
        const made =
          side === 'resident'
            ? signedInResident()
            : unitsOf(CITY_A).then((units) =>
                activeStaff(root, {
                  ...{ role: 'EXECUTOR', cityId: CITY_A },
                  unitIds: units.slice(0, 2).map(({ id }) => id),
                }),
              );
        const opened = made.then((person) => person.visitor);
        strangers.set(side, opened);
        return opened;
      };
      let complaint: Promise<string> | undefined;
      const strangersComplaint = () =>
        (complaint ??= stranger('resident')
          .then((person) => submitted(person))
          .then(({ id }) => id));
      const work = new WorkPlace({
        executor: () => visitor('executor'),
        colleague: () => stranger('staff'),
      });
      await use({ staff, visitor, stranger, strangersComplaint, work });
    },
    { scope: 'worker' },
  ],
});

const TARGETS: Record<
  Exclude<
    Target,
    'self' | 'followed and rejected' | `${string} file` | `${string} complaint` | WorkTarget
  >,
  { role: StaffRole; cityId: string }
> = {
  'lower, own city': { role: 'EXECUTOR', cityId: CITY_A },
  'lower, other city': { role: 'EXECUTOR', cityId: CITY_B },
  'admin, own city': { role: 'PORTAL_ADMIN', cityId: CITY_A },
  'platform admin': { role: 'PLATFORM_ADMIN', cityId: CITY_A },
};
/** The acceptance criterion that a refused cell proves. */
function criterion(path: string, target: string, actor: Actor, verdict: unknown): string {
  if (/^\/admin\/cities(\/\{cityId\})?$/.test(path)) return 'stage3-cities AC-01 (this cell only) ';
  if (/\/(publish|effects)$/.test(path)) return 'stage3-map-publish AC-01 (this cell only) ';
  if (path.endsWith('/publication')) return 'stage3-boundary-publish AC-03 (this cell only) ';
  if (path.endsWith('/changes')) return 'stage3-boundary-preview AC-08 (this cell only) ';
  if (path.includes('/map-update')) return 'stage3-map-prepare AC-NFR-01 (this cell only) ';
  if (/^\/admin\/.*departments/.test(path)) return 'stage1-admin-departments AC-01 ';
  if (path.endsWith('/overdue-threshold')) return 'stage2-overdue-threshold AC-03 ';
  if (/^\/admin\/.*(routing-rules|units)/.test(path)) return 'stage1-admin-routes AC-01 ';
  if (/^\/admin\/.*settings/.test(path)) return 'stage1-admin-settings AC-01 ';
  if (/^\/admin\/.*rejection-reasons/.test(path)) return 'stage1-admin-reasons AC-01 ';
  if (path.startsWith('/admin/')) return 'stage1-admin-categories AC-02 ';
  if (path.includes('/analytics/')) return 'stage2-city-statistics AC-03 (this cell only) ';
  if (/moderation|reopen|followed/.test(path)) return 'stage1-moderation AC-40 ';
  if (path.startsWith('/staff/complaints')) return 'stage1-queue AC-02 AC-03 ';
  if (path.includes('complaint')) return 'stage1-complaints AC-36 ';
  if (/\/media$/.test(path)) return 'stage1-complaints AC-43 ';
  if (path.includes('/media/')) {
    return target === 'other file' ? 'stage1-media AC-10 ' : 'stage1-media AC-09 ';
  }
  if (verdict === 'ok' || (target === 'any' && verdict !== 403)) return '';
  if (target === 'self') return 'AC-60 ';
  return actor === 'portalAdmin' ? 'AC-59 ' : 'AC-62 ';
}
const isWork = (target: string): target is WorkTarget => / ?work( |$)/.test(target);
/** These end the session that calls them. */
const ENDS_SESSION = ['POST /auth/logout', 'DELETE /me', 'POST /staff/auth/logout'];

for (const { method, path, body, rows, success } of MATRIX) {
  const operation = `${method} ${path}`;
  for (const [target, row] of Object.entries(rows)) {
    for (const [actor, verdict] of Object.entries(row) as [Actor, (typeof row)[Actor]][]) {
      if (target === 'self' && (actor === 'guest' || actor === 'resident')) continue;

      test(`${criterion(path, target, actor, verdict)}ROLE-02: ${operation}, ${target}: ${actor} → ${verdict}`, async ({
        root,
        actors,
        request,
      }) => {
        let visitor = await actors.visitor(actor);
        if (verdict === 'ok' && ENDS_SESSION.includes(operation)) {
          visitor =
            actor === 'resident'
              ? (await signedInResident()).visitor
              : await signInAgain(await actors.staff(actor as StaffActorName));
        }

        let read = () => Promise.resolve<unknown>(null);
        let id = CITY_A;
        if (path.startsWith('/staff/access-requests/')) {
          const email = await requestAccess(TARGETS[target as keyof typeof TARGETS]);
          read = () => pendingRequest(root, email);
          ({ id } = await pendingRequest(root, email));
        } else if (path.startsWith('/objects/{id}')) {
          // A street section, because only a street has sections.
          ({ id } = await findOne(request, 'вулиця Західна'));
        } else if (path.startsWith('/staff/accounts/')) {
          const { email } =
            target === 'self'
              ? await actors.staff(actor as StaffActorName)
              : await approvedAccount(root, TARGETS[target as keyof typeof TARGETS]);
          read = () => accountOf(root, email);
          ({ id } = await accountOf(root, email));
          if (path.endsWith('/unblock') && target !== 'self') {
            await root.post(`/staff/accounts/${id}/block`, {}, 200);
          }
        }
        if (target === 'own file' || target === 'other file') {
          const side = path.startsWith('/staff/') ? 'staff' : 'resident';
          const owner = verdict === 'ok' ? visitor : await actors.stranger(side);
          id = await sentFile(owner, side);
          read = () => ownRow(id);
        }
        let data = body;
        if (target.endsWith(' complaint')) {
          const owner =
            verdict === 'ok' && target !== 'other complaint'
              ? visitor
              : await actors.stranger('resident');
          if (target === 'new complaint') data = await contentOf(owner);
          else if (target === 'own complaint' && verdict === 'ok') {
            ({ id } = await submitted(owner));
          } else id = await actors.strangersComplaint();
          read = () =>
            complaintRows(
              `SELECT (SELECT count(*)::int FROM complaint_subscriber WHERE complaint_id::text = $1),
                 (SELECT count(*)::int FROM complaint_media WHERE media_id::text = ANY ($2)) AS files,
                 (SELECT to_jsonb(c) FROM complaint c WHERE id::text = $1) AS complaint`,
              [id, (data as { mediaIds?: string[] } | undefined)?.mediaIds ?? []],
            );
        }
        if (target === 'own closed complaint' && verdict === 'ok') {
          id = await actors.work.closed(visitor);
          data = { ...body, version: await versionOf(id) };
        }
        if (target === 'followed and rejected') {
          id = await (verdict === 'ok'
            ? actors.work.followed(visitor)
            : actors.strangersComplaint());
          read = () => stored(id);
        }
        if (isWork(target)) {
          // Refused calls change nothing, so they can share a complaint.
          const isUsed = verdict === 'ok' && method === 'POST';
          id = await actors.work.complaint(target, isUsed);
          data = method === 'GET' ? undefined : await actors.work.bodyOf(path, id, body, isUsed);
          read = () => stored(id);
        }
        const before = await read();
        const query = path.endsWith('/similar-complaints')
          ? `?objectId=${CITY_A}&categoryId=${CITY_A}`
          : actor === 'platformAdmin' && /\/(complaints\/units|analytics\/summary)$/.test(path)
            ? `?cityId=${CITY_A}`
            : '';
        const url = path.replace(/\{\w+\}/g, id) + query;
        const response =
          target === 'new complaint'
            ? await send(visitor, data ?? {})
            : await visitor.call(method, url, method === 'GET' ? undefined : (data ?? {}));

        if (verdict === 'ok') {
          if (/\/map-update\/\{updateId\}\/(cancel|publish|effects)$/.test(path)) {
            // This 404 comes after the access check: the city was found, and it has no such update.
            expect(await response.json()).toMatchObject({ title: 'Map update not found' });
          } else expect([401, 403, 404]).not.toContain(response.status());
          if (operation === 'POST /auth/diia') expect(response.status()).toBe(501);
          else expect(response.status()).toBeLessThan(500);
          if (success !== undefined) {
            expect(response.status()).toBe(success);
            return;
          }
          // Public operations get an empty body here: a 400 shows that access was not refused.
          if (target !== 'any') {
            expect(response.status()).toBe(
              path.includes('/media/') && method === 'DELETE' ? 204 : 200,
            );
          }
          return;
        }
        const status = verdict === 'TOKEN_INVALID' ? 400 : verdict;
        const code = {
          400: 'TOKEN_INVALID',
          401: 'UNAUTHENTICATED',
          403: 'FORBIDDEN',
          404: 'NOT_FOUND',
        }[status];
        expect(response.status()).toBe(status);
        expect(await response.json()).toMatchObject({ code });
        expect(await read()).toEqual(before);
      });
    }
  }
}
