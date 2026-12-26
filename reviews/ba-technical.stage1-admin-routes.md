# Technical analysis: stage1-admin-routes (slice 8a-3)

**Verdict: MINOR QUESTIONS.** The slice fits the architecture and the limits: `catalog-service` changes, `api-gateway` only gets routes, and `admin-panel` gets one page. `complaint-service` needs no change if Q-4 is answered as recommended. Four decisions are for the human (section 7).

Paths: `CAT` = `services/catalog-service/src`, `CIT` = `services/catalog-service/test/integration`, `CS` = `services/complaint-service/src`, `AP` = `apps/admin-panel/src`. Everything here was read, not run.

## 1. Inputs reviewed

- `REQUIREMENTS.md`: ADM-04, ADM-06, ADM-07, ADM-10, LIF-01, LIF-02, LIF-08, LIF-09, ANL-01, ANL-04, the glossary and the role table. `ARCHITECTURE.md`: `catalog-service` data, section 8. `app.md`, `SLICES.md`, `PROJECT-SPECIFICATION.md` 3.1, 3.9, 3.10.
- 8a-1 and 8a-2: decisions, criteria, backlogs.
- Code: all of `catalog-service`, the callers of its rules in `complaint-service`, the gateway admin controller, admin contracts, the panel pages, and the tests that touch `routing_rule`.

## 2. Requirement to implementation

| Requirement | Today | Status | What changes |
|---|---|---|---|
| Choose the unit for a category and district (ADM-06) | `routing_rule` holds exactly this, one row per category and district (`drizzle/0000_catalog.sql:60-65`). No endpoint. `saveRoutes` only updates existing rows (`CAT/infrastructure/postgres-category-store.ts:126-134`) | Not implemented | Write operation that also inserts |
| Delete a route (ADM-06, "add, edit and delete ... routes") | Only with its category (`postgres-category-store.ts:136-139`) | Not implemented | Q-2 |
| See missing routes (ADM-06, LIF-02) | The rule exists only inside the submission query (`CAT/infrastructure/postgres-catalog-reader.ts:53-70`) | Not implemented | Admin read with the same meaning |
| New complaints follow the route (LIF-01) | `CS/application/submissions.ts:250` takes `rules.unitId`. `CS/infrastructure/http-catalog.ts` has no cache | Implemented | Nothing; a change works at once |
| No route: "Unrouted" (LIF-02) | `unitId: null` is saved; a transfer looks the unit up again (`CS/domain/transitions.ts:204-210`) | Implemented | Nothing |
| New district gets routes | `giveInitialRoutes` (`CAT/infrastructure/postgres-catalog-writer.ts:171-185`) | Implemented | Nothing |
| Platform admin only | `@AllowStaff('PLATFORM_ADMIN')`; explicit list in `services/api-gateway/src/catalog-admin.controller.ts:16-25` | Pattern exists | New lines, permission matrix |
| Audit (ADM-10, invariant 7) | `writeAudit` (`CAT/infrastructure/admin-database.ts:79-87`) | Pattern exists | DF-6 |

## 3. Facts that shape the solution

- **F-1. Cross-district routes already work.** The query joins the district of the complaint (`place`) and that of the unit (`d`) separately (`postgres-catalog-reader.ts:62-66`). `CIT/submission-rules.spec.ts:69-77` proves that a West complaint can go to an East unit, and becomes unrouted when East is hidden. The database does not require the same district, nor even the same city.
- **F-2. "Missing" has two causes:** no row, or a row that leads to an inactive unit (`ACTIVE`, `postgres-catalog-reader.ts:27`).
- **F-3. In normal use no route is missing today.** Every district and every new category gets its routes (`giveInitialRoutes`; `CAT/domain/routes.ts:12-15`), and a department with a route cannot be deleted. Only a deleted route (Q-2), a cross-district route (Q-1) or a manual database change makes one.
- **F-4. The synchronisation does not undo an admin's routes.** Initial routes are inserted once per district, in the transaction that inserts it, with `ON CONFLICT DO NOTHING`. A removed route does not come back.
- **F-5. The city lock is enough.** `inCity` locks the city (`admin-database.ts:11-35`), and inserting a district needs a key-share lock on the same row. A run that only hides or returns a district does not lock the city, so a unit can become inactive just after it was chosen. That is harmless: it counts as missing.
- **F-6. The panel cannot build the page from present reads.** The public `Unit` has no department ID (`packages/contracts/openapi/api.yaml:1943-1951`), admin lists have no routes, and the public district list omits hidden districts and can be about a minute ahead of the catalog.

## 4. Conflicts and risks (most important first)

- **C-1 (high). The main department text becomes untrue.** The category form says "New complaints will go to this department in every district" (`packages/i18n/src/locales/en-admin.ts:36-37`, also `uk`), and the help says the same twice (`docs/help/en/categories.md`, "Add" and "Edit"). `moveRoutes` moves only routes that lead to the old department (`CAT/domain/routes.ts:21-35`). A route set by hand to a third department stays, and a missing one stays missing. Until now only a database change could cause that; this slice makes it ordinary. See Q-3.
- **C-2 (high). Hidden districts and disabled categories can block a department deletion without a visible reason.** `useOf` counts every route, without looking at the district or category state (`CAT/infrastructure/postgres-department-store.ts:88-97`). If the page leaves these out, the admin is told to repoint routes that no screen shows. See DF-3.
- **C-3 (medium). The version rule has no direct fit.** `ARCHITECTURE.md:353` wants `version` for admin changes. `routing_rule` has none, and a missing route has no row to hold one. A row version also restarts at 1 after delete and add. Raising `category.version` would make two admins who edit different districts, or the category texts, refuse each other. See DF-5.
- **C-4 (medium). Existing complaints do not follow.** Open complaints keep their unit, and a routed one cannot be sent on with the same category and district (`transitions.ts:204`). An unrouted one stays in "Unrouted" after the route is set, until a portal admin sends it on; a platform admin has no complaint actions (`CS/domain/staff-access.ts:21-26`). Without a text, admins will expect otherwise. See Q-4.
- **C-5 (medium). The department page can mislead.** A department without categories shows "No categories" (`AP/screens/department-card.tsx:26-27`) while hand-set routes send it complaints. The deletion refusal says to repoint the routes but not where. See DF-8.
- **C-6 (medium). In-flight requests.** A submission or transfer that has read the old unit may be saved in it up to 4.8 s later. An admin can now repoint the last route and delete the department at once, so this complaint lands in an inactive unit. 8a-2 accepted this effect for category changes; the criteria must allow it here too.
- **C-7 (medium). Choosing a unit of a deleted department.** `units()` in the category store returns units of deleted departments and hidden districts too (`postgres-category-store.ts:79-87`). Reused for validation, it would accept a closed unit. The check belongs inside the city lock, so that of a deletion and a route change at the same time exactly one succeeds.
- **C-8 (low). Size.** Categories are unlimited and routes are categories x districts. Lists use cursor pagination (`ARCHITECTURE.md:351`), and `readPage` knows only categories and departments (`admin-database.ts:37-42`). See DF-2.

No boundary is broken: no other service's database is read, no event changes, and `catalog.changed.v1` stays unpublished.

## 5. Specification and code

| Place | Finding | Rely on |
|---|---|---|
| `PROJECT-SPECIFICATION.md:274` | "no screen or route can create such a route" is true now and false after this slice | Update at Stage 9, with lines 27, 97 and 443 |
| `PROJECT-SPECIFICATION.md:27`, `:97` | "Not built: moderation, reopening", "nothing reopens": already stale since 6b, known | Code |
| `ARCHITECTURE.md:182` | "locks the row of its city first, as the synchronisation does" is too broad (8a-2 backlog B-06) | Code, F-5 |
| `ARCHITECTURE.md:346` | Plans `/admin/routing-rules` and `/admin/units` | Update when the paths are fixed |

## 6. Regression risks

- `CIT/admin-change.spec.ts:22` and `CAT/domain/routes.spec.ts` fix the present move of routes. They must stay green unless Q-3 is answered B.
- `tests/api/src/catalog.spec.ts:89-119` compares all `routing_rule` rows of the seeded cities, and `staff-unrouted.spec.ts` deletes and restores routes there. New API tests must use `ownCity()`.
- `tests/api/src/catalog.spec.ts:112` expects 404 for the public `/cities/{id}/routing-rules`. The new paths must stay under `/admin`.
- `permissions/completeness.spec.ts` fails until each new operation is in `matrix.ts`; the admin paths in `gateway-bypass.spec.ts:37-43` need the new ones too.
- `AP/paths.ts:2` accepts only the city page and `/departments`. Without a change, sign-in loses the new address.
- `CIT/submission-rules.spec.ts:69` must stay green under Q-1 A as well: the rule limits what an admin can save, not what the reader understands.

## 7. Decisions for the human

**Q-1. Which units can be chosen for a district?**
- A (recommended): only active units of the same district, so the choice is in effect a department.
- B: any active unit of the city.
- Reason: the glossary defines a unit as a department in a specific district. With B, hiding East makes routes of West missing, complaints of West appear under an East unit in the later district and department statistics (ANL-01, ANL-04), and the choice grows to departments x districts. A can be widened later without a migration. Under A, "West is served by the East team" is done by giving the staff both units (ROLE-03).

**Q-2. Can an admin remove a route, so that new complaints go to "Unrouted"?**
- A (recommended): yes, after a confirmation that says so.
- B: no, only replace it.
- Reason: ADM-06 says "add, edit and delete", so B needs a change of the requirement. With B and Q-1 A, a missing route could no longer arise in normal use (F-3), and the second half of this slice would show almost nothing.

**Q-3. What happens to routes set by hand when the category gets another main department?**
- A (recommended): keep the rule of 8a-1 (D-03): only routes to the old department move; others stay and missing ones stay missing. Correct the form text and the help in `uk` and `en`.
- B: the new department takes every district, and hand-set routes are lost.
- Reason: A keeps an accepted rule and deliberate choices, and needs only texts. B silently discards work.

**Q-4. What happens to complaints already submitted when a route is set or changed?**
- A (recommended): nothing. Open ones keep their unit; unrouted ones wait until a portal admin sends them on (LIF-08). The page says so.
- B: unrouted complaints get the unit automatically.
- Reason: A works today and matches the rule for category changes. B needs a change in `complaint-service` and a new call or event, which makes a third service and breaks the slice limit.

## 8. Defaults proposed without asking

- **DF-1.** One new page per city, `/cities/{cityId}/routes`, linked beside "Categories" and "Departments" and opened again after sign-in.
- **DF-2.** One admin read under `/admin/cities/{cityId}/...`, paged by category. It carries the districts with their state and the current unit, and each page comes from one consistent reading. Writes address one category and one district. Exact paths are for the specification.
- **DF-3.** Hidden districts and disabled categories are shown and marked, and their routes can be changed. In a hidden district the choice is a unit that is inactive only because the district is hidden. Neither counts as missing.
- **DF-4.** Missing means the same as for a submission (F-2), in a shown district and an enabled category. It is written as text, not only as colour, with the number of missing routes and a way to see only those.
- **DF-5.** A change names the unit that the admin saw, or none. If the current one differs, the answer is 409 `VERSION_CONFLICT`. This covers missing routes and a parallel change of main department, and needs no column. `ARCHITECTURE.md:353` gets this exception.
- **DF-6.** One audit row per saved change, in the same transaction, under the existing type `CATEGORY` with an action of its own and the district with the old and new unit. No migration, because `action` has no check. Saving the same unit changes and records nothing.
- **DF-7.** Each route is saved by an explicit "Save", not on selection: a select can fire on every arrow key. No bulk change.
- **DF-8.** The deletion refusal of a department names the "Routes" page. The department card stays otherwise as it is, and the help explains hand-set routes.
- **DF-9.** A unit without executors can be chosen; the catalog does not know staff. A general notice says so, as in 8a-2 (D-04).
- **DF-10.** Unknown category or district, one of another city, or an unpublished city: 404. A unit that is closed, foreign or not allowed by Q-1: 400 at its field. No new problem code.
- **DF-11.** One help article for routes in `uk` and `en`, plus corrections in `categories.md` and `departments.md`. No event.

## 9. Size

About 10 or 11 criteria: access; list and states; missing routes; set and change with the effect on a new complaint; remove and restore with "Unrouted"; hidden district and disabled category; main department change; department deletion with its race; two admins; audit; one non-functional criterion. It fits only without bulk changes and with Q-4 A. The tier stays Standard: no migration, and no change to the rules of sign-in or roles.

`category-admin.ts` has 209 lines, so a route use case of its own beside it is reasonable.

## 10. Not inspected

`identity-service` beyond its use of unit IDs, `citizen-web`, `service-portal`, `media-service`, CI, screens in a browser, and response times. The reconciliation files of 8a-1 and 8a-2 were not readable for this role; their decisions were taken from the specifications.
