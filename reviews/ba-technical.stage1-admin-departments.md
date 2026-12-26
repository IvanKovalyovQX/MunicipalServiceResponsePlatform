# BA technical review: stage1-admin-departments (slice 8a-2)

Base: `4ddd01a` plus the uncommitted working tree. All statements come from reading code; no test, build or service was run. `ba-business` was not read.

`CAT` = `services/catalog-service`, `CS` = `services/complaint-service`, `ID` = `services/identity-service`, `GW` = `services/api-gateway`.

## Summary

- **Verdict: MINOR QUESTIONS.** Adding and editing are straightforward extensions of 8a-1. The one hard part is what "delete" means.
- **Physical deletion of units does not fit the slice.** Unit IDs are stored in `CS` and `ID`, so a safe check needs `CAT` + `CS` + `ID` (3 services, limit 2) and a time limit that `ID` does not have.
- **Recommended: "delete" removes the department from every list and choice, and its units stay in the database as inactive.** `ADM-04` already defines this for units of a district that disappears, and `ID`, `CS` and the staff portal already support it. Then only `CAT` changes, plus `GW` routes and `apps/admin-panel`. It fits.
- **One change is easy to miss:** the state of a department has no effect on its units today. Without changing three queries, units of a deleted department would still be offered to staff.

## 1. Inputs reviewed

- Task text; `REQUIREMENTS.md` (ADM-04, ADM-06, ADM-07, ADM-10, LIF-01, LIF-02, LIF-08, LIF-09, STF-03, STF-06, ANL-01), `ARCHITECTURE.md`, `app.md`, `SLICES.md`, `docs/PROJECT-SPECIFICATION.md` (sections 1, 3.1, 3.6, 3.7, 3.9, 5.4, 9, 11), 8a-1 `spec.md` and backlog.
- `CAT`: migrations, domain, application, infrastructure, API, main integration tests. `CS`: access guard, category use, submissions, staff actions and reads, transitions, indexes. `ID`: access requests, staff administration, unit lookups, internal API, database setup. `GW`: catalog routes. `apps/admin-panel`, `apps/service-portal` (unit options), contracts, permission matrix, `gateway-bypass.spec.ts`.

**Not inspected:** `citizen-web`, `media-service`, `geo-service` internals, Storybook visuals, performance scripts in detail, production deployment. `notification-service/src` was only searched: it does not mention units.

## 2. Requirement to implementation map

| ID | Requirement | Present code | Status | Change |
|---|---|---|---|---|
| R-1 | List departments | `GET /admin/cities/{id}/departments` (`CAT/src/api/admin.controller.ts`); `AdminDepartment` = id, name, enabled | PARTIAL | Add `version`; leave out deleted ones |
| R-2 | Add a department | None | NOT IMPLEMENTED | `POST`, new use case in `CAT` |
| R-3 | A new one gets a unit in every district | `addMissingUnits` in `postgres-catalog-writer.ts` does it at the next run, for **active** districts only | PARTIAL | Create units in the same transaction, for all districts (F-3) |
| R-4 | Edit a department | None; `department` has no `version` | NOT IMPLEMENTED | `PUT`, migration |
| R-5 | Delete a department | None. FKs from `category` and `unit` stop a plain `DELETE` | NOT IMPLEMENTED | Q-1 |
| R-6 | Each category has a main department | `category.department_id NOT NULL`; `requireDepartment` refuses one that is not enabled | IMPLEMENTED | Must also refuse a deleted one |
| R-7 | A new district gets a unit of every department and the routes | `addMissingUnits`, `giveInitialRoutes`; both read the tables, not the initial list, so added departments are included | IMPLEMENTED | Skip deleted ones; prove with a test |
| R-8 | Only a platform admin; ADM-10 audit | `AllowStaff('PLATFORM_ADMIN')`; `catalog_audit_log` accepts only `CATEGORY` | PARTIAL | Widen the check constraint |
| R-9 | Panel screen | `/cities/:cityId` is the category list; no screen or navigation for departments | NOT IMPLEMENTED | New route, link between the two lists |

## 3. Feasibility and boundaries

**Services that must change (recommended design):** `CAT` only. `GW` gets three routes (not counted). Application: `apps/admin-panel`. Also `packages/contracts`, `packages/i18n`, tests, help articles.

**Limits:** 1 service, 1 application, about 11 or 12 criteria. **It fits, with no spare room**; a disable/enable pair (Q-3) or a check in `CS` (Q-2) could push it over 12.

Existing parts to reuse: the city lock (`inCity`), version rule, `normaliseText` / `textProblem` / `reusedNames`, audit writer, `Checks` in `admin-requests.ts`, dialogs in `packages/ui`.

**Who holds unit IDs and names**

| Where | What | Effect of an inactive unit | Effect of a missing unit |
|---|---|---|---|
| `CAT` `routing_rule` | `unit_id` (FK) | `submission-rules` returns no unit, so complaints become unrouted | Not possible (FK) |
| `ID` `staff_role.unit_id` | ID only, no FK | Kept, marked inactive, cannot be newly assigned (`domain/roles.ts`, `assign`) | "Unknown unit" without a name (`domain/staff-units.ts`) |
| `ID` `access_request.unit_ids` | ID only | Approval refused with 400 `unitIds`; the portal explains it | The same, but without a name |
| `ID` `HttpCatalogDirectory.lastAnswers` | Names in memory | Refreshed on each read; used only in an outage | Old name during an outage |
| `CS` `complaint.unit_id` | ID only | Work and reopening go on (`reopen-units.spec.ts`) | Unit without a name on card and list |
| `CS` `complaint_log.payload` | IDs of transfers, append-only | Name still found | History loses the name for good |
| `CS` `staff_access.unit_ids`, signed assertion | IDs | Nothing | Nothing, as long as IDs are never reused |
| Public `GET /cities/{id}/units` | Read from `CAT`, `no-store` | Not listed | A page walk whose cursor is that unit fails with 400 |

## 4. Conflicts and findings

### F-1 (HIGH). Physical deletion needs three services and has an unbounded race

- `CS` must say whether a complaint of any status has the unit: a closed one can be reopened into it (LIF-09), and the history names it. The credential exists (`COMPLAINT_CATALOG_TOKEN`), but there is no endpoint. The unit indexes are partial by status (`0001_staff_queue.sql`), so a query without a status would not use them.
- `ID` must say whether anybody holds the unit. There is no endpoint, no credential for `CAT` (`ID/src/api/access.ts` knows gateway, notification, complaint) and no address of `ID` in the `CAT` settings. `CS.staff_access` is no substitute: approving a request publishes `staff.access-decided.v1`, not `staff.access-changed.v1`, so new staff are missing there.
- **Race with approvals and role changes.** `AccessRequests.decide` and `changeRole` read the units first and save later. `ID` sets no `statement_timeout` or `transaction_timeout`, and `lockName` waits without a limit. The 10-second rule of 8a-1 is proven for `CS` only (`scripts/deletion-timing.spec.mjs`), so it would not protect `ID`.
- **Race with submissions and transfers.** A request that read its unit before the route moved can be saved up to 4.8 s later. Nothing records when the last route left a department, so there is no moment to count from.
- It also contradicts the comment in `0000_catalog.sql` ("Never deleted: staff and complaints refer to it") and would remove the names that statistics by department need later (ANL-01).

With units kept as inactive, all of these races end in a state that is already allowed: a complaint or an executor in an inactive unit. No call and no waiting time are needed.

### F-2 (HIGH). The state of a department does not affect its units

`UNITS`, `RULES` and `activeUnits` in `postgres-catalog-reader.ts` compute "active" from district and city only. `department.status` is read in one rule: the choice of a main department. A deleted or disabled department would therefore still take complaints, appear in the public unit list and be assignable. All three queries must change together. LIF-08 ("a place that has no active department") already expects this.

### F-3 (HIGH). Units only for active districts would leave wrong routes for good

- Today every department has a unit in every known district, because departments and districts start together. A new department breaks this if it gets units in active districts only.
- `addMissingUnits` repairs the **unit** when the district returns, but `giveInitialRoutes` runs once per district (`initial_routes_at`). A category that moved to the new department meanwhile keeps its old route there: `moveRoutes` leaves a route alone when the new department has no unit. A category added meanwhile gets no route there.
- The city lock does not prevent it. The synchronisation takes a lock on the city only when it publishes it or inserts a district. Reactivating a known district locks no city row, so it can run beside an admin change.

Creating the units **in every district, active or not, in the same transaction** removes both the gap and the race. With a new district the present lock is enough: the foreign key makes one side wait for the other. A run that sees the new department finds no missing units.

### F-4 (MEDIUM). Unit IDs must come from a random code

`unitId(districtId, code)` is computed. If the code came from the name, a department deleted and added again would get the **same unit IDs**, and staff who still hold the old units would gain access to its complaints. Use `added-<uuid>` as for categories, compute the unit ID with the same function, and never reuse a code. The unique key on `(city_id, code)` stays in force for deleted departments.

### F-5 (MEDIUM). Deletion must be refused while something leads to the department

- A category, enabled **or disabled**, that has it as main department. If disabled ones did not count, enabling such a category later would send complaints to inactive units, and `change()` checks the department only when it changes.
- Any row of `routing_rule` that leads to one of its units, including those in inactive districts. Today this follows from the first rule in normal use, but 8a-3 adds routes by hand.

Both checks are local and run under the city lock, so a parallel change of a category cannot slip through. Every initial department is the main department of a category, so the admin must move that category first; the message has to say so.

### F-6 (MEDIUM). Work left in a deleted department can get stuck

Existing executors can finish it. But an inactive unit gets no new staff, and a routed complaint can be transferred only with another category or district (`CS/src/domain/transitions.ts`, line 204). If the last executor leaves, a portal admin can only reject it or change its category or district. The same is true today for a district that disappears. See Q-2.

### F-7 (MEDIUM). Renaming acts at once on old complaints

A category name is copied into each complaint; a unit name is not. It is built on every read from department and district (`unitName`). A rename therefore changes the queue, the card and the whole history of old complaints immediately, and the staff lists of `ID`. This differs from what 8a-1 taught the admin about categories. See Q-4.

### F-8 (MEDIUM). Migration and rollback

Migration `0002` for `CAT`, additions only:

- `department.version integer NOT NULL DEFAULT 1`. Existing rows get 1; no data is rewritten.
- `department.deleted_at timestamptz`.
- The check on `catalog_audit_log.entity_type` also accepts `DEPARTMENT`. The append-only trigger does not block this.

Rollback of the code without the database: added departments keep working, also for new districts. **Units of deleted departments become active again** in the old code and are offered to staff, though no route leads to them. Setting `status = 'DISABLED'` together with `deleted_at` at least keeps the old panel from offering the department to categories. This is acceptable if it is written down.

### F-9 (LOW). Contracts and tests

- `AdminDepartment` gets a required `version`. The gateway stub (`catalog-stub.ts`), panel consumer, `CAT` provider test and panel story data must follow. The public `Unit` and internal `CityUnit` do not change.
- `gateway-bypass.spec.ts` line 134 expects exactly 5 admin operations: it becomes 8. The permission matrix needs three rows, or the build fails.
- Tests that expect 5 departments or 10 units per city (`admin-reads`, `sync`, `sync-failures`, `initial-data`, `own-city.ts`) check the initial data and stay right **if** the new tests use a city of their own. API and E2E tests must use `ownCity()`, not the seeded cities.
- `scripts/deletion-timing.spec.mjs` reads `ADMIN_WRITE_MS` from `postgres-category-store.ts` by path. Moving `inCity` to a shared file breaks it unless the constant stays or the script follows.

### F-10 (LOW). File size and structure

`postgres-category-store.ts` (201 lines), `category-admin.ts` (218) and `categories.tsx` (232) would pass 300 if departments were added to them. Separate files for departments are needed, sharing the city transaction and the audit writer. In the panel the logic around dialogs and messages is written for categories; either share it or accept a small repetition.

**Lower-priority notes**

- `ID` accepts at most 200 units per person or request (`input.ts`). With 10 districts, 20 departments reach it. The unit form is a flat list of checkboxes and grows by one per district with each department.
- The internal unit list is not paged and is read for staff lists; a few hundred units are no concern.
- New positions must count deleted departments too, so the order stays unique.
- A department disabled by hand in the database: after F-2 its units become inactive. No product function creates such a row today.
- B-01 to B-03 of the 8a-1 backlog would be repeated if the category screen is copied as it is.

## 5. Specification and implementation drift

| Document | Says | Code | Rely on |
|---|---|---|---|
| `ARCHITECTURE.md`, catalog section | Every change locks its city first, "as the synchronisation does" | The synchronisation locks the city only when it publishes it or inserts a district | Code (F-3) |
| `ARCHITECTURE.md`, `unit` | Active while city and district are | The same | Both agree, but the text must change with F-2 |
| `REQUIREMENTS.md` LIF-08 | "No active department" | Only district and city count | Requirement; F-2 closes the gap |
| `ARCHITECTURE.md`, `department` | Has `status` | Column exists, no function sets it | Code |
| `PROJECT-SPECIFICATION.md` lines 27, 97, 171 | Moderation and reopening not built; "nothing reopens"; evidence cannot be hidden before 6b | 6b is accepted, `reopening.ts` and `moderation.ts` exist | Code; correct at stage 9 |

For departments, units and routes, `PROJECT-SPECIFICATION.md` (3.1, 3.9, 5.4) matches the code.

## 6. Regression risks

1. **Routing (`submission-rules`).** The changed `RULES` query serves every submission, transfer, rejection and closing. A mistake makes complaints unrouted without an error. Cover it with the existing `submission-rules.spec.ts` plus cases for a deleted department.
2. **Synchronisation.** Changes to `addMissingUnits` affect every city every 60 s. The race tests in `admin-sync-race.spec.ts` need a department variant and a variant with a returning district.
3. **Staff assignment.** `ID` is not changed, but its behaviour follows the `active` flag. An API test should show that a held unit of a deleted department stays and a new assignment is refused.
4. **Accepted category code**, if the city transaction is moved to a shared file.
5. **Category form.** It names each category's department from the same list. A deleted one is never missing there only because of F-5.

## 7. Questions

Sizes are relative to this slice: S, M, L.

### Real decisions

**Q-1. What does deleting a department do to its units?**

| Option | Services | Size | Risk |
|---|---|---|---|
| **A. The department leaves all lists and choices; its units stay stored as inactive (recommended)** | `CAT` | S | Low. Staff still see the inactive unit on old complaints and people. Final: adding it again makes new units, and staff must be assigned again |
| B. Physical deletion if no complaint and no staff member ever used it | `CAT`, `CS`, `ID` | L | High: F-1. Over the limit; needs a new credential and time limits in `ID`. Tier becomes Critical |
| C. Physical deletion, asking only `CS` | `CAT`, `CS` | M | Executors keep a nameless "Unknown unit"; the approval race stays open |

Consequence of A: `ADM-06` "delete" is met for the admin, and the requirement text should say that units become inactive, as `ADM-04` does.

**Q-2. May a department be deleted while it has active complaints or staff?** (only with Q-1 A)

| Option | Services | Size | Risk |
|---|---|---|---|
| **A. Yes; the confirmation explains it: staff keep their units and finish the work, nobody new can be assigned (recommended)** | `CAT` | S | F-6: work can get stuck if the last executor leaves |
| B. Refuse while there are `OPEN` or `IN_PROGRESS` complaints | `CAT`, `CS` | M | Fits the services, but adds an endpoint, a 503 case and one or two criteria. `complaint_active_unit` can serve the query, and the present credential is enough. A complaint saved a moment later or reopened still lands there |
| C. Refuse also while staff hold its units | `CAT`, `CS`, `ID` | L | Over the limit |

A follows the rule for districts (ADM-04). Choose B if stuck complaints weigh more than the extra work; it can also be added later without changing data.

**Q-3. Can a department also be disabled and enabled, like a category?**

- **A. No (recommended), size S.** `ADM-06` asks for add, edit and delete only. With Q-1 A no waiting step is needed before deletion.
- B. Yes, size M. A reversible pause, but it needs a rule for categories that lead there, two more actions and about two criteria; the slice would probably exceed 12.

**Q-4. Does a new name also show on old complaints?**

- **A. Yes, everywhere at once (recommended), size S.** This is how the code works; the edit form says so.
- B. Old complaints keep the old name, size L: a new column in `CS`, filling it for existing rows, and a changed event or call.

### Defaults (used unless somebody objects)

| ID | Default |
|---|---|
| D-1 | A new department gets a unit in **every** district of the city, active or not, in the same transaction (F-3). It gets no routes: no category leads to it yet |
| D-2 | Random ID and code; unit IDs computed from the code; codes never reused (F-4) |
| D-3 | Names in `uk` and `en`, 2 to 80 characters, with the same cleaning as for categories; unique in the city per language among departments that are not deleted |
| D-4 | A new one stands last; the order cannot be changed |
| D-5 | Deletion is refused (409) while any category, also a disabled one, has it as main department, or any route leads to its units (F-5). The last department needs no rule of its own |
| D-6 | `version` as for categories: a stale one gets 409; a save without a difference changes and records nothing |
| D-7 | API: `POST /admin/cities/{cityId}/departments`, `PUT` and `DELETE /admin/departments/{id}` (`?version=`); platform admin only; published cities only |
| D-8 | Audit entry `DEPARTMENT` in the same transaction, with old and new names |
| D-9 | Deleted ones get no units in new districts |
| D-10 | Migration only adds; `deleted_at` together with `status = 'DISABLED'`; rollback effect as in F-8 is accepted |
| D-11 | Panel: a second page per city with a link between categories and departments; existing addresses stay |
| D-12 | No event is published, as in 8a-1 |

## 8. Split

**Not needed** with Q-1 A, Q-2 A or B, and Q-3 A. If the criteria exceed 12 (most likely with Q-2 B or Q-3 B):

1. **8a-2a:** list, add, edit, units in every district, audit, panel page (`CAT`, `admin-panel`).
2. **8a-2b:** deletion, with the checks chosen in Q-2 (`CAT`, perhaps `CS`, `admin-panel`).

With Q-1 B, 8a-2b alone needs three services, so the human would have to allow an exception or first add a separate preparatory slice for `ID`.

8a-3 depends on two results of this slice: a unit for every department in every district, and F-5 counting routes as well as main departments.

## 9. Verdict

**MINOR QUESTIONS.** Four decisions (Q-1 to Q-4), each with a recommended answer that needs no change to `CS`, `ID` or the staff portal. Tier **Standard** holds for the recommended answers: rules of roles and units do not change, and existing rows only get a default version. Q-1 B, Q-2 C or Q-4 B would raise it to Critical.
