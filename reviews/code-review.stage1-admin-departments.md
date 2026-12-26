# Code review: stage1-admin-departments (slice 8a-2), round 1

Date: 2026-12-26. Target: everything uncommitted against `c8248d9`, with the untracked files; `reviews/acceptance-state/` excluded.

**Verdict: PASS.** Blockers 0, majors 0, minors 3.

## Blockers and majors

None found.

## Minors (for the backlog; they do not affect the verdict)

### M-1. The architecture document still says that every synchronisation locks the city
- **Where:** `docs/app-core/ARCHITECTURE.md:182`: "Every change locks the row of its city first, as the synchronisation does". Confidence: high.
- **Problem:** spec 5.6 asks this paragraph to say that the synchronisation locks a city only when it publishes it or inserts a district. The paragraph was edited, but this part was not.
- **Scenario:** somebody relies on the sentence and creates units only for active districts. A run that brings a district back takes no city lock (`postgres-catalog-writer.ts`, `saveDistricts`), so the race of AC-04(b) would then lose units.
- **Suggested:** "Every change locks the row of its city first, so changes of one city happen one after another. The synchronisation locks a city only when it publishes it or inserts a district."

### M-2. A failed background reading removes the list behind an open dialog, and "Cancel" loses the focus
- **Where:** `apps/admin-panel/src/departments.tsx:83-90` (`!error && ...`) with `:124-130` (`open` reads the departments again). Confidence: high for the mechanism (read, not run), low for how often it happens.
- **Scenario:** `catalog-service` is down for some seconds. The admin presses "Edit" on a loaded list. The reading that `open` starts fails after its retries, so the cards behind the dialog are replaced by the error. "Cancel" then has no opening button to return to, and the focus falls to `body`; 4.3 (B-13) says that it returns to that button. "Try again" brings the list back, and nothing is saved wrongly.
- **Why minor:** needs an outage while the dialog is open. Hiding old rows is right after a saved action (B-02), which is the only case the spec names. The category page keeps its old list here.
- **Suggested:** hide old rows only when the reading after an action failed, or move the focus to the heading when the opening button has gone.

### M-3. No test holds the "focused button stays in the window" rule at 360 x 640
- **Where:** `apps/admin-panel/src/department-form.stories.tsx:94` (`NotSaved`), `apps/admin-panel/src/departments.stories.tsx:248` (`notDeleted`). Confidence: high.
- **Missed change:** delete `useEffect(revealFocus, [form.failure])` from `apps/admin-panel/src/screens/delete-department-dialog.tsx:28`. `notDeleted` checks the focus and not the position, so every story stays green. `NotSaved` does check the position, but no story sets a window 640 px high (`packages/ui/.storybook/test-runner.ts` uses a height of 800, and only after `play`), so the short form probably fits without the call too.
- **Why minor:** the product code has the call in both dialogs, the criterion is P2, and AC-NFR-01 is also checked by hand. The deletion dialog has the longest text, so `tester-a` should try it at 360 x 640.
- **Suggested:** in `notDeleted`, press the button with the keyboard and check its rectangle, in a 360 x 640 window.

## The points named in the request

| Point | Result |
|---|---|
| `packages/ui/src/page.tsx`, `main h1` | Safe. Every `h1` of the three applications comes from `PageLayout` or from `citizen-web/src/panels.tsx`, which `map-screen.tsx` renders inside `main` |
| `admin-database.ts` | Category behaviour unchanged: same statements, order, lock, time limit, rollback and release; `shown` defaults to `true` for categories. The audit row has the same values. `reusedNames` with `known` gives what the old `refuseReused` gave |
| `city-page.tsx` | Same states and lookups as before; the only visible addition is the two links |
| Migration `0002` | Adds two columns and widens one check; no row is rewritten. The dropped constraint name is the one PostgreSQL gives to the inline check of `0001`. The journal time is later. The append-only trigger is untouched. `upgrade-rows.spec.ts` covers a database with 8a-1 data |
| "Active" in three places | All three use one `ACTIVE` condition; cursors still accept a closed unit |
| Races | Whoever commits second reads after the lock. A new district needs the city row, so it waits for an admin change and the reverse. The rows an admin change and a run touch do not form a lock cycle that I could find |
| Access | All four routes have `@AllowStaff('PLATFORM_ADMIN')`; `access.ts`, the gateway session and CSRF code, `identity-service` and `complaint-service` are not touched, so the condition for a security pass is not met |
| Test integrity | No assertion removed or loosened, no skip, no added retry. `toHaveLength(5)` became 8 as planned |

## Criteria and tests

"Can fail" is judged by reading. The deliberate breaks in the pipeline report are the developer's result and were not repeated. `CIT` is `services/catalog-service/test/integration`, `AP` is `apps/admin-panel/src`, `API` is `tests/api/src`.

| AC | Planned layer | Tests found | Can fail |
|---|---|---|---|
| AC-01 P1 | api | `API/permissions/matrix.ts:217-223`; `API/cookies-csrf.spec.ts:54` (from the matrix); `API/gateway-bypass.spec.ts:132`; `CIT/admin-department-access.spec.ts` (valid bodies, snapshot); `AP/session.spec.ts:63`; story `NoAccess` | yes |
| AC-02 P2 | integration | `CIT/admin-department-reads.spec.ts`; stories `List`, `None`, `Loading`, `UnknownCity`, `Failed`, `DepartmentsFailed`, `CategoriesFailed`, `Links` (real route table) | yes |
| AC-03 P1 | integration | `CIT/admin-department-add.spec.ts`; `API/admin-departments.spec.ts` (first test); story `Added` | yes |
| AC-04 P2 | integration | `CIT/admin-department-sync-race.spec.ts` (a in both orders, b, c) | yes |
| AC-05 P2 | unit | `services/catalog-service/src/domain/department.spec.ts`; `CIT/admin-department-input.spec.ts`; `AP/department-form.stories.tsx` | yes |
| AC-06 P2 | api | `API/admin-departments.spec.ts` (second test); `CIT/admin-department-change.spec.ts`; story `Renamed` | yes |
| AC-07 P1 | integration | `CIT/admin-department-delete.spec.ts` (first test); `department.spec.ts` (order); stories `UsedByCategories`, `UsedByRoutes` | yes |
| AC-08 P1 | api | `API/admin-departments.spec.ts` (second test, no waiting after the deletion); `CIT/admin-department-delete.spec.ts` (three readers, cursor, choices); stories `Deletion`, `Deleted` | yes |
| AC-09 P2 | integration | `CIT/admin-department-delete.spec.ts` (last two tests) | yes |
| AC-10 P2 | integration | `CIT/admin-department-concurrency.spec.ts`; stories `Changed`, `Gone` | yes |
| AC-11 P2 | integration | `CIT/admin-department-audit.spec.ts`; `CIT/upgrade-rows.spec.ts` | yes |
| AC-NFR-01 P2 | integration | stories above with the runner's widths, languages and axe; `packages/i18n/src/complaint-texts.spec.ts` (texts against 4.4); `scripts/help.spec.mjs` | yes, except M-3 |

The text test stands in `complaint-texts.spec.ts` and not in the new file that the plan names; it proves the same. The E2E budget of 0 is kept.

AC-08 names the queue, and the API test reads the card, the filter and the staff list but not the queue list. That is not a finding: the queue code is unchanged and `tester-b` sees it on the screen.

## Checks

- `node .claude/hooks/guard.mjs verify stage1-admin-departments`: exit 0, criteria intact.
- `typecheck` of `catalog-service`, `admin-panel` and `@msrp/ui`: exit 0 each.
- ESLint on `apps/admin-panel/src`, `services/catalog-service/src`, `packages/ui/src/page.tsx`: exit 0. `git diff --check`: exit 0.
- **Not run:** any test suite, Storybook, containers or the database, as asked. The regression running beside this review still has to be green.

No SKILL-IMPROVEMENT: no class of defect came up twice.

**PASS**: 0 blockers, 0 majors, 3 minors.
