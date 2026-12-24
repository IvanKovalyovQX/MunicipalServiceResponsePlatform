# Test plan: stage1-catalog

Tier: critical. Inputs: `acceptance-criteria.md` (40 criteria: AC-01 to AC-34, AC-NFR-01 to AC-NFR-06, not approved yet), `spec.md`, `risk.md`, `docs/app-core/TESTING.md` and the existing tests. Planned only: nothing here has been run.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a second behaviour proved elsewhere. All paths are planned unless marked "exists".

| Key | Path | Runs against |
|---|---|---|
| `U-CAT` | `services/catalog-service/src/domain/` | Nothing external |
| `I-CAT` | `services/catalog-service/test/integration/` | In-process catalog app, own database per file, HTTP geo stand-in |
| `U-ID` | `services/identity-service/src/` | Nothing external |
| `I-ID` | `services/identity-service/test/integration/` | In-process identity app, own database, geo and catalog stand-ins |
| `U-PORT` | `apps/service-portal/src/` | Nothing external |
| `SB` | `apps/service-portal/src/screens/*.stories.tsx` | Built Storybook, axe, 360 and 1280 px, `uk` and `en` |
| `API` | `tests/api/src/` | Full stack through the gateway, seeded test cities |
| `API-SYNC` | `tests/api/src/catalog-sync.spec.ts` | Full stack, a city of its own, runs after the `api` project |

### Catalog content

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Categories, departments, units, routes per city | integration | Rows in two cities; no API for departments or routes. Split: initial data tables and route rule, `U-CAT` | `I-CAT/initial-data.spec.ts`; `U-CAT/initial-data.spec.ts` |
| AC-02 | Settings and rejection reasons | integration | Database rows are the only reader in this step. Also: unknown key and negative value refused (DF-06) | `I-CAT/initial-data.spec.ts` |
| AC-03 | Unit list, order, paging, IDs | api | Public contract through the gateway after the move. Split: ID formulas and snapshot, `U-CAT` | `API/catalog.spec.ts`; `U-CAT/ids.spec.ts` |
| AC-04 | Categories with disabled mark | integration | Needs a changed row; the shared API cities stay untouched (DF-17). Split: five items through the gateway, `API` | `I-CAT/public-reads.spec.ts`; `API/catalog.spec.ts` |
| AC-05 | 404 and 400 on hostile parameters | api | Public error contract through gateway and pipe | `API/catalog.spec.ts`; `I-CAT/public-reads.spec.ts` (walk with a deactivation) |
| AC-06 | Disabled city: 404, data stays | integration | City state comes from the stand-in; rows read directly | `I-CAT/sync.spec.ts` |
| AC-07 | No change API, no config reads | api | Gateway routing is what is proved; row counts read from `catalog_api` | `API/catalog.spec.ts` |

### Learning cities and districts

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-08 | New district gets units and routes | integration | Sync writes and public read. Split: default interval 60 s, settings unit test; real geo, `API-SYNC` | `I-CAT/sync.spec.ts`; `services/catalog-service/src/settings.spec.ts` |
| AC-09 | Rename keeps IDs | integration | Upsert rule. Split: new name on the staff page, `I-ID` | `I-CAT/sync.spec.ts`; `I-ID/catalog-names.spec.ts` |
| AC-10 | Hide and restore a district | api | The one chain that no lower layer proves: real `geo` status, real sync, public list. Uses its own city | `API-SYNC`; `I-CAT/sync.spec.ts` (rows kept) |
| AC-11 | All cities disabled, then back | integration | Cannot be done on the shared stack | `I-CAT/sync.spec.ts` |
| AC-12 | Failed reads change nothing | integration | Faults injected over HTTP: see F6. Split: decision table, `U-CAT` | `I-CAT/sync-failures.spec.ts`; `U-CAT/sync-rules.spec.ts` |
| AC-13 | First start with geo down: 503, then ready | integration | Readiness and startup order on an empty database. Split: form never says "no units" when the load failed, `SB` | `I-CAT/readiness.spec.ts`; `SB` request access |
| AC-14 | Restart with geo down still serves | integration | Stored mark; second app on the same database | `I-CAT/readiness.spec.ts` |
| AC-15 | Later changes are never undone | integration | Repeated runs over edited rows | `I-CAT/initial-data.spec.ts` |
| AC-16 | Half-given initial data is rolled back | integration | Real transaction with a renamed table | `I-CAT/initial-data.spec.ts` |
| AC-17 | Two instances, no duplicates | integration | Advisory lock and unique constraints need two app instances on one database | `I-CAT/sync-concurrency.spec.ts` |

### Staff and inactive units

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-18 | Inactive unit listed, session kept | integration | Staff views over stored IDs; `staff_role` compared. Split: marked in both languages, `SB` | `I-ID/inactive-units.spec.ts`; `SB` home, staff |
| AC-19 | Add a unit, keep the held inactive one | integration | Saved rows are the risk. Split: ticked, marked, hint, no other E unit, `SB` and `U-PORT` | `I-ID/inactive-units.spec.ts`; `SB` staff; `U-PORT/unit-options.spec.ts` |
| AC-20 | Unchanged save keeps; removed is gone | integration | Persistence and refusal. Split: reopened form, `U-PORT` | `I-ID/inactive-units.spec.ts`; `U-PORT/unit-options.spec.ts` |
| AC-21 | Inactive unit refused on request, approval, change | integration | Needs an inactive unit; also proves no row or audit entry. Split: form offers only the listed units, `SB` | `I-ID/inactive-units.spec.ts`; `SB` request access |
| AC-22 | Pending request with an inactive unit | integration | Refusal, still pending, then approval. Split: untick, choose, submit and error, `SB` | `I-ID/inactive-units.spec.ts`; `SB` requests |
| AC-23 | "Held" means same role, city and unit | unit | Pure assignment rule, table of cases. Split: controller change removes rows, `I-ID` | `U-ID/domain/role-rules.spec.ts` (exists, extend); `I-ID/inactive-units.spec.ts` |
| AC-24 | Stale second tab does not restore | integration | The server decides; assert refusal of the stale set and unchanged rows | `I-ID/inactive-units-concurrency.spec.ts` |
| AC-25 | Unit unknown to the catalog is kept | integration | Stored ID that the stand-in does not return. Split: "Unknown unit" checkbox, `SB`; recreated database, acceptance | `I-ID/inactive-units.spec.ts`; `SB` staff |
| AC-26 | Catalog down with no cached answer | integration | `UNCHECKED` entries, 502, rows unchanged after recovery. Split: Save unavailable and message, `SB` | `I-ID/catalog-down.spec.ts`; `SB` staff |
| AC-27 | Down and hanging: what still works, in 5 s | integration | Controlled hang; timed calls; real HTTP directory against a silent port. Split: gateway keeps sign-in and map, `services/api-gateway/test/integration/dependency-down.spec.ts` (exists, extend) | `I-ID/catalog-down.spec.ts` |
| AC-28 | Disabled city: units inactive, block works | integration | City state from the stand-ins | `I-ID/inactive-units.spec.ts` |
| AC-29 | Geo down: names shown, save 502 | integration | Two upstreams fail separately. Split: public reads 200, `I-CAT/readiness.spec.ts` | `I-ID/geo-down.spec.ts` (exists, change) |
| AC-34 | Catalog database down and back | integration | Forced outage needs an own database | `I-CAT/database-outage.spec.ts` |

### Installations, documentation

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-30 | Upgrade keeps IDs, list and staff rows | acceptance-only | Needs the previous release's volume and Kyiv. Split: golden list captured from the old code, `U-CAT` | Acceptance, section 6.3; `U-CAT/ids.spec.ts` |
| AC-31 | Second `env:start` changes nothing | acceptance-only | Script behaviour on a real installation. Split: restart and repeated runs, covered by AC-15 | Acceptance |
| AC-32 | API tests leave development data alone | acceptance-only | Compares the development database. Split: every database URL and service URL of the stack is overridden, `node` spec | Acceptance; `tests/api/stack/env.spec.ts` with a `test:unit` script |
| AC-33 | Help text in `uk` and `en` | acceptance-only | Documentation review | Acceptance |

### Non-functional

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-NFR-01 | p95 under 500 ms | acceptance-only | Kyiv and 100 accounts; noisy as a PR gate. Split: upstream calls per staff list do not grow with rows, `I-ID` | Acceptance, `tests/perf/catalog-reads.mjs`; `I-ID/catalog-down.spec.ts` |
| AC-NFR-02 | Two credentials, `/internal` closed | api | Real ports and gateway paths | `API/gateway-bypass.spec.ts` (exists, extend) |
| AC-NFR-03 | No secrets in logs; failed runs logged | api | Scans the logs of the real processes. Split: failure lines and no body or token during faults, `I-CAT` | `API/log-scan.spec.ts` (exists, extend); `I-CAT/sync-failures.spec.ts` |
| AC-NFR-04 | New texts in the chosen language | storybook | The runner already fails on text of the other language | `SB` staff, requests, home |
| AC-NFR-05 | Accessible name, keyboard, error and focus | storybook | `play` with keyboard and assertions on name, description and focus; axe. Split: screen reader and visible focus, accessibility pass | `SB` staff, requests |
| AC-NFR-06 | 360 px with inactive and unknown units | storybook | Runner fails on overflow; long names in fixtures. Split: clipping and overlap, accessibility pass | `SB` home, staff, requests, request access |

## 2. Placement rules and supporting tests

- Rules (IDs, activity, sync decisions, assignment): `unit`. Database, transactions, locks, sync, staff views: `integration`. Public errors, access, routing, logs: `api`. Form states: `storybook`.
- Design requirements on the implementation: a sync run is callable without waiting for the interval; time comes from `Clock`; the unit options of a form (held, offered, marked, numbered unknown, whether Save is allowed) are pure functions of props; `HolderDetails` decides "could not be loaded" from `state`, not from an empty list.
- Titles start with the AC-ID and requirement ID.

### 2.1 Failure modes of `risk.md` section 2

| Risk | Proof |
|---|---|
| F1 blocked approval | `U-PORT` options (every selected ID has a checkbox); `SB` requests: untick, choose another, approve; `I-ID` AC-22 |
| F2 save drops units | `I-ID` rows before and after; `U-ID` views when the lookup fails; `SB` Save unavailable (AC-26) |
| F3 unknown unit | `I-ID` AC-25 |
| F4 retention scope | `U-ID` table: other city, other person, new role, pending request's unit, cross-city move; `I-ID` AC-21, AC-23 |
| F5 stale retained set | `I-ID` AC-24: the catalog stand-in pauses the lookup, another change removes the unit, then released: 400, unit not restored. Also two concurrent approvals of one request still give one account |
| F6 wrong hiding | `I-CAT/sync-failures.spec.ts`: failure on page 2 of cities and of districts, timeout over 3 s, 500, connection refused, non-JSON, wrong shape, 404 for a listed city, one city fails while the next is applied. Every case compares all rows |
| F7 truthful empty | `I-CAT`: no cities, and no districts, then full: same IDs, names, routes |
| F8 overlapping runs | `I-CAT/sync-concurrency.spec.ts`: a slow run plus a second one (skipped, no write); concurrent first runs |
| F9 half initial data | AC-16, AC-15 |
| F10 drift | Move `units.spec.ts` with the same inline snapshot; golden list of section 6.3; add category and department ID snapshots |
| F11 paging | `I-CAT/public-reads.spec.ts`, AC-05: page size 1 with a deactivation between pages (no repeat, no skip); inactive unit as cursor; well-formed cursor of an unknown ID gives 400. Same for categories |
| F12 readiness | AC-13, AC-14; a city never read answers 503 on public and internal reads, never 404 or empty |
| F13 outage spreads | AC-27, AC-29; controller and portal admin requests and approvals make no catalog call |
| F14 development data | `tests/api/stack/env.spec.ts`; AC-32 |
| F15 upgrade does not start | `scripts/env-file.spec.mjs` (exists, extend): catalog variables and secrets. `ensure-databases` and `db:migrate` run on every `test:api`; the existing volume only at acceptance |
| F16 internal surface | AC-NFR-02; `API/catalog.spec.ts` validates closed schemas and exact keys; `I-CAT` internal read shape |

### 2.2 Spec behaviour without a criterion

| Spec | Proof |
|---|---|
| 4.6 form reloads the list after a refusal | Wiring in `staff-pages.tsx`; no story reaches it: acceptance (AC-22, AC-24) |
| 4.6 "no units yet" only for an empty answer | `SB` request access: empty, loading and failed |
| 5.8 last answer only when the catalog cannot be asked | `U-ID/infrastructure/catalog-directory.spec.ts`: fresh first, cached on failure, `UNCHECKED` without one, decisions never cached, 3 s limit |
| 5.10 one outcome line per run | `I-CAT/sync-failures.spec.ts` |
| DF-08 missing setting | **Not testable now:** the reader comes in step 5 |

### 2.3 Contract and matrix

- New pacts: gateway to catalog (units, categories, 404, 503), catalog to geo (cities, districts, 404), identity to catalog (internal units, 404, 503). Provider verification in `services/catalog-service/test/contract/`.
- `turbo.json`: add `catalog-service#test:contract` after `api-gateway` and `identity-service`; `geo-service#test:contract` also after the catalog. Run from a tree without `pacts/`.
- `check:generated`; OpenAPI diff: one new path, `StaffUnit` replaces `Unit` in three staff schemas, `Unit` unchanged.

### 2.4 Existing tests that must change

No assertion may be removed without an equal or stronger replacement in the same change.

| Existing test or fixture | Change | Why, and what keeps it strict |
|---|---|---|
| `log-scan.spec.ts` exact file list | Add `catalog-service.log` | New process. The list stays exact and the log must be longer than 100 characters. Add the catalog tokens and database passwords to the searched values |
| `gateway-bypass.spec.ts` identity loop | Exclude exactly `/cities/{cityId}/units` and `/categories` by full path; add a catalog loop that requires 401 for them without and with invented headers; assert identity no longer answers 200 for units | The routes moved. Widening the exclusion regex alone would drop the check |
| Same file, internal addresses | Add `/internal/cities/{id}/units`, direct and through the gateway | New internal route |
| `geo-service` `provider.spec.ts` consumer list | Add `catalog-service` | New consumer; the list stays explicit |
| Identity `geo.consumer.spec.ts`, `geo-directory.spec.ts` | Districts interactions and derived units leave; city existence and names stay | Identity derives no units. Unit interactions move to the identity-to-catalog pact |
| Identity `harness.ts` | Fixed unit lists without `unitsOf`; a catalog stand-in with active flag, unknown ID, down, hang, pause and call count; `geoIsDown` stays | The derivation is deleted from identity |
| Identity `units.spec.ts` | Moves to `U-CAT`, snapshot value unchanged | A changed snapshot means stored roles dangle |
| Identity `access.spec.ts` paged units | Moves to `I-CAT` with the same equality | Delete only after the new one passes |
| Identity `geo-down.spec.ts` | `units: []` becomes the exact `ACTIVE` entries with names; city dash stays; the unit-less case moves to `catalog-down.spec.ts` as one `UNCHECKED` entry per stored ID | Behaviour changed (DF-09, spec 4.4) |
| Identity `two-factor`, `access-requests`, `provider.spec.ts`; `staff.spec.ts` AC-38 | Add `state: 'ACTIVE'` to expected units | `StaffUnit`; tighter |
| `staff.spec.ts` AC-31 | Unchanged: exactly 10 | DF-17 |
| Permission matrix `matrix.ts` | Add `op('GET /cities/{cityId}/categories', PUBLIC)`; units row unchanged | `completeness.spec.ts` fails without it |
| Gateway `app.spec.ts`, `test/integration/harness.ts`, `provider.spec.ts`, `identity-stub.ts`, `identity-routes.ts` users | Third upstream; the units answer moves from the identity stub to a catalog stub; staff answers get `state`; assert units reach the catalog with its credential and no cookie | New owner |
| Portal `consumer.spec.ts`, `assignment.spec.ts`, `story-kit.tsx` | Staff responses carry `state`; the public units list stays `Unit` | `StaffUnit` |
| Portal story `UnitsNotLoaded` | Executor with `UNCHECKED` entries instead of `units: []`; same text expected, plus Save unavailable | New rule, stronger |
| `tests/api/stack/env.ts`, `prepare.ts`, `services.ts`, `playwright.config.ts` | Catalog variables, port 4005, `catalog_api`, short sync, start after geo and wait for ready; `catalog-sync` project after `api`; `log-scan` after both | Spec 5.9; risk F14 |
| `scripts/ensure-databases.mjs` | Add `catalog` | Creates the three databases |

## 3. E2E budget

**No new journey.** The repository keeps its five (`tests/e2e`). `risk.md` F1 asks for an e2e approval of a request with an inactive unit; it is not needed: the server sequence is proved by `I-ID` AC-22, the form by a stateful story with keyboard `play`, the data flow between services by pacts and `API-SYNC`. The remaining gap is page wiring (refetch after a refusal), checked at acceptance. A browser journey would have to hide a district in the shared stack and wait for a sync. Nothing goes to `playwright-test-planner` or `playwright-test-generator`.

The existing journey "from an access request to the portal" (`sign-in.spec.ts`) is regression: it ticks a unit that now comes from the catalog.

## 4. Test data and environment

- **Hidden districts.** `I-CAT`: the geo stand-in drops a district. `I-ID`: the catalog stand-in sets `active: false` or omits the ID. `API-SYNC`: SQL on `geo_api` for its own city only. Acceptance: `HIDDEN` in the `geo` database, restored afterwards.
- **Geo stand-in** (new, catalog): a real HTTP server with mutable cities and districts, small page size, and faults per path (status, delay, bad body, refused).
- **Catalog stand-in** (identity harness): as in section 2.4.
- **Second city.** `API` uses the seeded cities A and B (`SEED_SECOND_CITY`), read-only for catalog and geo data.
- **Own city (`API-SYNC`):** inserted into `geo_api` with two districts and a map release, unique name, disabled at the end. It is the only geo data a test changes.
- **Databases:** `catalog_test` base with one database per file (as identity does); `catalog_api` recreated by `prepare.ts`. Never `catalog`.
- **Staff:** created per test through existing fixtures; AC-27 needs a third pending request.
- **AC-NFR-01:** Kyiv and 100 accounts inserted on a disposable local stack, not through rate-limited forms.
- **No** e2e run against a shared environment. No new npm package.

## 5. Regression scope

Rerun before hand-off: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, `test:integration`, `test:api`, `test:e2e`, `test:storybook`, `build`, contracts `check:generated`, plus the manual upgrade of section 6.3.

| Existing behaviour | Guard |
|---|---|
| Access request, approval, role change, audit entries with unit IDs | `staff.spec.ts`, identity integration |
| Staff sign-in, block, unblock, 2FA reset during outages | `geo-down`, `outages`, new `catalog-down` |
| Public unit list: names, order, paging | Golden list, `API/catalog.spec.ts`, portal and gateway pacts |
| Gateway routing, CSRF, dependency outages | `app.spec.ts`, `upstream.spec.ts`, gateway integration |
| Geo provider for gateway and identity | Contract run |
| Permissions and bypass | `permissions.spec.ts`, `completeness.spec.ts`, `gateway-bypass.spec.ts` |
| Unchanged: `AccessGuard`, `openDatabase` behaviour if moved to `service-kit` | Identity integration, unit |
| Maps, resident journeys | `map.spec.ts`, e2e |

## 6. Acceptance, specialist passes, upgrade

### 6.1 Acceptance (testers, through the applications and SQL; no code suites)

- AC-30 to AC-33, AC-NFR-01.
- With real services: freshness within 2 minutes with default settings (AC-08 to AC-11); outages and restarts (AC-12 to AC-14, AC-26, AC-27 with `kill -STOP`, AC-29); inactive units on the screens in both languages (AC-18 to AC-22, AC-24, AC-28); recreated catalog database (AC-25); reload of the list after a refusal.
- Exploratory charters of `risk.md` section 6.

### 6.2 Required passes (local or test stack only)

- **Security:** `risk.md` 3.1 items 1 to 6: role and city matrix on role change and approval including concurrency; guest request with inactive, foreign and random IDs; each credential opens only its routes, encoded paths included; moved guards unchanged; hostile `cityId`, `cursor`, `limit`; logs under forced database and upstream failures.
- **Accessibility:** WCAG 2.2 AA on the changed staff screens, `uk` and `en`, 360 and 1280 px: `risk.md` 3.2 points 1 to 5, screen reader output, visible focus, a form where every held unit is inactive, several unknown units.
- **No performance pass** (`risk.md` 3.3); AC-NFR-01 is a simple measurement at acceptance.

### 6.3 Build-time checks on existing installations

1. **Before** the old derivation is removed, on the previous release: save the full `GET /cities/{id}/units` answer for Kyiv and the test city (the test city one as a fixture for `U-CAT`), and the rows of `staff_role` and `access_request`. Prepare an executor with two units and a pending request. Also hide one district with a held unit, on a second run.
2. Upgrade with `pnpm env:start`, no volume deleted: variables added, `catalog` databases created, migrated, filled; identical list within 2 minutes; identity rows unchanged; units 503 only until the first run.
3. Run `pnpm env:start` again (AC-31). `pnpm dev` alone on an old `.env` stops at a missing variable.
4. Review the change: no migration of `identity` or `geo` tables, no deletion; no upstream call inside the identity transaction.

## 7. SPEC-ISSUEs

SI-1 to SI-5 (AC-13, AC-29, AC-05, DF-15, AC-27) were corrected in the criteria and the specification before approval. SI-6 (AC-24): either outcome of the second tab is accepted, because it depends on whether that tab has loaded the change; the stored units are fixed. Partial and invalid answers (F6), the change during a save (F5), paging during a deactivation (F11) and the database outage are now part of AC-12, AC-24, AC-05 and AC-34.

## 8. Totals

| Layer | Criteria |
|---|---|
| unit | 1 |
| integration | 25 |
| contract | 0 |
| api | 6 |
| storybook | 3 |
| e2e | 0 |
| acceptance-only | 5 |
| **Total** | **40** |

E2E budget: 0 new journeys, five in the repository.
