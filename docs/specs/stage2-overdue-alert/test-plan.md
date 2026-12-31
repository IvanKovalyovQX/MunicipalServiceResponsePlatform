# Test plan: stage2-overdue-alert (slice 11e-1)

Base `9160b1c`. Inputs: `spec.md`, `acceptance-criteria.md` (11), `risk.md`. Layers: unit, contract (pacts), API (`tests/api`, Playwright), Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`), no browser journey, no browser tester, no CI. E2E budget 0. No suite was run for this plan; statements about the code come from reading it.

Short paths: `AN` = `services/analytics-service`, `CAT` = `services/catalog-service`, `GW` = `services/api-gateway`, `SP` = `apps/service-portal/src`, `API` = `tests/api/src`. `al.spec` = the new `API/analytics-alerts.spec.ts`; `al.stories` = the new `SP/statistics-alerts.stories.tsx`; `als.stories` = the new `SP/statistics-alerts-states.stories.tsx`. New titles start with `stage2-overdue-alert AC-NN` and the requirement IDs. Names of new modules are proposals.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Above only when `overdue * 100 > threshold * active` | unit | Pure rule on whole counts | new `AN/src/domain/alerts.spec.ts` | automated |
| AC-02 | Which units: hidden, deleted, no department, unknown unit, two districts | unit | Needs facts and structures that no public action makes | `alerts.spec.ts`; new `AN/src/application/alerts.spec.ts` (unknown unit, read again) | automated |
| AC-03 | 20, 24, 25 on the reference dataset | api; unit and contract support | Real facts, structure and gateway | `al.spec`: `AC-03`; `alerts.spec.ts`; pacts of section 2 | automated |
| AC-04 | Period and filters change nothing | api; unit support | The mistake is in how the answer is assembled | `al.spec`: `AC-04`; `alerts.spec.ts` | automated |
| AC-05 | Roles, own city, five fields, no other ID | api | Session, gateway, guard, city scope | `al.spec`: `AC-05`; `API/permissions/matrix.ts` (present row, unchanged) | automated |
| AC-06 | Threshold age; unknown is never 20; internal read | unit; contract for the read; the API change is shown by AC-03 | Stopped catalog and broken answers need a stand-in and a set clock | `AN/src/application/alerts.spec.ts`; `AN/src/infrastructure/http-catalog.spec.ts`; `AN/test/contract/catalog.consumer.spec.ts` | automated |
| AC-07 | Place, heading, items, no controls or roles | storybook | Page behaviour | `al.stories`: `Shown`, `RoundedShare` | automated |
| AC-08 | Order, first 5, "Show all", focus, state by city | storybook; unit (order and tie-breaks) | Page behaviour; ties are cheap in a unit | `al.stories`: `ShowAll`, `ShowAllWithSpace`, `ShowAllByCity`, `FiveAlerts`; new `SP/statistics/alert-order.spec.ts` | automated |
| AC-09 | None, preparing, unknown, warnings, errors, loading | storybook | Page states | `als.stories` | automated |
| AC-10 | Help paragraph | unit | Files only | `scripts/help.spec.mjs` | automated |
| AC-NFR-01 | 320, 360, wide, spacing, forced colours, axe, keyboard, both languages | storybook | The runner checks these | `al.stories`: `LongNames`, `LongNamesExpanded`, parameters on all new stories | automated |

## 2. Unit and contract

### Unit (11 new tests; a `test.each` counts as one)

| # | Where | What |
|---|---|---|
| 1 | new `AN/src/domain/alerts.spec.ts` AC-01 | The nine cases at 20 and the two at 99, as a table |
| 2 | same, AC-02 | Hidden district, deleted department, 1 of 1 without a department, unit not in the structure, a unit with two pairs (1 of 4 and 0 of 1). Plus: a unit of a hidden district whose complaints all name a shown district: its district is still in `breakdown.districts` (section 9, 3) |
| 3 | same, AC-03 | January dataset pairs: at 20 the two units; Roads South at 24 listed, at 25 not; no alert carries a unit ID |
| 4 | same, AC-04 | `partsOf` with each filter of AC-04 gives the same `alerts` (R-2) |
| 5 | new `AN/src/application/alerts.spec.ts` AC-06 (a)(b) | Real `Summaries` and `CityStructures`, stand-in directory, set clock: 20 listed; 25 at once still listed; after 5 min not; directory fails for more than 5 min, 25 is still used (use counts that tell 25 from 20) |
| 6 | same, AC-06 (c)(d)(e) | No answer since the start; real `HttpCatalog` over a stubbed `fetch` with a missing or wrong threshold: city figures, `breakdown: null`; no history: `PREPARING`, `breakdown: null` |
| 7 | same, AC-02 | Unit unknown to the remembered structure: not listed in the first answer, listed in the first answer after the second read has ended (the read is not awaited by the request) |
| 8 | `AN/src/infrastructure/http-catalog.spec.ts`, new test | Missing, `"20"`, 0, 100, 19.5, -1 give `CATALOG_NOT_VALID`; 1 and 99 are taken |
| 9 | new `SP/statistics/alert-order.spec.ts` AC-08 | More overdue first; then department name in each language, active before deleted, department ID, district name, shown before hidden, district ID |
| 10 | `scripts/help.spec.mjs`, new test AC-10 | In both languages the paragraph is exactly the two sentences of spec 4.5 in order; the removed sentence is nowhere. The present 11d test keeps title, roles and its six sentences |
| 11 | `packages/i18n/src/complaint-texts.spec.ts`, new entry | `adminTexts('stage2-overdue-alert', '### 4.4', '### 4.5')` against `statistics.alert` |

### Contract

| Pact | New | Extended |
|---|---|---|
| `AN/test/contract/catalog.consumer.spec.ts`, verified by `CAT/test/contract/provider.spec.ts` | none | The structure: unit with `overdueThresholdPercent: 35` as a fixed value, no matcher |
| `GW/test/contract/analytics.consumer.spec.ts`, verified by `AN/test/contract/provider.spec.ts` | 1: a unit of the city is above its threshold, non-empty `alerts` | none |
| `apps/service-portal/test/contract/statistics.spec.ts`, verified by `GW/test/contract/provider.spec.ts` | 1: the same, and the client returns the five fields | none |

- `CAT` provider state `only a hidden district and a deleted department` sets the unit to 35. Then a threshold that is hard-coded or not selected fails. Only analytics uses that state.
- `AN` provider: new state `a unit of the city is above its threshold` with its own structure (a department and a unit) and a pair of that unit; other states keep today's structure and pairs. Do not add a department to the present state: its interaction lists `departments` with an exact length.
- `GW/test/contract/analytics-stub.ts`: `alerts` in the present breakdown (type) and an answer for the new state.

## 3. Storybook (16 new stories, each played in `uk` and `en`)

`al.stories` (8):

| Story | Proves |
|---|---|
| `Shown` | Order of status, part, date ranges; h2 with 2; both items as AC-07; explanation; no link, button, `alert` or `status` role; icon `aria-hidden`; names are a list |
| `RoundedShare` | 2001 of 10000 reads 20.0% with its counts and threshold |
| `ShowAll` | 7 in the heading, 5 items in the order of AC-08; Tab to the button, Enter; 7 items; button gone; focus and visible outline on the sixth; "Refresh" (second answer differs) and another period keep all shown, and the new values appear |
| `ShowAllWithSpace` | Space does the same |
| `ShowAllByCity` | Platform admin: expand, another city, back: 5 again |
| `FiveAlerts` | No button |
| `LongNames` | 7 alerts, names of 80 characters as `{uk, en}`, inactive marks twice in a row; 5 items |
| `LongNamesExpanded` | The alert part rendered alone with its open state on: 7 items |

`als.stories` (8): `NoneAbove`, `Preparing` (no part, no "Unknown"), `Unknown` (`breakdown: null`: exact sentence before the figures, the 11c sentence and "Try again", no heading, only one `alert` role on the page), `LateAndIncomplete` and `UnknownTime` (warnings above the part), `UnavailableWithFilter` (503: general error only), `RefreshFails` (part and figures stay), `Loading` (changed filter: no earlier alert, then it returns).

- **Known trap.** Storybook repeats `beforeEach` but not `play` at a change of language, so the English checks after the play see the first state. The open list is therefore checked for axe, widths, spacing and forced colours by `LongNamesExpanded`, a story that starts open. This needs the part to take the open state and "Show all" as props, which spec 5.1 allows (the state lives in the page). Focus on the sixth item is asserted inside `play`, which runs in both languages.
- **Parameters** (`packages/ui/.storybook`): all new stories `forced: true`, `windows: [[320, 800]]`, `axeAt: [320]`; 360 and 1280 are taken by the runner; `windows` also checks increased text spacing. `ShowAll`, `LongNames` and `LongNamesExpanded` also `focusAt: [[360, 800], [1024, 768]]`.
- **Fixtures.** Extend `SP/statistics/story-data.ts` (`seven`, `five`, `long` variants; a district East, hidden) and reuse `visit`, `asked`, `refresh`, `expectStops` of `statistics/story-kit.tsx`.
- **Icon.** Reuse a present name of `packages/ui/src/icon.tsx` (`flag`), so `packages/ui` does not change.

## 4. API tests

**New file and project.** `al.spec` in a new project `analytics-alerts` of `tests/api/playwright.config.ts`: depends on `analytics-breakdown`; `analytics-statistics` then depends on it; the file is added to `testIgnore` of `api`; `fullyParallel: false`, serial. It moves the clock, so it cannot run beside the others, and it must run before `analytics-statistics` leaves the figures incomplete. `analytics-breakdown.spec.ts` is already long.

**Data.** Own cities through `ownCity()` and `loadDataset({a, b, c})`; closed in `afterAll`, clock reset. No seeded city. Roads South of city B gets 99 by `PUT /admin/units/{id}/overdue-threshold` in `beforeAll`, before the first summary of B, plus one overdue complaint there (events `complaint.created.v1` and `complaint.overdue.v1` with `apply`), else B has nothing that could leak. The small event builder of `analytics-breakdown.spec.ts` moves to `API/fixtures/statistics.ts`.

**The 5-minute memory.** `AN` remembers a structure for 5 minutes of its own clock; `setClock` shifts that clock, which keeps running. `partsOf` asks `catalog-service` directly and fills no memory of `AN`.

- A threshold set before the first summary of a city counts at once.
- A later change: `setClock` to `NOW` plus 6 minutes, and 12 minutes for the second change. Never set it back and expect a new read: the remembered entry then lies in the future and does not age.
- "Overdue now" comes from stored flags, so moving the clock does not change the counts.

**Order in the file:** AC-04, AC-05 (both at 20), then AC-03 last.

| Test | Content |
|---|---|
| `AC-04` | Platform admin, three periods by the five filter choices of the criterion: `alerts` equal to the same two, sorted |
| `AC-05` | Guest and resident 401, executor 403, the other three 200 with the same alerts; controller naming city B 400; exact keys of an alert and of `breakdown`; set of UUIDs in the body = city A, its districts, its departments. B's summary shows its own alert with 99 |
| `AC-03` | At 20 the two alerts, Roads department row 1 of 5; change to 24, move the clock, listed with 24; change to 25, move, only Lighting North. `structureOf(a)` gives Roads South 25 and every other unit 20 |

Answers go through `expectSchema('AnalyticsSummary')`. 3 new API tests.

## 5. Present tests, fixtures and mocks that change by design

None loses an assertion that the criteria still require.

| File | Change | Why |
|---|---|---|
| `SP/statistics-pages.stories.tsx`, `January` | `querySelector('svg:not(select ~ svg), img')` toBeNull **turns red**: the alert heading has an icon. Replace by the exact list: one match, the `flag` icon, `aria-hidden`, inside the alert h2; no `img` | Spec 4.3. Still exact: no chart or picture elsewhere |
| `SP/statistics-breakdown.stories.tsx`, `January` | List of level 2 headings gets the alert heading first (3 to 4, both languages); `page.lastIndexOf(headings[1])` becomes `headings[2]`, else it reads "Overdue now" and **turns red** | New part above the figures |
| `SP/statistics/story-data.ts` | `alerts` in every breakdown: `january` (Lighting North 1/2, Roads South 1/4; also seen by `march`, `thirdQuarter`), `inNorth` and `roadsInNorth` (the same two), `special` and `withoutComplaints` `[]` | Required field |
| `API/analytics-statistics.spec.ts`, AC-03 | Keys of `breakdown`: `['alerts', 'departments', 'districts']`. Set of IDs and row count 8 unchanged | Addition to 11c AC-03 |
| `tests/api/playwright.config.ts` | New project and `testIgnore` (section 4) | |
| `AN/src/infrastructure/http-catalog.spec.ts` | `right.units` gets a threshold, else the valid answer is refused | New checked field |
| `AN/src/domain/breakdown.spec.ts`, `AN/src/application/summary.spec.ts` | Units of the typed structures get a threshold | Types |
| `AN/test/contract/catalog.consumer.spec.ts` | Body and both exact expectations get 35 | Section 2 |
| `AN/test/contract/provider.spec.ts`, `GW/test/contract/analytics-stub.ts`, `analytics.consumer.spec.ts`, the portal pact spec, `CAT/test/contract/provider.spec.ts` | Section 2 | More checks |

**Exact counts searched in both statistics story sets, the other portal stories and `packages/ui`; these stay as they are:**

- `statistics-states` `Keyboard` 11 stops and `statistics-breakdown-states` `Keyboard` 7 buttons: with 2 alerts there is no button. `expectChoices` of `statistics-breakdown` lists all buttons of `special`, which has no alert.
- `WithoutBreakdown` takes the only `alert` role with `getByRole`: the "Unknown" sentence must not have that role.
- `state()` reads the first status region: the part stays outside it.
- `help-pages.stories.tsx` of both applications, `help.stories.tsx`, `articles.spec.ts`: no new article. `markdown.spec.ts`: still 26 files. `search.spec.ts`: at risk only if the new sentence matches a query.
- `icon.stories.tsx` lists its own names; `header`, `frame`, `frame-pages` stories, `access.spec.ts`, `queries.spec.ts`: no new entry, route or menu item.

**Must stay unchanged:** `AN/src/application/reference-figures.spec.ts`, `city-structure.spec.ts`, `AN/src/api/access.spec.ts`, `test/fixtures/reference-dataset.ts`, `CAT/src/api/access.spec.ts`, `analytics-breakdown.spec.ts` (only the builder moves), `analytics-outage.spec.ts`, `permissions/*`, `gateway-bypass.spec.ts`, `admin-thresholds.spec.ts`, the 11d sentences and first-steps tests of `help.spec.mjs`, `packages/ui`, `admin-panel`, `citizen-web`, `tests/perf`, `tools/backup`. Any other red test is a finding, not an edit.

## 6. May be claimed only in part

| AC | Claim only | Not shown |
|---|---|---|
| AC-02 | The rule over typed facts and structures; the hidden and deleted cases are unit only | Those cases against a real database |
| AC-05 | The roles and one foreign city with data | Cities beyond the two |
| AC-06 | Stand-in and set clock; the column in the pact and one changed value in the API test | A real stop or restart; a deleted department with a changed threshold in SQL |
| AC-07 to AC-09 | The page with typed answers | Page and server together in a browser; late or overlapping answers |
| AC-NFR-01 | axe, roles, names, widths, spacing, forced colours, focus; the open list in both languages through the part alone | Screen reader speech, 200% zoom; the page after a real "Show all" at 320 px in English (only the play assertions) |

Also unproven: the start order after an upgrade, an older `CAT` or `AN` beside newer code, the joint release with 11d, 11e-2 and 11e-3.

## 7. Deliberate breaks (P1)

Each made once by hand, seen red, reverted. No retries.

| AC | Break | Red in |
|---|---|---|
| AC-01 | `>=` for `>`; compare the rounded share; floating-point division of percentages | `domain/alerts.spec` |
| AC-03 | Count by department, not unit; use 20 for every unit; drop the column from `STRUCTURE` | `domain/alerts.spec` and `al.spec`; same; catalog pact and `al.spec` |
| AC-05 | Return the unit ID in an alert; drop the catalog's `WHERE p.city_id` | `al.spec` AC-05; catalog pact ("exactly these") |
| AC-06 | `?? 20` for a missing threshold; forget the last structure after a failure | `http-catalog.spec` and application (d); application (b) |
| AC-07 | Put the part inside the status region or give it `role="alert"` | `al.stories` `Shown` |

P2, cheap once: build the list from the filtered pairs (`al.spec` AC-04); total in the heading counts only the 5 shown (`ShowAll`).

## 8. Regression scope and commands

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped before an API run, `pnpm infra:up` once before contract and API. Never two API runs at the same time.

Build loop, narrowest first:

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm --filter analytics-service test:unit
pnpm --filter @msrp/i18n test:unit && node --test scripts/help.spec.mjs
pnpm --filter service-portal test:unit
pnpm test:contract
pnpm test:storybook statistics
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-alerts --no-deps --workers=1 root.setup analytics-alerts
```

Gate, once before acceptance and again only if code changed: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`; then `pnpm test:contract` beside `pnpm test:storybook`; then `pnpm test:api` alone (it exercises the new project order). A run with skipped tests is not a pass.

Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

Specialist pass (`risk.md`): accessibility, code and Storybook only.

## 9. Problems and criteria that cannot be tested as written

All four were settled before the approval: the orchestrator changed the wording of AC-NFR-01 (1) and AC-05 (2) and added 3 and 4 to spec 5.5.

1. **AC-NFR-01, "before and after Show all, in uk and en".** A story of the page cannot give the runner the open state in English (section 3, trap). Planned reading: the part alone, starting open, plus play assertions on the page. If the human wants the whole page, it cannot be shown with the present runner.
2. **AC-05, "so that the cities differ".** City B of the dataset has no active complaint (present AC-01 test: 0 of 0), so a threshold of 99 there changes nothing observable. The test adds one overdue complaint in B; the criterion stays valid.
3. **Spec 5.2, "both in the lists".** Today `breakdown.districts` keeps a hidden district only if a complaint names it, while an alert takes the district of the unit. The build has to add it; unit test 2 covers it.
4. **Spec 5.5** names neither the "no picture" assertion of `statistics-pages.stories.tsx` (11b says "no chart"; its story checks more) nor the heading index of `statistics-breakdown.stories.tsx`. Both are in section 5.

## 10. Counts

- New tests: unit 11 (one of them an entry of approved texts), contract 2 new interactions and 1 extended, API 3, Storybook 16 stories; integration 0, E2E 0.
- Primary layer per AC (11): unit 4 (AC-01, 02, 06, 10), api 3 (AC-03, 04, 05), storybook 4 (AC-07, 08, 09, NFR-01).
- Acceptance check: `ui` 0; `automated` 11.
- **E2E budget: 0.** Nothing for the Playwright agents.
