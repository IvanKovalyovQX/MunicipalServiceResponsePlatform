# Risk triage: stage1-catalog

**Tier:** critical. Written while the spec was being written, without reading it; no acceptance criteria existed. Based on the request, the reconciliation (D1-D6), both BA reviews, `docs/app-core/` and the code. Re-checked by the orchestrator against the specification and criteria on 2026-12-24: every scenario of section 2 has a test in `test-plan.md` 2.1, and every point of section 4 is settled there. Freshness is 2 minutes, not 5.

References: "tech F1-F8" = `reviews/ba-technical.stage1-catalog.md`; "D1-D6" and "P1-P12" = reconcile and business defaults. `identity/` = `services/identity-service/src/`, `portal/` = `apps/service-portal/src/`. Code reading only: nothing was run.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | Executor scope is validated against the unit list (`identity/application/staff-scope.ts:33-45`); it gets a new upstream, a new inactive state and a new internal credential |
| `pii` | no new data | The catalog holds no personal data. The changed staff screens already show name and email (`portal/screens/holder-details.tsx`); log-scan must cover the new service |
| `money` | no | Nothing billed; complaint limits are stored, not enforced |
| `data-integrity` | yes | New database; permanent unit IDs (`identity/domain/units.ts:5,34-35`) referenced by `staff_role.unit_id` and `access_request.unit_ids`; background synchronisation that deactivates rows; once-only initial data |
| `external-input` | low | New public reads with `cityId`, `cursor`, `limit`; the catalog consumes `geo-service` payloads |
| `perf` | low | New background polling and a second identity upstream inside the gateway's 5 s (`identity/infrastructure/geo-directory.ts:19,36-40`; `services/api-gateway/src/upstream.ts:34`). Volumes are tens of rows |
| `ui` | yes | Staff list, request approval, role form, home screen: inactive units (D2) |
| `public-contract` | yes | `GET /cities/{id}/units` changes owner (`packages/contracts/openapi/api.yaml:46`); new `/cities/{id}/categories`; new internal lookup; `Unit` is closed to extra fields (`api.yaml:1006-1014`) |

## 2. Failure scenarios

| # | Scenario | Stake | Check that should catch it |
|---|---|---|---|
| F1 | **An invisible inactive unit blocks approval.** The role form takes its values from the holder's units (`portal/assignment.ts:25`) and its options from the public list, which omits inactive ones. `CheckboxGroup` keeps a value with no option (`packages/ui/src/fields.tsx:180-187`). A pending request with such a unit is refused (no new staff), and the approver cannot untick what is not shown. `ba-technical` section 8 says another unit can be chosen: the code does not support that | Request stuck, only rejection or a role or city detour works | Portal test and e2e: approve a request whose unit became inactive by unticking it and choosing another |
| F2 | **Saving a role drops held units.** Any path that gives the form fewer units than identity stores loses them on save: the lookup returns active units only; the lookup fails and returns `units: []` (`identity/application/staff-views.ts:26,35`) while the public list works; identity's display cache is older than the public list | Executor loses access; only the audit log remembers | API test: hold an inactive unit, change another unit, compare `staff_role` rows. Component test: lookup failed, save must be blocked or keep the IDs |
| F3 | **A held unit unknown to the catalog.** Districts hidden before the first synchronisation, or a recreated catalog database, give no unit row at all (geo lists active districts only, `postgres-map-catalog.ts`). F1 and F2 then happen again, and D2 cannot be kept from catalog data | Exactly the defect this step fixes | Identity integration test with a stored unit ID the catalog does not return: retained on save, shown as a placeholder |
| F4 | **Retention rule too wide or too narrow.** "Inactive is allowed" must mean only units this staff member already holds, same role `EXECUTOR`, same city. A pending request's units are not held. Also: unit of another city, inactive unit added to another person | Access to another city or a dead unit given anew | Table-driven domain tests of `assign` (`identity/domain/roles.ts:46-57`) and API tests for each refusal |
| F5 | **Stale retained set.** `resolveAssignment` runs before the transaction, on a target read without a lock (`identity/application/staff-administration.ts:100-116`). A concurrent role change that removed the unit is overwritten | Removed access comes back | Re-check against the target locked inside the transaction; integration test with two concurrent changes |
| F6 | **Synchronisation hides units wrongly.** Partial pagination, timeout, non-2xx, unexpected body, a 404 for a city just listed, or a wrong `GEO_SERVICE_URL` read as "no districts" | Every unit of a city inactive; no new staff or complaints | Unit tests with a fake geo for each case: no write unless every page of that scope was read and validated |
| F7 | **A truthful empty answer.** A migrated but not imported geo database answers 200 with no cities | All units inactive until the import; reversible | Integration test: empty, then full again, same IDs, names, routes. The spec decides whether empty is applied |
| F8 | **Overlapping or out-of-order runs** (slow run, two instances) apply an older snapshot or insert twice | Units flap; duplicate seeding | Non-overlapping runs or a lock; concurrent first-run integration test; unique (department, district), (category, district) |
| F9 | **Half-given initial data.** A crash between categories, units, routes and settings, with the "given" mark set or not | Missing routes or settings for ever, or values overwritten on restart | One transaction with the mark; test kill and rerun, and rerun after a value was changed in the database (P1) |
| F10 | **IDs, names or order drift.** Unit ID derived from the department's ID instead of `<districtId>:<code>`; department ID not by sign-in spec 5.3; a rename not propagated; `name` composed differently | Stored roles dangle | Keep the snapshot (`identity/domain/units.spec.ts`); golden comparison of the whole public list before and after the move |
| F11 | **Paging skips or repeats.** Today an unknown cursor restarts at item 0 (`identity/api/staff-admin.controller.ts:47-48`). Copied to the catalog, a unit that turns inactive between pages duplicates the list or loops identity's and the portal's page walk | Wrong unit list, hang | Keyset on a stable total order; test page size 1 with a deactivation between pages |
| F12 | **Readiness or first-run answers wrong.** Never synchronised answered as 404 or empty 200; "synchronised once" kept in memory, so a restart during a geo outage makes a filled catalog unready | Portal says the city has no units; assignment down with geo | Tests: fresh database with geo down gives 503; filled database restarted with geo down still serves |
| F13 | **Catalog outage spreads.** It hides city names too, fails controller or portal admin approval, rejection, blocking or staff sign-in; or a hang pushes identity past 5 s | Staff cannot work | Integration tests with the catalog down and hanging, beside `geo-down.spec.ts`. `access-requests.ts:45` must use geo only |
| F14 | **Tests write to development data.** The API stack must override the catalog database URL, service URL, port and tokens (`tests/api/stack/env.ts:32-58`) and recreate `catalog_api` (`prepare.ts:29`). A missed `CATALOG_SERVICE_URL` makes test identity ask the development catalog | Development data changed; false green | Stack env review; after `test:api`, development `catalog` is unchanged |
| F15 | **Upgrade does not start.** Database list (`scripts/ensure-databases.mjs:4`), `.env.example` variables and secrets, `db:migrate` filter | Existing installations | Manual upgrade of the current volume with `pnpm env:start` |
| F16 | **Internal surface exposed.** Internal lookup reachable through the gateway or with the gateway's credential; shared or default tokens; routes, departments or settings in public DTOs | Unit states and configuration leak | Extend `gateway-bypass.spec.ts`; provider contract with exact fields |

## 3. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, public-contract | 3.1 |
| performance | no | perf is low | 3.3 |
| accessibility | yes | ui | 3.2 |

### 3.1 Security

Local or test stack only.

1. Role and city matrix for `PUT /staff/accounts/{id}/role` and the approval decision: foreign-city unit, inactive unit added, inactive unit retained, role or city changed while holding one, portal admin acting outside scope, concurrent change (F1-F5).
2. `POST /staff/access-requests` as guest: inactive, foreign and random unit IDs refused with no detail beyond the field.
3. Catalog access guard: each credential opens only its own routes; `/internal` closed through the gateway, encoded paths included; assertion or client headers give nothing.
4. If `AccessGuard`, `BodyReader` or `openDatabase` move to `service-kit`: identity's guards behave as before.
5. Hostile `cityId`, `cursor`, `limit` on the two public reads: 4xx, never 500; public bodies hold no routes, settings or internal status.
6. Logs of catalog and identity, including forced database and upstream failures: no tokens or connection strings.

No session, password, 2FA or rate-limit testing: unchanged.

### 3.2 Accessibility

WCAG 2.2 AA, `uk` and `en`, 360 and 1280 px, only the changed staff screens.

1. The inactive state of a unit is text, not colour or a disabled look, and is part of the checkbox's accessible name.
2. A held inactive unit can be reached and unticked by keyboard. If it cannot be ticked again, this is said before it happens.
3. The error on `unitIds` is tied to the group and focus lands on a control, also when every held unit is inactive (`fields.tsx` marks only the first option).
4. "Could not be loaded" and "inactive" are distinct texts and are announced; long unit lists wrap at 360 px.
5. New and changed stories cover these states.

No pass over maps or the citizen application: no screen there changes.

### 3.3 Not needed: performance pass

Kyiv gives 50 units, 5 categories and 50 routes, so a load or plan analysis would find nothing. Cover with ordinary tests instead: identity answers within the gateway budget when the catalog or geo hangs; upstream calls per staff list do not grow with the number of rows; a synchronisation run makes a bounded number of geo calls and does not overlap itself. Run the pass if the catalog calls geo while serving a request, or identity makes one call per staff member.

## 4. Missing NFR criteria

Each needs a criterion or an explicit waiver before approval.

1. NFR-04 for the two public reads: criterion or waiver at this volume.
2. Time budget: identity's answer with the catalog hanging, and the catalog answers from its own database only.
3. Freshness: a new, renamed, hidden or returned district is reflected within a stated time (P2 says 5 minutes).
4. No deactivation after a failed, partial or invalid read.
5. Held unit IDs are never lost by a save that did not remove them, including units the catalog does not know.
6. Upgrade: same unit IDs and public list, no volume deletion, no change to `identity` or `geo` rows.
7. Catalog unavailable: exactly which actions fail and which keep working (P11).
8. No tokens or secrets in the catalog's logs; its log is in the scan.

SPEC-ISSUE candidates, to settle in the spec:

- How a held inactive unit is shown and removed in the role and approval forms, and whether `Unit` gains a status field or the screens infer it from the public list. The first changes a closed public schema (F1, F2).
- Units that identity stores and the catalog does not know (F3). D2 says staff keep them.
- A pending request naming an inactive unit: what the approver sees (F1).
- Whether a successful empty geo answer deactivates everything (F7).
- When the catalog's names are unavailable: may the role be saved at all (F2)?
- Categories of a disabled or unpublished city: 404 would lose names that old complaints need.
- Settings and reasons have no reader in this step: their values can only be verified in the database, so criteria must say so.

## 5. Regression scope

| Existing behaviour | How it can break | Guard |
|---|---|---|
| Access request, approval, role change, audit entries | New upstream, retention rule | `staff.spec.ts`, identity integration; audit still one entry with unit IDs |
| Screens while geo is down | Two sources instead of one | `geo-down.spec.ts` extended to two outages |
| Public units response | New owner, order, paging | Pact and OpenAPI diff; golden list |
| Gateway routing and CSRF | Third upstream, `createGatewayApp` signature | Gateway unit and contract tests |
| Permission matrix and bypass test | `gateway-bypass.spec.ts:55-57` expects identity to refuse every non-geo operation | Add a separate catalog check; do not only widen the exclusion |
| Log scan | Exact file list (`log-scan.spec.ts:30-36`) | Add the catalog log |
| Contract order | `turbo.json` has no catalog tasks | Full `test:contract` from a clean tree |
| API fixtures | First unit of a city (`tests/api/src/fixtures/people.ts:79`); catalog must be ready first | Stack readiness includes units |

Run the full gate, `integration`, `api` and `e2e` included, plus one manual upgrade.

## 6. Exploratory charters

1. Explore approving requests and editing roles with units that turn inactive and return while the dialog is open, in two browser tabs, to discover lost units, stuck requests and messages that mislead.
2. Explore an upgrade of the current installation with staff already assigned, one district hidden beforehand, to discover executors with missing or nameless units and changed IDs.
3. Explore stopping, hanging and restarting `geo-service`, the catalog and PostgreSQL in different orders, including a first start with no geo, to discover false "no units", mass deactivation and services that stay unready.
4. Explore a real re-import that renames, hides, splits or restores Kyiv districts while the catalog runs, to discover stale names, duplicate routes and staff left on the wrong unit.
5. Explore the seeded categories, examples and reasons as a Ukrainian reader, in the public responses and the database, to discover wording, apostrophe or order errors that become data of every city.
