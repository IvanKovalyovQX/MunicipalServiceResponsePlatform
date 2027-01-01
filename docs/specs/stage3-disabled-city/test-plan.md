# Test plan: stage3-disabled-city (slice 12a-2)

Base `3cd195c`. Inputs: `spec.md`, `acceptance-criteria.md` (11, not locked yet), `risk.md`. Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`: helpers only stay type-correct), no browser journey, no `test:look`, no speed run, no browser tester, no CI. E2E budget 0. No suite was run for this plan.

Short paths: `GEO`, `CAT`, `CS`, `AS`, `IDS`, `GW`, `SP` as in the specification; `API` = `tests/api/src`, `CT` = `packages/contracts`, `BK` = `tools/backup`. New titles start with `stage3-disabled-city AC-NN` and the requirement IDs. File names marked "new" are proposals that follow the present structure.

## 1. Layer map

Where a row names several layers, they prove different behaviours of the criterion.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Statistics of a disabled city after a restart; refusals; export name | api; unit; contract; storybook | Restart and four services need the stack; the export file is built in the browser | `API/analytics-outage.spec.ts`; `AS` `http-cities.spec.ts`, `city-zones.spec.ts`; `AS/test/contract/geo.consumer.spec.ts`; `SP/src/statistics-export.stories.tsx` | automated |
| AC-02 | Platform admin's city choice | storybook; unit; contract | Page behaviour; session and cache key are pure functions; shape of the list | new `SP/src/disabled-city-choice.stories.tsx`; `session-clock.spec.ts`, `queries.spec.ts`; `SP/test/contract/consumer.spec.ts` | automated |
| AC-03 | Name, `enabled`, zone kept for staff; decisions refused; internal list values | api; unit; contract | Refusals and the three flags need real cities; "fresh service" and the clock are unit matters | new `API/disabled-city.spec.ts`; `IDS/src/infrastructure/geo-directory.spec.ts`; `IDS/test/contract/geo.consumer.spec.ts` | automated |
| AC-04 | Mark and request time on screen | storybook | Page behaviour | new `SP/src/disabled-city-names.stories.tsx`; `screens/requests.stories.tsx` | automated |
| AC-05 | Filter lists and who may read them; filter fields; failed read | api; storybook; unit; contract | Real catalog and session; page behaviour; role rule | `API/disabled-city.spec.ts`; `SP/src/complaints/list-layout.stories.tsx`; new `CS/src/application/staff-units.spec.ts`; `CS/test/contract/catalog.consumer.spec.ts`, `SP/test/contract/complaints.spec.ts` | automated |
| AC-06 | New zone reaches the date filter; public pages stay closed; absent city unpublished | api; unit; contract | Effect crosses `GEO` and `CS`; no city can be removed from the real list | `API/disabled-city.spec.ts`; new `CS/src/application/city-sync.spec.ts`, `CS/src/infrastructure/postgres-complaint-store.spec.ts`; `CS/test/contract/geo.consumer.spec.ts` | automated |
| AC-07 | Approval and role forms, guest and transfer forms | storybook | Page behaviour | new `SP/src/disabled-city-forms.stories.tsx` | automated |
| AC-08 | Help sentences and disable confirmation | unit; storybook | Files and texts; the dialog | `scripts/help.spec.mjs`, `packages/i18n/src/complaint-texts.spec.ts`; `apps/admin-panel/src/city-dialogs.stories.tsx` | automated |
| AC-NFR-01 | Internal routes, public reads stay closed, tokens | api; unit | Gateway, direct calls and logs need the stack; start-up checks are pure | `API/gateway-bypass.spec.ts`, `API/log-scan.spec.ts`, `API/disabled-city.spec.ts`; `GEO` and `CAT` `access.spec.ts`; four `settings.spec.ts` | automated |
| AC-NFR-02 | A failed list drops and changes nothing | unit | Only a stand-in can answer 404, 500, rubbish or nothing | `AS` `http-cities.spec.ts`, `city-zones.spec.ts`, `summary.spec.ts`; `IDS` `geo-directory.spec.ts`; new `CS/src/infrastructure/http-geo.spec.ts`, `city-sync.spec.ts` | automated |
| AC-NFR-03 | 360 and 1280 px, axe, keyboard, both languages | storybook | axe, widths and focus run there | parameters on the stories of AC-02, AC-04, AC-05, AC-07 | automated |

**Placement rules applied:** rules and mappings in unit; API shape between consumer and provider in contract; access, stored state and effects across services in API; page behaviour in Storybook. No check is planned twice.

**Permission matrix and speed reads.** No new gateway operation and no new public read: `/internal/...` is in `internal.yaml` and is not routed, and `StaffComplaintUnits` and `CityRef` only gain fields. So `API/permissions/matrix.ts` and `tests/perf/speed/reads.ts` **do not change**. If the build adds an operation to `api.yaml`, both must get it.

## 2. Unit and contract

**Unit.**

| Where | What |
|---|---|
| `GEO` `access.spec.ts` | Named callers: each of three tokens opens the internal list; none, wrong, gateway's: 401; service tokens do not open admin routes; a route with no rule stays refused |
| new `GEO/src/application/internal-cities.spec.ts` | `enabled` and `published` apart: disabled, enabled without a map, enabled with a map |
| `GEO`, `AS`, `IDS`, `CS` `settings.spec.ts` | Required, no default, distinct from the other tokens of the holder (AC-NFR-01). `AS` now has 4 tokens |
| `CAT` `api/access.spec.ts` | Filters route admits `complaint` only; each other caller 401 |
| `IDS` `geo-directory.spec.ts` | Set clock: internal list for display, every city of one answer remembered, 5 minutes; decisions read the public list and never return a display entry; "not found" marks stale, the next display reads again, a failed read keeps the name; fresh instance; 404, 500, invalid body, timeout are failures; with nothing known the ID with "—" and no mark, never `city: null` |
| `AS` `http-cities.spec.ts`, `city-zones.spec.ts`, `summary.spec.ts` | Internal URL and token; 404 and invalid body are `NO_ANSWER`, never `NOT_LISTED`; the known zone is kept; 503, not 404 |
| new `CS` `http-geo.spec.ts`, `city-sync.spec.ts` | Every failure throws and the store is not called; all pages are not needed (the list is not paged) |
| new `CS` `postgres-complaint-store.spec.ts` | With a stand-in client: `published` is written per city, never a fixed `true`; cities not listed become unpublished |
| new `CS` `staff-units.spec.ts` | Executor own units and full categories and districts; 502 for the whole answer |
| `SP` `session-clock.spec.ts`, `queries.spec.ts` | `/admin/cities` counts as activity; key differs from `['cities']` |
| `SP/src/statistics/export/report.spec.ts` | Only if the mark is added by a shared name function: the report gets the plain name |
| `scripts/env-file.spec.mjs` | The three tokens are generated and differ |
| `scripts/help.spec.mjs`, `packages/i18n` `complaint-texts.spec.ts` | AC-08; a new entry compares the two new texts of spec 4.7 |

**Contract.**

| Pact | Change |
|---|---|
| `AS` to `geo-service` | Public list replaced by `GET /internal/cities` |
| `IDS` to `geo-service` | New internal list; the public interactions stay for decisions |
| `CS` to `geo-service` | New internal list for the sync; the public list stays for new complaints |
| `CS` to `catalog-service` | New filters route (200, 404) |
| `SP` to `api-gateway` | Units with `categories` and `districts`; `me`, accounts, requests with `CityRef.enabled` and `timezone`; `GET /admin/cities` |
| `GW` to `complaint-service` and `identity-service`; their providers | The changed answers; stubs `complaint-stub.ts`, `identity-stub.ts` get the new fields |

Provider verification: `GEO` adds the real test token to requests for `/internal/` (its present filter handles admin requests only) and its stand-in list; `CAT` gets a state for the filters.

## 3. Storybook

Each story is played in `uk` and `en`; the runner takes axe A and AA and overflow at 360 and 1280. The disabled city has an 80-character name without spaces in the long-name stories.

| File | Stories |
|---|---|
| new `disabled-city-choice.stories.tsx` | Statistics and complaint filter for a platform admin: two pages, order, mark, choose, saved `cityId`, loading, failure with "Try again"; other roles never ask `/admin/cities` |
| new `disabled-city-names.stories.tsx` | Header, first page, account cards, requests: disabled (marked), enabled without a map (unmarked), request time in `Asia/Tokyo` |
| new `disabled-city-forms.stories.tsx` | Every case of the table in spec 4.5: choices, the sentence, unavailable button described by it, no unit list or "Try again", saving after an open city is chosen, "Reject", block, unblock, reset stay; guest form and transfer form |
| `complaints/list-layout.stories.tsx` | Filters from the units answer for a disabled and an open city, "Unrouted", district names in rows, 502 with chosen values kept and the list present |
| `statistics-export.stories.tsx` | Disabled city: screen marked, file says "Beta" |
| `admin-panel` `city-dialogs.stories.tsx` | New sentence of the disable confirmation |

Parameters as in 12a-1: `header`, `window` for dialogs, `forced`, `windows: SIZES`, `focusAt` on the keyboard and long-name stories.

## 4. API tests

**Data.** Every changed city comes from `ownCity()` and is closed in `afterAll`. A seeded city is never changed. Names carry a run marker.

**Setup order for City D (important).** While D is still enabled: rename it through the admin API; add categories K1 and K2 and disable K2; add a third district, hide it with `showDistrict(id, false)` and wait for the catalog; create the staff, the pending access request and the complaint. Only then disable it. `catalog-service` does not synchronise a disabled city, and `IDS` remembers a name for 5 minutes.

**Display cache.** After disabling, `/staff/me` may say `enabled: true` for up to 5 minutes. In AC-03 send the refused role change and approval **first**; they mark the entry stale (O-2). No fixed wait, and no test waits 5 minutes.

**City E** (enabled, no map release): `ownCity()`, create its staff member, then delete its `map_release` row by SQL (new helper in `fixtures/own-city.ts`). A role cannot be saved in a city that is not on the public list.

| File and project | Test | Content |
|---|---|---|
| new `disabled-city.spec.ts`, in `CHANGE_CATALOG` (`catalog-sync`) | AC-03 | 400 twice with `cityId` `INVALID`; `me`, accounts, requests; internal list for D, O, E; `CityRef` of E |
| | AC-05 | EX-D, CT-D, PA-D, PL with `cityId`, PA-O with and without `cityId`; guest and resident 401 |
| | AC-06 | Zone `Pacific/Kiritimati` if the Kyiv hour is 12 or later, otherwise `Pacific/Pago_Pago`, so that the dates differ; poll the filter; public reads 404, new complaint 404, author reads; enable, public reads answer |
| | AC-02 support | `GET /admin/cities` 200 with the session and origin of `servicePortal` |
| | AC-NFR-01 | Public reads of D, access request and new complaint refused, nothing saved; direct calls to the filters route with every catalog caller's token |
| `analytics-outage.spec.ts` (`analytics-outage`) | AC-01 | Disable own city, `stopAnalytics()`, `startAnalytics()`, then CT-D, PA-D, PL, EX-D, unknown ID; `timezone`, names in `breakdown` |
| `gateway-bypass.spec.ts` | AC-NFR-01 | `GET /internal/cities` on `GEO` with none, wrong, gateway, three service tokens; through the gateway 404; admin routes with the service tokens 401 |
| `log-scan.spec.ts` | AC-NFR-01 | Three tokens among the secrets; `stack/env.ts` sets them |

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `AS` `http-cities.spec.ts`, `geo.consumer.spec.ts`, `settings.spec.ts` | Internal list; one more token | Replaces `stage2-city-statistics` AC-05 (spec 5.6) |
| `IDS` `geo-directory.spec.ts`, `settings.spec.ts` | Display reads the internal list; "unknown is not remembered" is asserted for decisions | Spec 4.2, O-2 |
| `CS`, `GEO` `settings.spec.ts`; `CAT` `access.spec.ts` | New setting, new route | Additive |
| `scripts/help.spec.mjs` `stage1-emails D-08` | `complaints-portal-admin` `en`: "switched off" becomes "disabled" | Spec 4.7; `uk` unchanged |
| `help.spec.mjs` `stage2-help-statistics AC-01` | Approved article plus the new sentences, written out in the test; old spec folder untouched | Still an exact comparison. See section 8 |
| `help.spec.mjs` `stage3-cities AC-11`, `stage1-help-admin AC-06` | The replaced sentence written out | Replaced by spec 5.6 |
| `complaint-texts.spec.ts` `stage3-cities` entry | One row replaced | Same |
| `SP` `portal-story-kit.tsx`, `statistics/story-kit.tsx`, statistics stories that answer `/cities` for a platform admin | Answer `/admin/cities` | Same results asserted |
| `SP` `complaints/story-kit.tsx`, `port.ts` mocks, filter stories | Units answer carries categories and districts | Transfer stories keep the public lists |
| `SP` `screens/requests.stories.tsx` | Zone from `request.city.timezone` | Spec 4.2 |
| `BK/test/support/system-env.ts` | Three names in `TOKENS`, new settings | Without them `tests/perf/speed/contract-list.spec.ts` (every `_TOKEN` of `.env.example`) turns red; unit test, run it |
| `CS`, `IDS`, `AS` integration harnesses | New settings. **Type-checked only** | Unrun tests |

Help sentences must be added outside the sections "Deadline and priority" and "The list of complaints": `stage1-help-portal AC-08` compares those exactly. Any other red test is a finding, not an edit.

## 6. Build order

| Step | Work | Parallel |
|---|---|---|
| 1 | `CT`: `internal.yaml` 0.11.0, `api.yaml` 0.18.0, generated types. Three tokens in `.env.example`, `tests/api/stack/env.ts`, `system-env.ts`, `env-file.spec` | First, alone |
| 2A | `GEO`: domain test, route, guard, settings | 2A to 2F run together; each owns its folders |
| 2B | `CAT`: filters route, guard test | |
| 2C | `AS` and `IDS`: client tests and consumer pacts, then code | |
| 2D | `CS`: sync, store, units; two consumer pacts | |
| 2E | `SP` with i18n and stories; portal pact; panel dialog story | |
| 2F | Help, its tests, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `README.md` upgrade order | |
| 3 | Provider verifications (`GEO`, `CAT`), gateway stubs and pacts | After 2A to 2E |
| 4 | API tests | After 3; one run at a time |
| 5 | Full gate | Last |

## 7. Commands

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped before any API run, `pnpm infra:up` once (it also adds the tokens to `.env`). **Never two API runs at the same time**, and `prepare:stack` before each.

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm --filter geo-service test:unit && pnpm --filter catalog-service test:unit
pnpm --filter analytics-service test:unit && pnpm --filter identity-service test:unit
pnpm --filter complaint-service test:unit && pnpm --filter service-portal test:unit
pnpm --filter @msrp/i18n test:unit && pnpm --filter perf-tests test:unit
node --test scripts/*.spec.mjs
pnpm test:contract
pnpm test:storybook disabled-city   # also: list-layout, requests, statistics, complaints, city-dialogs, help
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup disabled-city admin-cities
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-outage --no-deps root.setup analytics-outage
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=api --no-deps root.setup gateway-bypass staff permissions
```

Before the review (critical lane), once, in full:

```bash
pnpm lint && pnpm typecheck && pnpm test:unit
pnpm test:contract      # may run beside test:storybook
pnpm test:storybook
pnpm test:api           # alone; includes log-scan
```

A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Deliberate breaks** (P1, each once by hand, seen red, reverted):

| AC | Break |
|---|---|
| AC-01 | `AS` reads the public list again |
| AC-03 | Decisions accept the display entry; `enabled` is filled from `published` |
| AC-06 | The store writes `published = true` for every listed city |
| AC-NFR-01 | The internal route is declared open; it accepts the gateway token |
| AC-NFR-02 | `IDS` treats 404 as "no city"; `AS` answers an invalid body with an empty list |

**Regression scope:** statistics API tests, staff sign-in and accounts, access requests, staff complaint list and filters, public complaint reads and submission, catalog internal reads (units, structure), gateway bypass, permission matrix, log scan, help, i18n texts, speed unit tests.

**Specialist passes** (`risk.md` section 2), by reading code and tests only. Security: guard before any read, default refusal, one token per caller, not routed, city from the session, tokens not logged, public lists unchanged. Accessibility: mark inside accessible names, reason tied to the button, long names at 360 px, no axe opt-out.

## 8. Cannot be proven as written, and what stays unproven

1. **AC-06 "within 1 minute".** The test stack synchronises every second. The API test proves the effect, not the bound at the default interval.
2. **AC-04 "No text of these pages says that a change takes effect immediately".** A story can check only the strings it renders, against named words.
3. **AC-04 "with the browser in another zone".** The runner's zone is that of the machine. The story proves it on any machine that is not at Tokyo time.
4. **AC-NFR-03 "every control works by keyboard".** Synthetic key events do not move a native select. Shown: reached by Tab, with visible focus.
5. **AC-06 "A city that the internal list does not hold becomes unpublished".** Stand-in client only; the SQL itself is not run for this case.
6. **AC-03 "a freshly started identity-service".** Unit only (new instance); no test restarts `identity-service`.
7. **AC-NFR-02.** Stand-ins only; no running service is given a failing `GEO`.

**Wording to correct before locking** (criteria not edited):

- **AC-07** "enabled cities" (twice) and spec 4.5 "open cities". The forms list the public list, which lacks an enabled city without a map, and the server refuses a role there. Read as "cities of the public list". The same case contradicts spec 4.2 "its forms are not blocked": for a portal admin or account of such a city the save answers 400. Say what is meant.
- **AC-NFR-02** "keeps its name, `enabled`, zone and `published` value": no service holds all four (`AS` zone; `CS` zone and `published`; `IDS` name, `enabled`, zone). Should say "what it holds". `CS` keeps its copy in the database, so "freshly started ... with nothing known" does not apply to it after a first sync, and no result is stated for an empty copy.
- **AC-08 and "What replaces earlier criteria"** do not name `stage2-help-statistics` AC-01 (the article is "the whole approved text"), which the new sentences change. Its test fails by design. The D-08 sentence of `stage1-emails` (spec and test) also changes. Spec 5.6 says no other locked criterion changes.
- **AC-05** "an inactive district is not listed" needs a third district, which "Test conditions" (two) do not give, and it holds as of the last catalog synchronisation before disabling: a disabled city is not synchronised.
- **AC-NFR-01** "with each caller's token" for the filters route: say "each caller of `catalog-service`".

**Also unproven:** all of spec 7.2; the 5 minutes on a running stack; the portal as a whole in a real browser; speech of a screen reader; the upgrade order and going back; deployed token values.

## 9. Test data and environment

Local test stack only (`*_api` databases). New settings `GEO_ANALYTICS_TOKEN`, `GEO_IDENTITY_TOKEN`, `GEO_COMPLAINT_TOKEN`. Roles: executor, controller, portal admin of D, portal admin of O, platform admin, resident, guest. No credentials in code.

## 10. Counts

- Primary layer per criterion (11): api 5 (AC-01, AC-03, AC-05, AC-06, AC-NFR-01), storybook 4 (AC-02, AC-04, AC-07, AC-NFR-03), unit 2 (AC-08, AC-NFR-02); contract, e2e, acceptance-only and integration 0 as primary.
- Acceptance check: `ui` 0, `automated` 11 (owner's rule: no browser testers).
- New files: 1 API spec, 3 story files; 5 pacts extended from their consumers, plus the gateway's.
- **E2E budget: 0.** Nothing for the Playwright agents.
