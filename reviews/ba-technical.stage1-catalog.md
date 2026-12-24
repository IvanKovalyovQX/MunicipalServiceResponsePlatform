# Technical analysis: stage1-catalog

**Gate: MINOR QUESTIONS** (four, each with a recommended answer). Nothing contradicts the code beyond repair, but the answers decide the tables and the size of the step, so they are needed before the spec.

**Tier: critical.** New service and database, a public endpoint moves between services, staff role validation gets a new dependency, and new platform-admin permissions (if Q1 is accepted).

## 1. Inputs

- `docs/specs/stage1-catalog/request.md`; `docs/app-core/` (app, REQUIREMENTS, ARCHITECTURE, TESTING, README); `docs/PROJECT-SPECIFICATION.md` (it was being updated for step 2 while I read it); units and permission sections of `docs/specs/stage1-sign-in/spec.md`.
- Code: `identity-service`, `api-gateway`, `geo-service`, `complaint-service/src/domain`, `notification-service` (structure), `tools/osm-import` (districts, seed), `packages/contracts`, `packages/service-kit`, `service-portal` (units), `tests/api`, scripts, Compose, CI.
- Code reading only. No test, container or database was run or read. Not inspected: `citizen-web` screens, `packages/map`, `packages/ui`, Storybook set-up, the Ukrainian texts, and the step 2 spec beyond district matching.

Paths below: `identity/` = `services/identity-service/`, `gateway/` = `services/api-gateway/`, `complaint/` = `services/complaint-service/`.

## 2. Requirement to implementation

| Requirement | Today | Status |
|---|---|---|
| ADM-06 categories, departments, routes | Five departments are constants in `identity/src/domain/units.ts:7-13`. No categories or routes anywhere | Not implemented |
| ADM-07 disable a category | Domain only: `complaint/src/domain/submit.ts:15,35` | Partial |
| ADM-08 settings of this stage | Type only: `complaint/src/domain/settings.ts:2-9`. File size limits are missing from it | Partial |
| LIF-01, LIF-02 routing | The domain receives a ready `unitId` or null (`submit.ts`, `transitions.ts:20`). Nothing computes it | Partial |
| LIF-07 reasons | `transitions.ts:117` compares a code with a list of strings; no texts in two languages | Partial |
| SLA-05 | `dueAt` is stored at submission and reopening, so a later change does not touch old complaints | Ready in the domain; no source of the value |
| CMP-02, CMP-03, CMP-10 | Counts and the daily limit come from settings. Description length 10 and 2000 are constants (`submit.ts:6-7`); ADM-08 does not make them configurable | Partial |
| Section 7.3, A9 | Departments exist as names only; categories and examples do not | Not implemented |
| ROLE-03, STF-01, STF-03 | Built on derived units (section 3) | Must keep working |
| ADM-10 audit | Pattern exists: `staff_audit_log` with an append-only trigger (`identity/drizzle/0000_identity.sql:138-157`) | Reuse the pattern |

## 3. Main findings

### F1. Unit IDs can move without a data migration, if one formula is copied exactly (HIGH)

- A unit ID is UUIDv5 of a fixed namespace and `<districtId>:<code>` (`identity/src/domain/units.ts:5,38-39`), guarded by an inline snapshot (`units.spec.ts:33-37`).
- IDs are stored in `staff_role.unit_id` and `access_request.unit_ids` (`identity/src/infrastructure/schema.ts:40-45,59`). If the catalog creates the same IDs, neither needs a change.
- The sign-in spec (5.3) also fixes **department** IDs as UUIDv5 of `<cityId>:<code>`. No code computes them, so this is easy to miss.
- District IDs survive a re-import: matching is by OSM ID, then name, then overlap (`tools/osm-import/src/match-districts.ts:10-47`).
- Move the function, namespace, codes and snapshot test to the catalog, and delete them from identity in the same change.

### F2. The catalog cannot be filled by a seed command; it must learn districts while running (HIGH)

- `env:start` runs infrastructure, migrations, seed and map import, and only then `pnpm dev` (`package.json`). `geo-service` is not running during the seed. `tests/api/stack/prepare.ts:41-44` has the same order. A command that asks geo over HTTP would fail in both.
- The importer writes straight into the `geo` database and publishes no event. `geo-service` has no outbox. `geo.changed.v1` would be a separate piece of work.
- Workable within the rules: the catalog reads the public `GET /cities` and `GET /cities/{id}/districts` in the background, soon after start and then at intervals, and stores what it needs.

Cases the design must cover:

| Case | Why it matters |
|---|---|
| Geo unavailable, or a page fails halfway | Must change nothing. Hiding is allowed only after every page was read |
| Hidden district, disabled or unpublished city | Geo just omits it or answers 404 (`postgres-map-catalog.ts:35-60`). Units must become inactive, never deleted: staff and complaints refer to them |
| District returns | The same ID becomes active again |
| Never synchronised yet | Must answer "unavailable" (502 or 503), not 404 or an empty list. The portal would show an empty list as "This city has no units yet" |
| Admin removed a route or changed a department | The next run must not create it again. Initial data is given once per city and once per district |
| Two instances | Fixed IDs plus "insert if absent" make the run repeatable |

### F3. The planned tables are too small (HIGH)

ARCHITECTURE, lines 158-163, against what the code and requirements need:

| Table | Missing | Needed by |
|---|---|---|
| `unit` | Status; district name in two languages | F2; the API returns `name` as department and district (`packages/contracts/openapi/api.yaml`, `Unit`) |
| City and district copy | City ID, last successful synchronisation, "initial data given" mark | F2 |
| `category` | Its department. Section 7.3 defines category to department, but the plan has only category + district to unit | Routes of a new district or category (Q3) |
| `setting` | A typed list of keys. Version for simultaneous edits | Invariant 9, admin API |
| Audit log | The table itself | ADM-10, invariant 7 |

`setting` is per city, while ADM-08 says "portal settings" and CMP-10 gives a resident 10 complaints a day without naming a city. With city settings, step 5 must decide whether the count is per city.

### F4. Identity will depend on two services, and the time budget is tight (HIGH)

- `HttpGeoDirectory` returns the city and its derived units together (`identity/src/infrastructure/geo-directory.ts:35-51`). Units must come from the catalog, city names stay with geo.
- The calls run in parallel with a 3 s limit because the gateway gives up after 5 s (`geo-directory.ts:36`, `gateway/src/upstream.ts:34`). If the catalog asked geo while answering identity, the limits would add up. **The catalog must answer from its own database only.**
- `resolveAssignment` asks for units for every role except platform admin (`identity/src/application/staff-scope.ts:40`), though only `EXECUTOR` has units (`roles.ts:52`). After the split, controller and portal admin requests need only geo, so a catalog outage blocks only executor assignments.
- Decisions already fail closed with 502, and screens use a 5-minute memory, then a dash or "units could not be loaded" (`geo-directory.ts:54-63`, `staff-views.ts:20-37`, `holder-details.tsx:12-16`). Keep this, but separately for city and units: today one failure hides both.
- `holder-details.tsx:12` assumes that an executor without visible units means a loading error. Once units can be inactive, that text would be wrong, so identity needs inactive units for display and active ones for decisions.
- Rejecting a request and blocking staff do not need units and must keep working (`geo-down.spec.ts:29-45`).

### F5. Deletion cannot be checked inside the catalog (HIGH, Q2)

ADM-06 allows deletion; ADM-07 forbids it for a category with complaints. Complaints live in `complaint-service`, which has no API or database yet; staff units live in identity. Asking identity would also create a cycle, because identity asks the catalog.

### F6. `catalog.changed.v1` would be lost if built now (MEDIUM, Q4)

- Its only listed consumer is analytics, stage 2 (ARCHITECTURE:344).
- The relay publishes to a topic exchange and marks the row as published (`identity/src/infrastructure/outbox-relay.ts:86-115`). With no bound queue the broker drops the message. The same already happens to `staff.blocked.v1`.
- TESTING requires a message pact for every pair; without a consumer there is none to write.
- The relay is tied to identity's schema and the notification queue, so it would be copied or extracted for no user.
- Invariant 6 is not broken: it says how events are published, not that every change needs one.

### F7. The gateway knows only one protected service (MEDIUM)

- The audience is fixed as `'identity-service'` (`gateway/src/identity.controller.ts:51-56`), and a service refuses an assertion for another audience (`packages/service-kit/src/assertion.ts:65`). `SessionGate` already takes the audience as a parameter, so the change is small.
- `createGatewayApp(geo, identity?)` is called by unit, integration and contract tests; a third upstream changes them all.
- Unlike the public geo routes, catalog routes need a service credential, as identity's do (`identity/src/api/access.ts:46-64`). Geo has none, so it is not the pattern to copy here.
- `GET /cities/:cityId/units` moves from the identity list to the catalog list. The public contract and portal stay as they are.

### F8. Domain gaps that step 5 or 6 will meet (MEDIUM, not to be fixed here)

1. **An unrouted complaint can get stuck.** `transfer` refuses the same category and district (`transitions.ts:102`). If an admin adds the missing route, no command routes the waiting complaint again. Either a new command or a catalog event consumed by `complaint-service` is needed; the second would give the event of F6 a real consumer.
2. `transfer` does not receive the state of the category, so it can move a complaint into a disabled one; `submit` cannot.
3. `ComplaintSettings` uses hours and reason codes. The catalog should return exactly this shape.
4. File sizes belong to `media-service`, which will be another caller of the catalog. TESTING section 3 lists only `complaint-service`.

## 4. What breaks or must change

| Place | Effect |
|---|---|
| `tests/api/src/log-scan.spec.ts:30-36` | Exact list of log files; a new service fails it |
| `tests/api/src/gateway-bypass.spec.ts:54-64` | Sends every operation except geo ones to identity and expects 401. Catalog routes would answer 404 there. They need their own check against the catalog |
| `gateway/src/app.spec.ts:117` | Every route is either identity or geo |
| `tests/api/src/permissions/permissions.spec.ts:89-117` | Replaces only one path parameter and uses the city ID by default; "ok" does not accept 404. Admin routes need real IDs |
| `tests/api/src/staff.spec.ts:31` | Expects exactly 10 units in city A. Tests run in parallel, so a test that adds a department or changes a setting in city A disturbs others |
| `tests/api/stack/env.ts:32-58`, `prepare.ts:29` | Database names are listed. **Without an override of `CATALOG_DATABASE_URL`, the API tests would use the development catalog** |
| `tests/api/stack/services.ts` | The catalog must be ready with units before the first access request, which takes the first unit of a city (`fixtures/people.ts:77-85`) |
| `services/geo-service/test/contract/provider.spec.ts:91` | Consumer list; add the catalog |
| `identity/test/contract/geo.consumer.spec.ts`, `test/integration/harness.ts:108-118` | Units come from the catalog; the outage switch becomes two |
| `turbo.json` | Contract order: gateway and identity before catalog; catalog before geo. I see no cycle |
| `scripts/ensure-databases.mjs:4`, `package.json` `db:migrate`, `.env.example` | Add database, migration, URL, port, credentials |
| `.github/workflows/ci.yml` | No new job; the existing scripts pick the service up |

**Existing installations.** `infra:up` adds missing variables and databases and keeps the rest (`scripts/ensure-env.mjs`, `ensure-databases.mjs`), so `pnpm env:start` is enough. `pnpm dev` alone after an update stops at a missing variable, as in step 1. No row in `identity` or `geo` changes. Units of districts that are already hidden will not exist in the new catalog; they are not shown today either.

**Reuse.** Service layout, append-only audit trigger, `newId`, migration runner, `/internal` with one credential per caller, health checks. `AccessGuard`, `BodyReader` and `openDatabase` (with a fix for a drizzle connection leak, `identity/src/infrastructure/database.ts:19-36`) are inside identity. A second user justifies moving them to `service-kit`; copying security code is worse.

## 5. Specification against code

| Point | Correct side |
|---|---|
| Sign-in spec 5.3 fixes department IDs; no code computes them | The spec. The catalog must follow it |
| ARCHITECTURE tables for the catalog (F3) | Neither is built. Update the document with the spec |
| ARCHITECTURE:143 and the project specification: identity serves units until the catalog exists | Match the code; both change with this step |
| District matching in the project specification, after the step 2 update | Matches the code |

## 6. Questions

| No. | Question | Options | Recommendation |
|---|---|---|---|
| Q1 | Does this step include the API that changes the catalog, or only reading? The request puts only the **screens** in step 8 | A. Change API for categories, departments, routes and settings, platform admin only, with audit. B. Reading and initial data only; the change API comes with step 8 | **A.** Step 5 must prove a disabled category (API-14), a missing route (API-11) and a changed deadline (SLA-05). With B its tests need another way in. Cost: more permissions and tests now |
| Q2 | What does "delete" mean while nobody can check for complaints or staff? | A. Categories, departments and units are only disabled; only routes are deleted. Real deletion of an unused category is added with complaints. B. Delete if the catalog itself sees no use. C. Ask the other services first | **A.** B can leave staff and complaints pointing at nothing. C creates a cycle with identity. ADM-06 is then met in part until step 5, which should be recorded |
| Q3 | Who handles complaints of a **new** district or category before an admin sets routes? | A. Each category has a main department; missing routes are filled from it once, and an admin can change or remove them. B. No route: complaints go to "Unrouted" | **A.** It matches the table in 7.3 and today's behaviour, where a new district gets its units by itself. With B every new category in a city needs a route for each district by hand. Adds one field to the planned `category` table |
| Q4 | Build `catalog.changed.v1` now? | A. No: build it with its first consumer; the audit log keeps the history meanwhile. B. Yes, with outbox and relay | **A.** With B the messages are dropped by the broker (F6). The first consumer may be step 5 or 6 (F8.1), not analytics |

## 7. Technical defaults (proposals, used unless someone objects)

1. The catalog reads geo in the background: quick retries until the first success, then every minute. It answers only from its own database. Readiness is refused until the first successful synchronisation, and later depends only on its database.
2. The `/units` route and its derivation leave identity in the same change; no double period, since there is no production.
3. Public: `GET /cities/{id}/units` (active only) and `GET /cities/{id}/categories` (names, examples, enabled mark). Guests see category names in the history, so it needs no session, and old complaints still need the name of a disabled category.
4. Internal, one credential per caller: units with status for identity. The routing and settings calls for `complaint-service` are designed with their consumer in step 5; here only the data and rules are ready.
5. Settings are per city, with typed keys and checked ranges. Initial values are written once. A missing setting is an error, never a constant in code. Deadline and window are stored in hours.
6. Rejection reasons are stored as a permanent code with `uk` and `en` texts. The four codes are those in `complaint/src/domain/fixtures.ts`.
7. No cache for settings or routes at first: they are small indexed reads. Behaviour of submission while the catalog is down is a step 5 decision.
8. Simultaneous edits: a version on the row, 409 `CONFLICT` on a mismatch.
9. Permissions: only `PLATFORM_ADMIN` changes the catalog (role table, section 2). Every new route goes into OpenAPI and the permission matrix.
10. Units of new departments get a fixed ID from district and department, so a repeated run creates no duplicates.
11. Ports 3005 (development) and 4005 (tests); databases `catalog`, `catalog_test`, `catalog_api`.
12. Tests that change the catalog use their own categories and departments, and the exact count in `staff.spec.ts` becomes a check for the five known departments.
13. `help_article` stays out: help is step 8.

## 8. Lower-priority notes

- README lists "categories, routing, resolution deadline and limits" for the stage 1 admin panel; the request adds the reopening window and rejection reasons. The request is broader, not contradictory.
- An access request that waits while its unit becomes inactive is refused on approval with a field error on units. The approver can choose another unit. This is correct, but needs a test.
- An assertion can be up to 60 seconds old. Identity re-reads the account; the catalog cannot. The gateway checks the session on every request, so the remaining window is seconds.

## 9. Verdict

**MINOR QUESTIONS.** With the recommended answers the step is feasible within the current architecture. The largest risks are F2 (learning districts without damaging data), F1 (permanent IDs) and F4 (staff approval during an outage).
