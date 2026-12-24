# Spec: stage1-catalog

Stage 1, step 3: `catalog-service`. Tier: critical (new service and database, a public endpoint changes its owner, units define staff access).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md` and the invariants in `docs/app-core/app.md`; `reviews/reconcile.stage1-catalog.md` and the human's answers of 2026-12-24; the defaults of `reviews/ba-business.stage1-catalog.md` and `reviews/ba-technical.stage1-catalog.md`; `risk.md`; `ARCHITECTURE.md`, `TESTING.md`, `docs/PROJECT-SPECIFICATION.md` and the code.

## 1. Goal and user value

Municipal staff keep their units when the city map changes, and later steps get one owner of categories, routing and limits: step 5 can show categories, route a complaint and read its limits. A `catalog-service` with its own database holds categories, departments, units, routes, settings and rejection reasons, fills itself for every published city, and takes over the unit list from `identity-service` with the same unit IDs.

## 2. Scope

### 2.1 In scope

- ADM-06, ADM-07 (enabled state), ADM-08 (values of this stage), LIF-01, LIF-02 (route data), LIF-07 (reasons), SLA-05, CMP-02, CMP-03, CMP-10 (values), section 7.3 and A9, ROLE-02, ROLE-03, STF-01, STF-03, NFR-01 to NFR-04.
- New: `catalog-service`, database `catalog`, `GET /cities/{id}/categories`, one internal read for `identity-service`.
- Moved: `GET /cities/{id}/units` from `identity-service` to `catalog-service`.
- Changed: `identity-service`, `api-gateway`, `service-portal` (staff screens), `contracts`, `i18n`, local environment scripts, API test stack.

ADM-06, ADM-07, ADM-08, SLA-05 and "configurable" in CMP-10 are met **in part** until step 8 (D-01).

### 2.2 Out of scope

| What | Comes with |
|---|---|
| Any API or screen that changes the catalog; its audit log (ADM-10), delete rules, value ranges, protection against simultaneous edits | Step 8. Nothing here blocks them |
| Admin panel screens; searchable Help section and `help_article` (sign-in spec 2.3 named the catalog step) | Step 8 |
| Submitting complaints, the category form, applying limits, deadline, daily count; routing and settings reads for other services | Step 5 |
| "Unrouted" queue, transfer and rejection; refusing work on units of other people | Step 6 |
| File checks | Media step |
| Public or staff read of settings and rejection reasons | With their first consumer (step 5 or 6) |
| `catalog.changed.v1`, outbox and relay of the catalog | With the first consumer |
| Overdue threshold | Stage 2 |
| Email templates | Stage 3 |
| `geo.changed.v1` | Not planned here |

## 3. Decisions

### 3.1 Human decisions (2026-12-24, all as recommended)

| ID | Decision |
|---|---|
| D-01 | No API or screen changes the catalog in this step: reading and initial data only. The change API, its audit log, delete rules and ranges come in step 8 |
| D-02 | When a district disappears, its units stay but are inactive: staff keep them and finish existing complaints; they are not offered for new assignments and get no new complaints. This step also fixes the defect that an executor's units in a hidden district are missing in staff screens and are silently removed when the role is saved |
| D-03 | Units and routes of a new district are made automatically from the main department of each category |
| D-04 | The limit of 10 complaints is per calendar day in the city's time zone, counted per city (applied in step 5) |
| D-05 | Description length (10 to 2000) and file formats are fixed product rules, not settings |
| D-06 | The `uk` and `en` texts of section 7 of the business analysis are approved exactly as written (5.4) |

`D-01` to `D-06` here are D1 to D6 of the reconciliation. `stage1-sign-in` D-02 (permanent unit IDs) is written "sign-in D-02".

### 3.2 Defaults chosen, not in REQUIREMENTS.md

Please review at approval. (B) business analyst, (T) technical analyst, (R) risk triage, (W) added while writing this spec.

| ID | Default |
|---|---|
| DF-01 | Every published city, including test cities, gets its own copy of categories, departments, units, routes, settings and reasons automatically, once. Later runs never overwrite or recreate them (B, T) |
| DF-02 | The catalog asks `geo-service` every **60 s** (every 5 s until the first success). A new, renamed, hidden or returned district or city is reflected within **2 minutes**. The analysts proposed 5 minutes (B) and 1 minute (T); the shorter interval is taken (W) |
| DF-03 | **Readiness** is refused until the first successful synchronisation, then depends only on the catalog's database. The mark is stored, so a restart while `geo-service` is down is ready. A city whose districts were never read answers 503, never an empty list or 404 (T, detail W) |
| DF-04 | A successful answer with **no cities** or **no districts** is applied: the units become inactive. Nothing is deleted and they return with the next answer. A failed, partial or invalid answer changes nothing (R, W) |
| DF-05 | Public: enabled and disabled categories with names, examples and an `enabled` mark; active units. No public read of routes, departments, settings or reasons. Who may see limits (everybody) and reasons (executors, portal admins) is applied when their reads are built (B, T) |
| DF-06 | Settings belong to a city. Initial values: deadline 336 hours (14 days); reopening window 168 hours (7 days); 10 complaints per day; 5 photos of 10,485,760 bytes; 1 video of 104,857,600 bytes (1 MB = 1,048,576 bytes). The database refuses an unknown key or a negative number; product ranges come in step 8 (B, T, W) |
| DF-07 | Four rejection reasons with permanent codes: `SPAM`, `NOT_MUNICIPAL`, `DUPLICATE`, `INSUFFICIENT_INFORMATION` (B, T) |
| DF-08 | A missing setting is an error for its reader, never replaced by a constant. The reader is built in step 5 (T) |
| DF-09 | Catalog unavailable: maps, object pages, resident and staff sign-in, and every staff action that does not assign executor units work. Requesting executor access, approving an executor and saving executor units answer 502. A complaint (step 5) cannot be submitted, the text is kept, no built-in limits are used (B) |
| DF-10 | An executor's role and units cannot be saved while the units cannot be loaded. Changing the person to a role without units stays possible (R, W) |
| DF-11 | An inactive unit that was removed and saved cannot be given back while it is inactive. The form says so beforehand (R, W) |
| DF-12 | "Holds already" means: the person's stored role is `EXECUTOR`, the city does not change, and the unit is in their stored units at the moment of saving. A pending request's units are not held (R) |
| DF-13 | `catalog.changed.v1` is not published (B, T) |
| DF-14 | An unknown `cursor` on the two public reads answers 400. Today the unit list starts again from the beginning (R, W) |
| DF-15 | New interface texts, not covered by D-06: "{name} (неактивний)" / "{name} (inactive)"; "Невідомий підрозділ" / "Unknown unit" (with several in one list: "Невідомий підрозділ 1", "Невідомий підрозділ 2" / "Unknown unit 1", "Unknown unit 2", in the order of the list, before the mark "(неактивний)" / "(inactive)"); "Зняти неактивний підрозділ і зберегти означає, що призначити його знову не можна." / "If you remove an inactive unit and save, it cannot be assigned again." (W) |
| DF-16 | Ports 3005 (development) and 4005 (API tests); databases `catalog`, `catalog_test`, `catalog_api` (T) |
| DF-17 | The exact check of 10 units in `tests/api/src/staff.spec.ts` stays. Technical default 12 would loosen it, which is needed only once departments can be added (step 8). Tests that change catalog or geo data use a city or district of their own (W) |

### 3.3 Proposed documentation wording

Proposals only; approved together with the criteria and edited after approval.

**`app.md`, invariant 9 (D-05).** Old: "The deadline, threshold and limits come from settings, not from constants in code." New: "The deadline, threshold and limits that ADM-08 lists come from settings, not from constants in code. The description length (10 to 2000 characters, CMP-02) and the accepted file formats (CMP-03) are fixed product rules and may be constants."

**`REQUIREMENTS.md`:**

| ID | New wording (old text plus the added sentences) |
|---|---|
| CMP-03 | "Limits: up to 5 photos of 10 MB each and 1 video of up to 100 MB (1 MB = 1,048,576 bytes). Counts and sizes are settings; the formats are fixed. Photos: JPEG, PNG, WebP, HEIC. Video: MP4, MOV, WebM." |
| CMP-10 | "A resident can submit up to 10 complaints per calendar day in each city; the day follows the city's time zone. The limit is configurable in the admin panel." |
| ADM-04 | add: "A unit of a district that disappears becomes inactive: its staff keep it and finish its complaints; it gets no new staff and no new complaints." |
| ADM-06 | add: "Each category has a main department. A new district gets a unit of every department and a route from each category to the unit of its main department." |
| ADM-08 | "Portal settings, set for each city: …" (rest unchanged) |

**`ARCHITECTURE.md`:**

| Section | Change |
|---|---|
| 1 | Add the arrows `ID -. HTTP .-> CAT` and `CAT -. HTTP .-> GEO` |
| 5, identity | Remove "Until `catalog-service` exists…". Add: "Unit IDs in `staff_role` and `access_request` refer to units of `catalog-service`." |
| 5, catalog | Replace the list with the tables of 5.2; keep `help_article` marked "step 8" |
| 5, new paragraph | "`catalog-service` learns cities and districts from the public API of `geo-service`, every 60 s. It answers only from its own database and never deletes units or routes." |
| 8 | Note that `/cities/{id}/units` and `/cities/{id}/categories` are served by `catalog-service`, units active only |

`TESTING.md` section 3 gets the consumer pairs of 5.8.

## 4. Functional behaviour

### 4.1 What a city has

For every published city: the five categories and five departments of 5.4; a unit of every department in every active district; a route from every category in every active district to the unit of the category's main department; the settings of DF-06; the reasons of DF-07. A route that is missing is a normal state (LIF-02), not an error. A route to an inactive unit counts as no route.

### 4.2 Permanent IDs

With the namespace `5b0f6c1e-3a52-4d0b-9d0e-7a4b1c2d3e4f` (as in `identity-service` today), UUIDv5 of:

| ID | Name hashed |
|---|---|
| Unit | `<districtId>:<code>` (unchanged, sign-in D-02) |
| Department | `<cityId>:<code>` (sign-in spec 5.3) |
| Category | `<cityId>:category:<code>` |

### 4.3 Learning cities and districts

One **run** at a time, across all instances (a database advisory lock; a run that cannot take it is skipped).

1. Read all pages of `GET /cities`. Any failure, timeout (3 s per request), non-200 status or unexpected body: end the run, change nothing.
2. A known city absent from the complete list becomes unpublished. A listed city not yet known is recorded as not yet read.
3. For each listed city, read all pages of its districts. Any failure, including 404: leave that city exactly as it was and continue with the next.
4. After a complete read, in **one transaction** per city: mark the city published and read; add and rename districts; mark known districts that are absent as inactive and listed ones as active; if the city has not had its initial data, give categories, departments, settings and reasons and set the mark; add missing units; for each district that has not had its initial routes, add them and set the mark.
5. The run counts as **successful** when the city list was read completely and it was empty or at least one city was applied. The first successful run is stored.

| Situation | Result |
|---|---|
| New district or city | Units (and for a city everything) appear within 2 minutes |
| Renamed district | Same IDs; unit names follow |
| Hidden district | Its units are inactive; units and routes stay stored |
| District returns with the same ID | Units are active again; routes are not added again |
| City disabled or unpublished | All its units are inactive; public reads answer 404; data stays |
| District gets a new ID after a re-import | The old units stay inactive, new ones appear. Staff are not moved |

A later change to catalog data (step 8, or directly in the database) is never undone by a run.

### 4.4 Active, inactive, unrecognised

A unit is **active** when its city is published and its district is active. Units are never deleted.

`identity-service` reports each unit that a staff member or request holds with a state:

| State | Meaning |
|---|---|
| `ACTIVE` | The catalog says it is active |
| `INACTIVE` | The catalog says it is inactive, or answers and does not know the ID (the district was hidden before the first run, or the catalog database was recreated). An unknown ID has no name |
| `UNCHECKED` | The catalog cannot be asked and no earlier answer holds the unit |

**Invariant of this step: a staff view lists one entry for every stored unit ID**, whatever the catalog answers. A unit leaves a person only when an approver removes it or changes their role or city.

### 4.5 Assigning units (D-02)

| Action | Allowed units |
|---|---|
| Access request (`POST /staff/access-requests`) | Active units of the city |
| Approval of a request | Active units of the city |
| Change of role or units | Active units of the city, plus units the person holds already (DF-12) |

Anything else answers 400 `VALIDATION_FAILED` on `unitIds`, stores nothing and writes no audit entry. An executor still needs at least one unit; inactive held units count. The "held" rule is checked against the person's row **locked inside the writing transaction**, so a unit removed by a concurrent change is not restored. No call to another service is made inside that transaction.

Inactive held units stay in the signed session scope, so existing complaints can be finished (step 6). Routing (step 5) never chooses an inactive unit.

As today, no role with a city can be requested, approved or saved for a disabled or unpublished city (400 on `cityId`); block, unblock and 2FA reset work.

### 4.6 Staff screens

- Own page, staff list and request list show every unit; an inactive one is marked with text (DF-15), never by colour or a disabled look alone. An inactive unit without a name is "Unknown unit".
- When any unit of a person is `UNCHECKED`, the place of the unit list shows the existing message "The units could not be loaded. Refresh the page before changing anything."
- **Role and approval forms.** The checkboxes are the active units of the chosen city plus every unit that the person holds or the request names, if the chosen city is theirs. So every selected ID has a checkbox, and the form drops from its selection any ID that has none.
  - A held inactive unit is ticked, marked, can be unticked and, before saving, ticked again. The hint of DF-15 is shown with it.
  - An inactive unit named by a pending request is ticked and marked. Approving with it gives the field error; the approver unticks it and chooses another, or rejects.
- While the units of the city cannot be loaded, or a held unit is `UNCHECKED`, **Save** and **Approve** are unavailable for the executor role, with the message above (DF-10).
- After a refusal on `unitIds` the form loads the unit list again.
- The message "This city has no units yet" is shown only when the catalog answered with none.

### 4.7 Errors and outages

| Situation | Public categories and units | Staff |
|---|---|---|
| Never synchronised, or the city was never read | 503 `SERVICE_UNAVAILABLE` | As "catalog unavailable" |
| Unknown, disabled or unpublished city | 404 `NOT_FOUND` | Units of a disabled city are `INACTIVE` |
| `geo-service` down | 200 from the catalog's data | Unit names shown, city name a dash unless identity still remembers it; assigning any city role answers 502 |
| `catalog-service` down or hanging | 502 `UPSTREAM_UNAVAILABLE` | DF-09. Sign-in, own page, lists, reject, block, unblock, 2FA reset, and requests, approvals and role changes for controller and admin roles work |
| Catalog database down (AC-34) | 503 | As "catalog unavailable" |

## 5. Technical design

### 5.1 Boundaries

```mermaid
flowchart LR
    GW[api-gateway] --> CAT[catalog-service]
    GW --> ID[identity-service]
    ID -. internal HTTP .-> CAT
    ID -. HTTP .-> GEO[geo-service]
    CAT -. public HTTP, background .-> GEO
    CAT --> DB[(catalog)]
```

`catalog-service` owns the catalog tables and nothing else (invariant 5). It answers from its own database only: no request waits for `geo-service`. No session or assertion is needed: it has no protected user route in this step. It publishes no event and has no outbox. Layout `domain / application / infrastructure / api`; `domain/` imports no framework.

The unit ID formula, the department codes and the snapshot test move from `identity-service` to the catalog in the same change; identity keeps no derivation and no `/units` route.

### 5.2 Data model (`catalog` database)

| Table | Columns and constraints |
|---|---|
| `catalog_state` | one row: first_synced_at? |
| `city` | id, published boolean, synced_at?, initial_data_at? |
| `district` | id, city_id, name jsonb {uk,en}, active boolean, initial_routes_at? |
| `department` | id, city_id, code, position, name jsonb, status (`ENABLED`, `DISABLED`); unique (city_id, code) |
| `category` | id, city_id, code, position, department_id, name jsonb, examples jsonb, status; unique (city_id, code) |
| `unit` | id, department_id, district_id; unique (department_id, district_id) |
| `routing_rule` | category_id, district_id, unit_id; unique (category_id, district_id) |
| `setting` | city_id, key, value integer (not negative), updated_by?, updated_at; primary key (city_id, key); key checked against the list below |
| `rejection_reason` | city_id, code, position, name jsonb, status; primary key (city_id, code) |

`city` and `district` are copies of what `geo-service` publishes, holding only what the catalog needs. Keys: `resolution_hours`, `reopen_window_hours`, `complaints_per_day`, `max_photos`, `max_photo_bytes`, `max_videos`, `max_video_bytes`. Initial rows have `updated_by` empty. There is no stored active flag on `unit` (4.4). `department.status` is always `ENABLED` here; its effect is defined in step 8. All times come from `Clock`.

No change to `identity` or `geo` tables, and no migration of their rows.

### 5.3 Verifying data that has no consumer yet

Departments, routes, settings and reasons have no API in this step. They are verified by read-only SQL on the `catalog` database (as audit entries are in sign-in AC-84), with the table and column names of 5.2. Unit and integration tests check the same data. The complaint domain's `ComplaintSettings` shape (hours and reason codes) is what step 5 will read; file sizes belong to the media step.

### 5.4 Initial data (D-06)

| Pos | Code | Category uk / en | Examples uk / en | Department uk / en |
|---|---|---|---|---|
| 1 | `public-amenities` | Благоустрій / Public amenities | Зламаний паркан, сміття, дерева / Broken fence, litter, trees | Служба благоустрою / Public amenities |
| 2 | `plumbing` | Проблеми з водопостачанням і трубами / Plumbing problems | Немає гарячої води, протікання / No hot water, leak | Сантехнічна служба / Plumbing service |
| 3 | `electrical` | Проблеми з електрикою / Electrical problems | Не працює вуличний ліхтар, немає світла в під’їзді / Broken street light, no light in the stairwell | Електрослужба / Electrical service |
| 4 | `road` | Дорожнє покриття / Road surfacing | Яма, проблема на проїжджій частині / Pothole, problem on the roadway | Дорожня служба / Road service |
| 5 | `repair` | Ремонтні роботи / Repair works | Не працює ліфт, пошкоджений фасад / Broken elevator, damaged facade | Ремонтна служба / Repair service |

A category and its main department have the same code.

| Reason | uk | en |
|---|---|---|
| `SPAM` | Спам | Spam |
| `NOT_MUNICIPAL` | Проблема не належить до міських служб | Not a municipal problem |
| `DUPLICATE` | Дублікат | Duplicate |
| `INSUFFICIENT_INFORMATION` | Недостатньо інформації | Insufficient information |

### 5.5 Public API (OpenAPI first)

| Operation | Access | Success | Errors |
|---|---|---|---|
| `GET /cities/{cityId}/units` (`listUnits`) | public | 200 `UnitPage`: active units only | 400, 404, 502, 503 |
| `GET /cities/{cityId}/categories` (`listCategories`) | public | 200 `CategoryPage` of `{id, name {uk,en}, examples {uk,en}, enabled}` | 400, 404, 502, 503 |

- `listUnits` keeps its path, operation ID, `Unit` schema (`id`, `districtId`, `name`; closed), name format "department, district" and order (district ID, then department position). The `Unit` schema is **not** changed.
- Both use keyset paging on a stable order (units: district ID, department position; categories: position); the cursor is the last item's ID. A unit that became inactive still works as a cursor. An unknown cursor, a malformed ID or a `limit` outside the existing bounds is 400.
- Schemas are closed. No route, department, setting or status field other than `enabled` appears.

**Staff responses.** A new schema `StaffUnit` `{id, state, name?, districtId?}` replaces `Unit` in `AccessRequest.units`, `StaffAccount.units` and `StaffMe.units`; `name` and `districtId` are absent for an ID without a known unit. The only consumer is `service-portal`, released together. Request bodies are unchanged.

### 5.6 Internal API

| Method and path | Caller | Returns |
|---|---|---|
| `GET /internal/cities/{cityId}/units` | `identity-service` | `{items: [{id, districtId, name, active}]}`: every unit of the city, not paged. 200 also for a disabled city; 404 unknown city; 503 never read |

Never routed by the gateway and absent from the public OpenAPI file. The catalog has two credentials: the gateway's opens only the public operations, identity's only `/internal`. `/health/live` and `/health/ready` are open.

### 5.7 Permission matrix

| Endpoint | Guest, resident, executor, controller, portal admin, platform admin; own or other city |
|---|---|
| `GET /cities/{cityId}/categories` | Y |
| `GET /cities/{cityId}/units` | Y (unchanged) |
| `/internal/cities/{cityId}/units` | No user; identity's credential only (separate test) |

No endpoint changes the catalog, for any role (D-01). `gateway-bypass.spec.ts` gets its own check of the catalog routes; the existing identity check is not narrowed without it.

### 5.8 Changes in other modules

- **identity-service.** `GeoDirectory` gives city existence and names; a new catalog directory gives units. The calls run in parallel with a 3 s limit each, so identity answers within the gateway's 5 s. Decisions use a fresh answer and fail with 502. Screens ask the catalog first and use the last answer only when it cannot be asked; city names and units fail separately. Only `EXECUTOR` assignments need the catalog (today's request validation for a platform admin needs geo only). `assign` takes the active units and the held units as separate inputs.
- **api-gateway.** A third upstream; `GET /cities/:cityId/units` moves from the identity route list to the catalog list; the gateway sends the catalog credential and no cookie or client header as identity.
- **Contracts.** HTTP pacts: gateway to catalog, catalog to geo, identity to catalog; the units pair of gateway and identity, and of identity and geo districts, is replaced. `geo-service` provider verification lists the catalog; `turbo.json` order gains the catalog.
- Shared guard or database code may move to `service-kit` if reused, without changing identity's behaviour.

### 5.9 Configuration and environments

| Variable | Used by |
|---|---|
| `CATALOG_DATABASE_URL`, `CATALOG_TEST_DATABASE_URL` | catalog |
| `CATALOG_SERVICE_PORT` (3005), `CATALOG_SERVICE_URL` | catalog; gateway and identity |
| `CATALOG_GATEWAY_TOKEN`, `CATALOG_IDENTITY_TOKEN` (`<generate>`) | catalog and its caller |
| `CATALOG_SYNC_SECONDS` (60), `CATALOG_SYNC_RETRY_SECONDS` (5) | catalog |
| `GEO_SERVICE_URL` (existing) | catalog |

- **Existing installations.** `pnpm env:start` is enough: `ensure-env` adds the variables, `ensure-databases` creates the databases, `db:migrate` includes the catalog, and the running service fills itself. `db:seed` does not fill the catalog. No volume is deleted. `pnpm dev` alone after an update stops at a missing variable. Until the first run finishes, units answer 503.
- Districts hidden before the upgrade never reach the catalog; units held there are kept and shown as unknown (4.4).
- **API test stack.** It overrides `CATALOG_DATABASE_URL` (`catalog_api`, recreated by `prepare.ts`), `CATALOG_SERVICE_PORT` (4005), `CATALOG_SERVICE_URL`, both tokens and a short `CATALOG_SYNC_SECONDS`, and starts the catalog after geo and waits for its readiness before identity is used. `log-scan.spec.ts` lists the catalog log. Without these overrides tests would read and write development data.

### 5.10 Logs

Route patterns, correlation ID, and for each run its outcome: city IDs, counts, and for a failure the status or error kind. A run that changes nothing need not log more than one line. No token, connection string, response body or personal data. The catalog stores no personal data.

### 5.11 Build order

1. Documentation wording (3.3).
2. Contracts: public operations, internal shape, `StaffUnit`; pacts.
3. Catalog domain: IDs, initial data, synchronisation rules, activity, with unit tests (partial, empty, invalid answers; paging).
4. Migration, synchronisation, public and internal reads; environment scripts.
5. Gateway move, permission matrix, API test stack.
6. Identity: catalog directory, assignment rules, staff views; remove the old derivation.
7. Portal forms, texts, stories.
8. Full gate (`lint`, `typecheck`, unit, contract, integration, API, Storybook, e2e) and one manual upgrade of an existing installation.

## 6. Non-functional requirements

| Area | Target | Criteria |
|---|---|---|
| Performance NFR-04 | p95 under 500 ms for categories, units and the staff list | AC-NFR-01 |
| Time budget | Identity answers within 5 s while the catalog hangs | AC-27 |
| Freshness | District and city changes within 2 minutes | AC-08 to AC-11 |
| Reliability | No deactivation after a failed read; no unit lost by a save | AC-12, AC-20, AC-26 |
| Security | Two credentials, `/internal` closed, hostile input 4xx | AC-05, AC-NFR-02 |
| Logs | No secrets or personal data | AC-NFR-03 |
| Language NFR-01 | All catalog names and new texts in `uk` and `en` | AC-01, AC-04, AC-NFR-04 |
| Accessibility NFR-03, NFR-02 | WCAG 2.2 AA on changed staff screens, 360 px | AC-NFR-05, AC-NFR-06 |

Security and accessibility specialist passes are required (`risk.md` 3). No separate load pass: Kyiv has 50 units and 50 routes.

## 7. Open items

Business choices that D-01 to D-06 do not cover. The criteria are written to the recommendation; a different answer changes the named criteria before lock.

| ID | Question | Recommendation |
|---|---|---|
| OI-01 | What do categories of a disabled or unpublished city answer? Old complaints will need category names | 404, like cities, districts, units and objects today. Step 5 decides how an old complaint keeps its category name. AC-06 |
| OI-02 | A unit that staff hold but the catalog never knew (district hidden before the upgrade, or catalog database recreated) has no name. D-02 says staff keep it | Keep it, show "Unknown unit (inactive)", let an approver remove it. Its name is not recovered. AC-25 |
| OI-03 | Disabled or unpublished city: do its units behave as in D-02, and can an executor there be edited? | Units inactive and kept; as today, no city role can be saved there; block and 2FA reset work. AC-28 |
| OI-04 | DOC-05 asks for help with a changed screen; help articles were agreed for step 8 | Add one paragraph about inactive units to the existing `docs/help/{uk,en}/staff-management.md` now; the searchable Help section stays in step 8. AC-33 |

## 8. As built

Accepted by the human on 2026-12-25. Built as specified; tests per criterion are in `traceability.md`. Worth knowing:

- A run whose rollback fails closes its database connection, because a connection that stalls and comes back could otherwise store a half-filled city.
- Database queries also have a client-side time limit, for connections that are lost silently.
- After a role change or approval, identity describes the result with the units it has already read. A slow catalog is waited for once.
- "Try again" at the units of a form also reads the staff and request lists again, and keeps the focus.
- The service refuses to start when its two access tokens are equal.
- A refused unit has its own message in the units field, approved by the human on 2026-12-25.
