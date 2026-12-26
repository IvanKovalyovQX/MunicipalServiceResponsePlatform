# Code review: stage1-admin-routes (slice 8a-3), round 1

Date: 2026-12-26. Target: everything uncommitted against `a943c97`, with the untracked files; `reviews/acceptance-state/` excluded. Known items B-01 to B-03 (OI-2, OI-3, Q-5) are not repeated.

**Verdict: PASS.** Blockers 0, majors 0, minors 3.

## Blockers and majors

None found.

## Minors (for the backlog; they do not affect the verdict)

### M-1. "Cancel" loses the focus when the row disappeared behind the open dialog
- **Where:** `apps/admin-panel/src/routing.tsx:170-174` (opening reads all three lists again) with `:141` (filter) and `:71-78` (an error hides the list). Confidence: high for the mechanism (read, not run).
- **Scenario 1, no outage needed:** "Show only missing routes" is on. Another admin has just set the route of a shown row. This admin selects "Change" on it; the reading that this starts brings the new route, so the row leaves the filtered list behind the dialog. "Cancel" or Escape has no button to return to, and the focus falls to `body`. Spec 4.3 says that it returns to the button.
- **Scenario 2:** `catalog-service` fails for a moment at that reading; the whole list gives way to the error. This is M-2 of the 8a-2 review, repeated here.
- **Why minor:** needs a second admin or an outage at that moment; nothing is saved wrongly. AC-NFR-01 describes the ordinary cancel, which works (`Removed` story).
- **Suggested:** when the dialog closes without a result and its button is no longer in the page, call `goToHeading()`; the same in `departments.tsx`.

### M-2. The story for a failed save does not run at 360 x 640
- **Where:** `apps/admin-panel/src/routing.stories.tsx:449` (`NotSaved`). Confidence: high that no such window is set; medium that the break below stays green (not run).
- **Missed change:** delete `useEffect(revealFocus, [form.failure])` from `apps/admin-panel/src/screens/route-dialog.tsx:37`. The story checks the rectangle of "Save", but in the default window of the test runner; `packages/ui/.storybook/test-runner.ts` sets 360 px with a height of 800, and only after `play`. The short dialog probably fits there without the call. The test plan (AC-NFR-01 a) asks for 360 x 640.
- **Why minor:** the product code has the call, the criterion is P2 and `tester-a` checks it by hand. The same gap is M-3 of the 8a-2 review.
- **Suggested:** run `play` of this story in a 360 x 640 window, with "No unit" chosen as now, so that warning and error are both shown.

### M-3. `routing.stories.tsx` has 532 lines
- **Where:** `apps/admin-panel/src/routing.stories.tsx`. The repository asks to consider a split above 500 lines.
- **Suggested:** page states in one file, the dialog in another, at the next change.

## The points named in the request

| Point | Result |
|---|---|
| Order of checks | As spec 4.2: IDs and body are read before the store; then category, district, `seenUnitId`, same unit, allowed unit (`route-admin.ts:72-101`). IDs are made lower case, so an upper-case `seenUnitId` is not taken for stale |
| Lock and audit | Route, unit and category are read after the city `FOR UPDATE`, in the transaction that writes the route and the record. The refused and the unchanged case write nothing |
| Category and department changes | Both lock the same city row first. A deleted category gives 404 and no foreign key error, because `hasCategory` is asked after the lock. A deleted department is refused by `isClosed`; `units()` of the category store is not used |
| "Missing" against a submission | `RULE` (`postgres-route-store.ts:18-23`) and `RULES` with `ACTIVE` (`postgres-catalog-reader.ts`) agree on district, city and deleted department; "published" holds because the page refuses other cities. The comparison test covers all states of test plan 2.3 with a written-out expected list |
| Number of queries | One statement for a page of routes, with a subquery that uses the primary key of `routing_rule`. The city and cursor checks add at most two. None per category or district |
| Seen unit | Taken from the rule stored at opening (`routing.tsx:93-94`); later readings change only the choices. There is no reading on window focus (`session.ts:21`), so the unit chosen in AC-08 is really sent and refused by the server |
| Refused unit | The choice becomes "Choose a unit", also before the lists arrive; a second "Save" sends nothing |
| Reading failures | Each of the three hides the list; "Try again" asks for all; the message of a saved action stays |
| Permission and gateway | Exactly three new entries in `CATALOG_ADMIN_ROUTES`, each `PLATFORM_ADMIN` at the catalog. `access.ts`, session and CSRF code, `identity-service` and `complaint-service` are not touched, so no security pass is due by `risk.md` 4 |
| Changed tests | No assertion removed or loosened, no skip or retry added. The replaced text rows are those of OI-1. `oneAfterAnother` is the old helper, moved unchanged |
| Contracts | Additions only, version 0.10.0, generated types up to date |
| Texts, help, ARCHITECTURE | Equal to spec 4.4 and 4.5; `routes.md` has the content of 5.6 in both languages, R-1 included; all seven places of 5.5 are changed |

## AC to test

Read, not run. "Can fail" means that a named break of the behaviour would turn the test red.

| AC | Planned layer | Tests | Can fail |
|---|---|---|---|
| AC-01 (P1) | api | `tests/api/src/permissions/matrix.ts:219-221`, `admin-routes.spec.ts:91`, `gateway-bypass.spec.ts:135`, `cookies-csrf.spec.ts`; `admin-route-change.spec.ts:64` (a real change wanted, snapshot); `session.spec.ts:67`; story `NoAccess` | yes |
| AC-02 (P2) | integration | `admin-route-reads.spec.ts:39`, `:91`; `apps/admin-panel/src/api.spec.ts:21`; `route-state.spec.ts:65`; stories `List`, `NothingMissing`, `Links`, `UnknownCity`, the three `...Failed`, `Loading`, `NoCategories`, `NoDistricts` | yes |
| AC-03 (P1) | api | `admin-routes.spec.ts:103`; story `Saved` | yes |
| AC-04 (P1) | api | `admin-routes.spec.ts:145`; `admin-route-change.spec.ts:144` (North); story `Removed` | yes |
| AC-05 (P2) | api | `admin-routes.spec.ts:132-142`; stories `MissingSet`, `MissingSetInDisabled` | yes |
| AC-06 (P2) | integration | `admin-route-reads.spec.ts:110`; `admin-route-change.spec.ts:165`; `route-state.spec.ts:31`, `:51`; stories `List`, `Filtered` | yes |
| AC-07 (P2) | integration | `admin-route-change.spec.ts:183`; `category-form.stories.tsx:82`; `route-state.spec.ts:31` | yes |
| AC-08 (P1) | integration | `services/catalog-service/src/domain/routes.spec.ts:42`; `admin-route-change.spec.ts:90`, `:129`; `route-state.spec.ts:80`; stories `Saved`, `UnitRefused`, `OtherDistrict` | yes |
| AC-09 (P2) | integration | `admin-route-change.spec.ts:195`; `admin-route-races.spec.ts:82`; `departments.stories.tsx:271` | yes |
| AC-10 (P2) | integration | `domain/routes.spec.ts:50`; `admin-route-races.spec.ts:33`, `:49`, `:104`; `admin-route-change.spec.ts:211`; stories `ChangedBehindDialog`, `Gone` | yes |
| AC-11 (P2) | integration | `admin-route-change.spec.ts:211`, `:253` | yes |
| AC-NFR-01 (P2) | integration | all stories at 360 and 1280 px in both languages with axe; `complaint-texts.spec.ts:81`; `scripts/help.spec.mjs:70` | yes, except the window height of M-2 |

E2E: none added, as planned.

## Skill improvement (proposal, not part of the verdict)

**SKILL-IMPROVEMENT**, target `developer`. Two classes came back from the 8a-2 review:
- **Focus return when the opening control has gone:** `departments.tsx` (8a-2, M-2) and `routing.tsx:170-174`. Rule to add: "If a list can be read again while a dialog is open, decide where the focus goes when the opening button is no longer there, and add a story for it."
- **Position check without the window size it is about:** `department-form.stories.tsx` (8a-2, M-3) and `routing.stories.tsx:449`. Rule to add: "A test of 'stays in the window' sets the window of the criterion before the action, and is seen to fail without the scrolling call."

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-admin-routes` | exit 0, criteria intact |
| `openapi-typescript openapi/api.yaml ... --check` in `packages/contracts` | exit 0 |
| `tsc --noEmit` in `apps/admin-panel` and `services/catalog-service` | exit 0, both |
| `git diff --check a943c97` | exit 0 |

Not run, because the full regression was running: unit, integration, contract, API, E2E and Storybook tests, lint and build. This verdict does not say that they pass. The deliberate breaks in the run log were not repeated.
