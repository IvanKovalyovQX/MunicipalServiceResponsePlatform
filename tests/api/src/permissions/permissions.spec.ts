import type { StaffRole } from '@msrp/contracts';
import { findOne } from '../fixtures/map.ts';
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
} from '../fixtures/people.ts';
import { expect, test as base } from '../fixtures/test.ts';
import { Visitor } from '../fixtures/visitor.ts';
import { MATRIX, type Actor, type Target } from './matrix.ts';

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
      await use({ staff, visitor });
    },
    { scope: 'worker' },
  ],
});

const TARGETS: Record<Exclude<Target, 'self'>, { role: StaffRole; cityId: string }> = {
  'lower, own city': { role: 'EXECUTOR', cityId: CITY_A },
  'lower, other city': { role: 'EXECUTOR', cityId: CITY_B },
  'admin, own city': { role: 'PORTAL_ADMIN', cityId: CITY_A },
  'platform admin': { role: 'PLATFORM_ADMIN', cityId: CITY_A },
};
/** The acceptance criterion that a refused cell proves. */
function criterion(target: string, actor: Actor, verdict: unknown): string {
  if (verdict === 'ok' || (target === 'any' && verdict !== 403)) return '';
  if (target === 'self') return 'AC-60 ';
  return actor === 'portalAdmin' ? 'AC-59 ' : 'AC-62 ';
}
/** These end the session that calls them. */
const ENDS_SESSION = ['POST /auth/logout', 'DELETE /me', 'POST /staff/auth/logout'];

for (const { method, path, body, rows } of MATRIX) {
  const operation = `${method} ${path}`;
  for (const [target, row] of Object.entries(rows)) {
    for (const [actor, verdict] of Object.entries(row) as [Actor, (typeof row)[Actor]][]) {
      if (target === 'self' && (actor === 'guest' || actor === 'resident')) continue;

      test(`${criterion(target, actor, verdict)}ROLE-02: ${operation}, ${target}: ${actor} → ${verdict}`, async ({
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
        const before = await read();
        const url = path.replace(/\{\w+\}/, id);
        const response = await visitor.call(
          method,
          url,
          method === 'GET' ? undefined : (body ?? {}),
        );

        if (verdict === 'ok') {
          expect([401, 403, 404]).not.toContain(response.status());
          if (operation === 'POST /auth/diia') expect(response.status()).toBe(501);
          else expect(response.status()).toBeLessThan(500);
          // Public operations get an empty body here: a 400 shows that access was not refused.
          if (target !== 'any') expect(response.status()).toBe(200);
          return;
        }
        const status = verdict === 'TOKEN_INVALID' ? 400 : verdict;
        const code = { 400: 'TOKEN_INVALID', 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN' }[status];
        expect(response.status()).toBe(status);
        expect(await response.json()).toMatchObject({ code });
        expect(await read()).toEqual(before);
      });
    }
  }
}
