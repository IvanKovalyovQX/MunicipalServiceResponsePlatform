# Risk: stage3-new-city-catalog, slice 12b-2b (2027-01-01)

Basis: `reviews/reconcile.stage3-new-city-catalog.md` (D-1 to D-10), both BA reports, `docs/app-core/app.md`, the code with 12b-2a in the working tree. The spec was not read. Nothing was run. `CAT` is `services/catalog-service/src`, `GEO` is `services/geo-service/src`, `CMP` is `services/complaint-service/src`. "Prepared": added in the panel, never opened, with a published map.

**Lane: critical.** A new service credential and internal route, a migration, a new state in `catalog-service`, and rows there for cities that residents must not see. Keep both gates separate.

**Checked, no problem found:** public categories, units and limits demand `published` (`CAT/infrastructure/postgres-catalog-reader.ts:121-123,139-141,189-190`). All catalog admin routes are `PLATFORM_ADMIN` only (`CAT/api/*admin.controller.ts`). The panel reads the catalog only through admin routes (`apps/admin-panel/src/api.ts:106-147`). The public list and the internal list of `geo-service` already keep a prepared city closed (`GEO/infrastructure/postgres-map-catalog.ts:36-40`, `GEO/domain/map.ts:73`). Initial data and initial routes are marked in the transaction of the insert (`CAT/infrastructure/postgres-catalog-writer.ts:109-115,170-184`). A 404 from `submission-rules` is an outage for a submission, so nothing is recorded (`CMP/infrastructure/http-catalog.ts:12-22`, `CMP/application/submissions.ts:124-135`).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | New `GEO_CATALOG_TOKEN` and internal route (D-1); admin reads and writes allowed for a city that is not published (D-2); 404 for every other reader (D-3) |
| `data-integrity` | Migration in `catalog-service`, a new state set and cleared by synchronisation, initial data before opening (D-7) |
| `public-contract` | New internal route and schema, a new required variable for two services |
| `ui` | City name becomes a link, six pages open with a "not open yet" line, changed texts (D-8, D-9) |

Not marked: `pii`, `money` (none). `external-input`: nothing new is typed or fetched from outside; district names from the map already reach the catalog. `perf`: one small read per synchronisation, no hot path.

## 2. Specialist passes (by reading only)

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | `auth` | Every read of `catalog-service` for a prepared city; the new token opens one route and no other token opens it; not followed on redirect, not logged, not proxied by the gateway; the mark can never turn a never-opened city into a "disabled" one |
| performance | no | none | none |
| accessibility | no | none | One text line and one link of existing kinds, changed texts; stories with the axe check prove it (NFR 3). Becomes **yes** if the spec adds a control, form or dialog |

## 3. NFR criteria needed

1. For a prepared city, every public read and every read of another service answers exactly as for an unknown city (404), after any synchronisation run, including one with a failed, timed-out or invalid reading.
2. A failed or invalid reading of prepared cities changes no prepared row, does not stop open cities from being synchronised, does not change readiness, and is logged with no token and no names.
3. The changed list, closed pages and six pages: `uk` and `en`, keyboard, 360 px, no axe A or AA violation.

## 4. Gaps the criteria must cover

| # | Severity | Gap | Evidence |
|---|---|---|---|
| G-1 | blocker | **A row is enough to leak.** Six reads only ask whether the row exists: public `rejection-reasons` (no session), `units`, `structure`, `filters`, `file-limits`, `submission-rules`. Each must answer 404 for a prepared city, and keep answering as now for a disabled one (staff work there, so a plain "must be published" is wrong). Name all six in the criteria | `CAT/infrastructure/postgres-catalog-reader.ts:155-187,202-213`, `city-refusal.ts:24`, `CAT/api/catalog.controller.ts:50-54`, `CMP/application/staff-actions.ts:104-184`, `reopening.ts:73` |
| G-2 | blocker | **Life of the mark.** Clearing it on a city that was never opened turns it into a "disabled" one: public reasons answer 200 (against D-3). Keeping it on an opened one leaves a disabled city with open panel pages (against D-4) and 404 for its staff. Rules needed: cleared in the same transaction that sets `published` (`applyCity`, not `applyCityList`); cleared for a city in neither list only when **both** readings succeeded and were valid; never set again on an existing row without the mark (it was published once). An invalid or partial answer is a failure, never an empty list. Prefer that other services' reads depend on "was published at least once", which cannot be lost by one wrong reading | `CAT/application/synchronise.ts:38-48`, `postgres-catalog-writer.ts:54-84` |
| G-3 | major | **Opening and the order of readings.** Read prepared cities first, then the public list, both under the writer lock; public wins; the prepared write never sets `published`. A city that opens, whose districts cannot be read, stays prepared; if it is disabled before a good run, it must end closed. A city disabled while it was never published by the catalog must not become prepared again. `geo-service` lists only "mark, map **and not enabled**": older code enables or disables without clearing its mark | `synchronise.ts:37-48`, `GEO/infrastructure/postgres-city-store.ts:126-136` |
| G-4 | major | **One failed reading.** Today any throw before the loop fails the run. The new reading needs its own catch; a failure on one prepared city must not fail the others; prepared cities must not count in `cities` and `applied`, or a run with only prepared successes becomes "successful" and sets readiness while no open city was read. A slow reading adds at most its timeout | `synchronise.ts:36-57`, `CAT/domain/published.ts:60-61`, `sync-loop.ts:37` |
| G-5 | major | **Complaint right after opening (D-5).** With a row present and today's code, `submission-rules` answers 200 with no unit and the complaint is saved "Unrouted"; G-1 must remove this. Districts, routes and `published` must become visible in one transaction, also for a map published just before opening. **A city enabled again is not the same rule:** the same endpoint serves staff actions and reopening in disabled cities, so the existing window of "Unrouted" goes to the backlog, and the criterion is limited to the first opening. The second window (`complaint-service` learns later, public page "not found") stays as accepted in 12b-2a, 4.6 | `postgres-catalog-reader.ts:29,55-68,208-213`, `postgres-catalog-writer.ts:73-83` |
| G-6 | major | **"Published" is repeated on the admin side.** A missed place gives a page that reads and answers 404 on save. One shared condition; an API test makes a change on each of the six pages; a disabled city is still refused on each; a city without a map stays unknown | `city-refusal.ts:24`, `admin-database.ts:22,51`, `postgres-settings-store.ts:44`, `postgres-route-store.ts:42,64`, `postgres-category-store.ts:43`, `postgres-department-store.ts:43`, `postgres-reason-store.ts:28`, `postgres-threshold-store.ts:19` |
| G-7 | major | **The new credential.** Only `catalog` may call the new route, and `catalog` may call no other route (`/internal/cities` included); the five `geo-service` tokens differ, and `catalog-service` refuses it if equal to one of its own; the call uses `redirect: 'error'` (the public read beside it does not, and the token header must not copy that); the token goes into `.env.example`, the API stack, the bypass and log-scan specs. The route returns IDs and district names only, never a city that was opened | `GEO/api/access.ts:33-38,61-65`, `GEO/settings.ts:41-50`, `CAT/infrastructure/http-published-cities.ts:48`, `tests/api/src/gateway-bypass.spec.ts:207`, `log-scan.spec.ts:26` |
| G-8 | major | **Update order and going back.** Additive column with a default; no check "not both true" (older code sets `published` without clearing). State: order `geo-service`, `catalog-service`, panel, with the variable set first. Older `catalog-service` on new rows answers public reasons and `units` for prepared cities, refuses their pages, and can save "Unrouted" in the first minute after opening: record as accepted or give an operator step. A newer catalog beside an older `geo-service` gets 404 from the new route and changes nothing | `CAT/drizzle/`, `docs/app-core/ROLLBACK.md:155` |
| G-9 | minor | **Initial data once.** Prepared and open cities must use the same `applyCity` marks, so that opening and a second map add only missing units and routes of new districts. Test: change, remove a route, delete a category, publish a second map, open: counts unchanged, nothing returns, log rows kept. Admin writes during a run are already covered by the row lock and mark updates; the race suites are integration tests and are not run | `postgres-catalog-writer.ts:109-185`, `admin-database.ts:20-23` |
| G-10 | minor | **Panel states.** Open pages only for `!enabled && awaitsOpening && hasMap`; `PanelCity` drops `hasMap`; a missing field means closed. After the first map the list must be read again, or the link does not appear. Before the catalog has the city: "not ready yet" with retry. The story of 12b-2a that expects the closed page for `hasMap: true` is replaced, not weakened (D-10) | `apps/admin-panel/src/city-lists.ts:12-37`, `city-page.tsx:47-50`, `missing-city.stories.tsx:115-129` |
| G-11 | minor | **Incomplete catalog opened (D-6).** Dialog and help say to check routes and categories first; complaints without a route go to "Unrouted", which is not a breach of D-5. "Department added" must not send the admin to the staff portal (D-9). The platform admin still sees the city as "disabled" with empty filters: accepted by D-3 | reconcile D-6, D-9 |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Order and table of the two readings with fakes (each one failing, invalid, empty), mark set and cleared, readiness, refusal by kind of reader, statements of the writer with a fake client, tokens differ, migration text |
| contract | New `catalog-service` to `geo-service` interaction; provider state "prepared city" with 404 for each read of another service; disabled city unchanged |
| API (stand-in, own city, serial) | Six pages read and change before opening; all public reads 404, complaint and role refused; new token and bypass; opening keeps changes and counts; complaint follows the changed route; disabled city closed |
| Storybook | Link, notice, closed page without a map, not ready yet, texts, both languages |

**Not provable:** a failed reading and the one-minute window against real services (the API stack synchronises every second), lock races (integration tests are not run), going back, migration on real data. Backup and restore code was not inspected.

## 6. Exploratory charters for the final human review

1. Explore the residents' site, its public addresses and the staff portal with the ID of a prepared city to discover any place that shows or confirms it before opening.
2. Explore the six pages right after the first map, during a second map and across the opening, with two tabs, to discover lost or returned changes and a page that reads but does not save.
3. Explore opening a prepared city and sending a complaint at once and after a minute, with one route removed, to discover errors without explanation, a lost draft or a complaint in "Unrouted".
4. Explore preparing a city using only the help to discover where an admin is sent to staff or to opening too early, or opens with missing routes without noticing.
