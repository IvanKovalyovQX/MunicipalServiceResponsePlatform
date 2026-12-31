# Test plan: stage2-overdue-threshold (slice 11d)

Base `50a94e2`. Inputs: `spec.md`, `acceptance-criteria.md` (12, not locked yet), `risk.md`. Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`: helpers only stay type-correct), no browser journey, no browser tester, no CI. E2E budget 0. No suite was run for this plan.

Short paths: `CS` = `services/catalog-service`, `GW` = `services/api-gateway`, `AP` = `apps/admin-panel`, `API` = `tests/api/src`, `CT` = `packages/contracts`. `th.spec` = the new `API/admin-thresholds.spec.ts`; `th.stories` = the new `AP/src/thresholds.stories.tsx`; `ths.stories` = the new `AP/src/thresholds-states.stories.tsx`. New titles start with `stage2-overdue-threshold AC-NN` and the requirement IDs.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | 20 for every new unit; migration only adds, later in the journal (two behaviours) | api; unit | The default works only in the real database; a wrong journal time passes on a new database | `th.spec`: `AC-01`; new `CS/src/infrastructure/migrations.spec.ts` | automated |
| AC-02 | Change one unit, others stay | api; contract for the shape | Real write and read | `th.spec`: `AC-02`; pacts of section 2 | automated |
| AC-03 | Who may read and change; public answer without the value | api | Session, origin, gateway, assertion, guard | `th.spec`: `AC-03`; `API/permissions/matrix.ts`; `API/gateway-bypass.spec.ts` | automated |
| AC-04 | Refused values, bodies and ID | api | Status and body at the public address; boundaries in the reader | `th.spec`: `AC-04`; new `CS/src/api/threshold-requests.spec.ts` | automated |
| AC-05 | Stale, same, other unit | api; unit for the order of the rule | Stored value must not move | `th.spec`: `AC-05`; new `CS/src/domain/threshold.spec.ts` | automated |
| AC-06 | Hidden, renamed, deleted, switched off | api | Lifecycle comes from the real catalog and map | `th.spec`: `AC-06` | automated |
| AC-07 | Audit record | unit | Fake store and set clock; no API reads the log | new `CS/src/application/threshold-admin.spec.ts` | automated |
| AC-08 | Sixth tab, cards, rows, order, names, help link; sign-in from a link | storybook; unit (`toPanelPath`) | Page behaviour | `th.stories`: `Shown`, `SignInFromLink`; `AP/src/city-tabs.stories.tsx`; `AP/src/session.spec.ts` | automated |
| AC-09 | Dialog, parsing, saving, focus | storybook | Page behaviour | `th.stories`: `Change`, `UnchangedAndCancel`, `ChangedBehindDialog`; new `AP/src/threshold-input.spec.ts` | automated |
| AC-10 | States and refusals | storybook | Page behaviour | `ths.stories` | automated |
| AC-11 | Help article and first steps | unit | Files and article list | `packages/ui/src/help/articles.spec.ts`, `scripts/help.spec.mjs` | automated |
| AC-NFR-01 | 360 and 1024 px, axe, keyboard, both languages | storybook | axe, widths, spacing, forced colours, focus run there | parameters on the new stories; `AP/src/city-tabs.stories.tsx` | automated |

## 2. Unit and contract

**One constant.** `OVERDUE_THRESHOLD_RANGE` (min 1, max 99) in new `CT/src/overdue-threshold.ts`, as `SETTING_RANGES` in `city-settings.ts`, with its entry in `exports`. The domain, the request reader and the panel parser import it. `api.yaml` and the SQL CHECK are literals, so each is compared with it by a test (R-6). The 20 is in the SQL only (invariant 9).

Unit (9 new tests; a `test.each` counts as one):

| # | Where | What |
|---|---|---|
| 1 | new `CS/src/domain/threshold.spec.ts` | Stale first, also when the wanted value is the stored one; same; set; 1 and 99 |
| 2 | new `CS/src/application/threshold-admin.spec.ts` | AC-07: one record for a change, inside the `inCity` work of a fake store; none for same, stale, unknown unit, deleted department |
| 1 | new `CS/src/api/threshold-requests.spec.ts` | 0, 1, 99, 100, -1, 19.5, `"25"`, `null`, absent, third field, body not an object; `INVALID` or `REQUIRED` per field |
| 1 | new `CS/src/infrastructure/migrations.spec.ts` | R-1: `when` of `drizzle/meta/_journal.json` rises strictly; every `.sql` has an entry; `0005_overdue_threshold.sql` is one `ADD COLUMN` with `NOT NULL DEFAULT 20` and a CHECK of the range of the constant; no `UPDATE`, `DELETE`, `DROP` |
| 1 | new `CT/src/overdue-threshold.spec.ts` | `minimum` and `maximum` in `api.yaml` (parsed with `yaml`, as `public-answers.spec.ts`) equal the constant |
| 1 | new `AP/src/threshold-input.spec.ts` | R-5: ` 35 `, `05`, empty, `0`, `100`, `19.9`, `19,9`, `2e1`, `0x14`, `20%`, `-1`, `abc`, full-width digits. `Number()` alone accepts several of these |
| 1 | `scripts/help.spec.mjs` | The article in both languages: slug, title, role, sentences of spec 4.5, no row that starts with a bold name |
| 1 | `packages/i18n/src/complaint-texts.spec.ts` | Entry for spec `### 4.4` to `### 4.5` |

Extended, not counted: `AP/src/session.spec.ts` (`/overdue-thresholds` opens, with `/x` after it opens `/`), `articles.spec.ts`.

The use case record must carry `entityType` and `entityId`, or AC-07 cannot see `DEPARTMENT` (section 9, 1).

Contract (4 new interactions):

| Pact | New | Extended |
|---|---|---|
| `AP/test/contract/consumer.spec.ts`, verified by `GW/test/contract/provider.spec.ts` | 2: `PUT` 200; `PUT` 409 `VERSION_CONFLICT` | Units row: three new fields |
| `GW/test/contract/catalog.consumer.spec.ts`, verified by `CS/test/contract/provider.spec.ts` | 2: the same two | Units row: three new fields |

- Provider state (new) in `CS/test/contract/provider.spec.ts`: a unit with a known ID at a known value, set again each time. No present state gives a unit with a fixed ID except the route states.
- `GW/test/contract/catalog-stub.ts`: `unit` gets the fields, `itemAt` needs a branch for the new path (today it would answer a category), and a refusal state for the 409.

## 3. Storybook (18 new stories, each played in `uk` and `en`)

`th.stories` (8): `Shown` (values 1, 20, 35, 99; order in both languages; hidden mark; button names; help link through `expectHelp`), `SignInFromLink`, `Change` (title, field, hint; each wrong value: text, focus, no call; busy and Escape ignored; request `{seenPercent: 20, percent: 35}` with the unit ID; row, message, focus on heading), `UnchangedAndCancel`, `ChangedBehindDialog`, `LongNames`, `LongNamesDialog`, `Keyboard`.

`ths.stories` (9): `Loading`, `ReadingFailed` (`Try again` reads again; also a saved message that stays, spec 4.3), `NoDepartments`, `NoDistricts`, `UnknownCity`, `ChangedMeanwhile` (409), `UnitGone` (404), `ValueRefused` (400 naming `percent`), `SaveFailed` (500, typed value kept).

`packages/ui/src/help/help.stories.tsx` (1): the new article, as each other article has.

- **R-3, seen value.** `ChangedBehindDialog` uses `WholePanel` and `answerAs`. Open at 20, make the fake answer 30, `queryClient.invalidateQueries` on the units key, wait until the row behind the dialog shows 30, enter 35, save. Assert that the call is `{seenPercent: 20, percent: 35}`, the field was not overwritten, and the 409 message follows. The dialog keeps the value from the moment it opened, as `routing.tsx` keeps `Place`.
- **Fixtures.** `units` of `AP/src/story-kit.tsx` gets the three fields; the page needs its own fake, as `fakeRouting`. Names of departments and districts are `{uk, en}` objects, or the other-language check of the runner fails. Long names use `longName` (80 characters).
- **What the runner does** (`packages/ui/.storybook`): axe A and AA and overflow at 360 and 1280 by itself; `header` or `window` adds 320 px with text spacing; `windows` adds sizes; `axeAt` adds widths with axe; `forced` checks forced colours at 320, 360 and 1280; `focusAt` walks by Tab and requires the focus frame. New stories: `header: true` (dialog stories also `window: true`), `forced: true`, `windows: [[320, 800]]`, `axeAt: [320, 1024]`; `Shown`, `Keyboard` and `LongNamesDialog` also `focusAt: [[360, 800], [1024, 768]]`.
- **Tabs.** `city-tabs.stories.tsx` already asserts one line from 1024 px and more lines at 360 px in the language of the run. `Tabs1024` gets `axeAt: [1024]`. The long-name stories of the five other pages stay and get `axeAt: [1024]`.

## 4. API tests

**Project.** `th.spec` goes into `CHANGE_CATALOG` of `tests/api/playwright.config.ts`, so into `catalog-sync` (after `api`), and out of `api`. No new project: it moves no clock and stops no service.

**Isolation.** Own cities by `ownCity()`, closed in `afterAll`; never the seeded ones. One city for AC-01, one for AC-06, one shared by AC-02 to AC-05 (they run in order, `fullyParallel: false`; each sets or reads the value it starts from). Other files of the project run beside it on their own cities.

**Synchronisation.** After `ownCity()`, `expect.poll(() => unitCount(id))` = 10. A third district needs a new helper `addDistrict` in `API/fixtures/own-city.ts` (same insert into the `geo` database); then poll the admin read for 18. Hiding uses `showDistrict`; poll `districtActive`. Switching off uses `close()`; poll the read for 404. No fixed waits. `unitsOf` is the public read and does not show hidden districts; the admin read uses `listAll<AdminUnit>`.

**Actors (AC-03).** Guest `Visitor.open('adminPanel')`, resident `signedInResident`, staff by `member(...)` of that city, PL `rootVisitor('adminPanel')`. PL without the header: `call(..., { 'x-msrp-csrf': '' })`, as `cookies-csrf.spec.ts`. The public read is asserted as the exact set of fields.

**AC-01** compares each `districtName` with the name of the district of that ID (`District 1`, `2`, `3`), not only its two languages.

**Every answer** goes through `expectSchema` (`AdminUnit`, `AdminUnitPage`).

**AC-05** also sends `{20, 30}` twice at once on a fresh unit and accepts one 200 and one 409. This shows nothing about the lock when the two do not overlap (section 6).

**Supporting, AC-02 and AC-05:** read `catalog_audit_log` for the department with `inCatalog` (`API/fixtures/staff-work.ts`): 3 rows `threshold_changed`, `DEPARTMENT`, with old and new value; none added by the same or stale value. The unit test of AC-07 cannot see the SQL adapter.

**Present suites that take the new operation.**
- `matrix.ts`: `op('PUT /admin/units/{id}/overdue-threshold', { any: PLATFORM_ONLY }, {}, 400)`. `cookies-csrf.spec.ts` and `completeness.spec.ts` then cover it unchanged.
- `permissions.spec.ts` (in `API/permissions`): a line for `overdue-threshold` returning `stage2-overdue-threshold AC-03 ` **before** the line with `routing-rules|units`, which would else take it.
- `gateway-bypass.spec.ts`: the path in `ADMIN_PATHS` (also keeps it out of the identity test), `toHaveLength(16)` to 17, the label in the title. This gives no assertion, unsigned assertion, and other services' tokens.

6 new API tests, all in `th.spec`.

## 5. Present tests that change by design

None loses an assertion.

| File | Change | Why it is not weakening |
|---|---|---|
| `AP/src/city-tabs.stories.tsx` | Sixth entry of `TABS`; walk `[1,2,3,4,5,0]`; the page after "Back" follows | O-1. Same checks on one more tab |
| `AP/src/reasons.stories.tsx` (two places), `settings.stories.tsx` | Exact list of links and `aria-current` get a seventh entry | Still exact |
| `AP/src/help-pages.stories.tsx` (`TEN`), `apps/service-portal/src/help-pages.stories.tsx` (`MenuPlatformAdmin`), `help.stories.tsx` (`ListPlatformAdmin`) | The new article after `rejection-reasons` | O-1 |
| `articles.spec.ts` | List of the platform admin, related of first steps, its bold names (the new tab text) | O-1 |
| `scripts/help.spec.mjs` `stage1-help-admin AC-06` | It compares first steps with the old approved text. Expected = that text plus the `see` entry and the bullet of spec 4.5, still compared exactly | O-1; both edits are approved texts of this spec |
| `route-state.spec.ts` (`unit` builder), `story-kit.tsx` (`units`) | Three new required fields | Types |
| Pact rows and `catalog-stub.ts` (section 2), `gateway-bypass`, `permissions.spec.ts`, `playwright.config.ts` (section 4) | As listed | More checks |
| `CS/test/integration/upgrade-rows.spec.ts` `withoutReasonAdmin` | Also `ALTER TABLE unit DROP COLUMN overdue_threshold_percent`. **Type-checked only, never run** | Helper of an unrun test |

**Must stay unchanged:** `API/admin-routes.spec.ts` and the routing stories (R-7; only the shared fixture), `admin-departments.spec.ts`, `catalog-sync.spec.ts`, `completeness.spec.ts`, `cookies-csrf.spec.ts`, `log-scan.spec.ts`, analytics specs and pacts, `CS/src/api/access.spec.ts`, `packages/ui/src/help/search.spec.ts` (at risk: the new article must not match its queries), `packages/ui/.storybook`, `tests/perf`, `tools/backup`. Look pictures of city and help pages will differ by design; they are not run here and belong to 11h.

Any other red test is a finding, not an edit.

## 6. May be claimed only in part

| AC | Claim only | Not shown |
|---|---|---|
| AC-01 | New units get 20; the text and journal of the migration | An upgrade of a database with units; that existing units got 20; the database CHECK refusing a value |
| AC-02, AC-05 | Changes one after another; two sent at once may or may not overlap | That the city lock holds under a real overlap, also against a department deletion |
| AC-06 | Hidden and shown, renamed, deleted, switched off | The city switched on again; a district with a new ID from a map import (spec 4.2, no criterion) |
| AC-07 | What the use case hands to a fake store; the rows, if the supporting check of section 4 is kept | That change and record roll back together |
| AC-08 to AC-10 | The page with typed stand-in answers, simulated sign-in | That page and server meet in a browser; a real reload, back button, late answers |
| AC-NFR-01 | axe, roles, names, widths, spacing, forced colours, focus | Screen reader speech, 200% zoom, real layout |

Also unproven: restore of an older backup, rollback to older code, the joint release with 11e (R-9).

## 7. Deliberate breaks (P1)

Each is made once by hand, seen red, reverted. No retries. `prepare:stack` recreates the databases, so a changed migration is seen.

| AC | Break | Red in |
|---|---|---|
| AC-01 | Default 25; `when` of `0005` set below `0004`; an `UPDATE unit` added to the migration; `districtName` taken from the department | `th.spec` AC-01; `migrations.spec` (the second and third); `th.spec` AC-01 |
| AC-02 | Update without the unit ID; the answer carries the value from before the change; the units query without `overdueThresholdPercent` | `th.spec` AC-02 (other units stay 20); `th.spec` AC-02; contract |
| AC-03 | `AllowStaff` with `PORTAL_ADMIN`; the threshold added to the public units query; route left out of `CATALOG_ADMIN_ROUTES` | `th.spec` AC-03 and matrix; `th.spec` AC-03; `th.spec` AC-02 |

P2, cheap to try once: the dialog sends the latest value instead of the seen one (`ChangedBehindDialog` red).

## 8. Regression scope and commands

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped before any API run, `pnpm infra:up` once before contract and API. **Never two API runs at the same time** (fixed ports, one broker space). Durations are not measured here.

Build loop, narrowest first:

```bash
pnpm --filter catalog-service test:unit
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm --filter @msrp/i18n test:unit && pnpm --filter @msrp/ui test:unit
pnpm --filter admin-panel test:unit && pnpm --filter api-gateway test:unit
node --test scripts/*.spec.mjs
pnpm test:contract
pnpm test:storybook thresholds    # later: city-tabs, help
```

API, one project at a time:

```bash
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup admin-thresholds
pnpm --filter api-tests exec playwright test --project=setup --project=api --no-deps root.setup gateway-bypass permissions cookies-csrf
```

Run `prepare:stack` again before each.

Gate, once before acceptance and again before sign-off only if code changed:

| Step | Together | Alone |
|---|---|---|
| 1 | `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` | |
| 2 | `pnpm test:contract` beside `pnpm test:storybook` | |
| 3 | | `pnpm test:api` |

- A run with skipped tests (a red earlier project) is not a pass.
- Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

Specialist passes, from `risk.md` section 2, no browser and no integration test: security (AC-03 and AC-04 results, direct calls, reading of the guard, order of checks inside the lock), accessibility (code and Storybook only).

## 9. Problems, gaps and what stays unproven

**Found in the code (criteria and spec not edited).** None stops a criterion from being proven at its layer.

1. AC-07 names the entity type and department ID in the record "handed to the store". The route change does it otherwise: `postgres-route-store.ts` adds `entityType` in the adapter. The threshold use case has to put both into its record, else the unit layer cannot observe them.
2. Spec 4.2 gives the order "origin, session, role, shape". The gateway refuses a path ID that is not a UUID before it asks for the session (`catalog-admin.controller.ts`), as for every admin route. So a guest with `abc` gets 400, not 401. AC-04 (platform admin) is not affected.
3. Spec 5.5 does not name the `stage1-help-admin AC-06` test of `help.spec.mjs`, which turns red with the approved first-steps change. O-1 covers the criterion; the test edit is in section 5.
4. AC-NFR-01 asks for names of 80 characters and 1024 px on all six pages. The runner takes 360 and 1280 by itself; 1024 is added by `axeAt` (section 3). Read here as: the present long-name stories of the five pages stay, and no new ones are written for them.

**Unproven:** section 6.

## 10. Counts

- New tests: unit 9, contract 4 interactions (2 present rows extended), API 6, Storybook 18 stories; integration 0, E2E 0.
- Primary layer per AC (12): api 6 (AC-01 to AC-06), unit 2 (AC-07, AC-11), storybook 4 (AC-08, 09, 10, NFR-01).
- Acceptance check: `ui` 0; `automated` 12.
- **E2E budget: 0.** Nothing for the Playwright agents.
