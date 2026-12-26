# Specification: stage1-admin-routes (slice 8a-3)

Stage 1, step 8, third delivery: the platform admin manages the routes of complaints. Base: commit `a943c97` and the approved new text of ADM-06 (uncommitted in `REQUIREMENTS.md`). Sources: `reviews/reconcile.stage1-admin-routes.md` (it wins over both analyses), both BA reports, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `app.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). "8a-1 spec" is [the specification of the categories](../stage1-admin-categories/spec.md), "8a-2 spec" [that of the departments](../stage1-admin-departments/spec.md); their rules apply here where this file says so.

`CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `GW` is `services/api-gateway`. Statements about the code come from reading it; nothing was run.

A **route** says which unit gets the complaints of one category in one district (table `routing_rule`, at most one row for each pair).

## 1. Goal and user value

The platform admin of a city decides, without a developer, which unit gets the complaints of each category in each district, can leave a pair without a unit on purpose, and sees where a route is missing, so that complaints do not wait in "Unrouted" unnoticed.

## 2. Scope

**In scope:** ADM-06 for routes: see, set, change and remove; missing routes; the audit record; a "Routes" page in `apps/admin-panel`; corrected texts of the category form, of the refusal to delete a department and of the help. One service changes (`CAT`); `GW` only gets routes.

**Already built, only proved again** (no product change):

| What | Where |
|---|---|
| A new complaint and a transfer ask the catalog for the unit of the pair, without a cache | `CS/src/application/submissions.ts`, `infrastructure/http-catalog.ts` |
| Without a unit a complaint is saved as "Unrouted"; a transfer there is refused | `CS/src/domain/transitions.ts`, `application/problems.ts` |
| A new district gets the initial routes once; a removed route does not come back | `giveInitialRoutes` in `CAT/src/infrastructure/postgres-catalog-writer.ts` |
| A new main department moves only the routes that lead to the old one | `CAT/src/domain/routes.ts` |
| A department with a route cannot be deleted | `CAT` department store |

**Out of scope:** routes to a unit of another district; bulk changes; routing waiting complaints automatically; a mark for units without executors (needs `ID`); changing the department card; search or folding on the new page; 8b; 8c; stage 3. No change of `CS`, `ID`, `apps/service-portal`, `apps/citizen-web`. No migration, no event, no change of roles or sign-in.

## 3. Decisions

From the reconciliation of 2026-12-26. D-01 to D-06 are the human's answers to Q-1 to Q-6, D-07 to D-14 the settled points S-1 to S-8, D-15 to D-22 the agreed defaults.

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 | A route leads to a unit of the same district, so the choice is in effect a department |
| D-02 | Q-2 | A route can be removed, after a warning; new complaints then go to "Unrouted" |
| D-03 | Q-3 | A new main department moves only the routes to the old one (as 8a-1). Routes set by hand stay, missing ones stay missing. The texts are corrected |
| D-04 | Q-4 | A change does nothing to complaints already submitted. Unrouted ones wait until a portal admin sends them on; the page says so |
| D-05 | Q-5 | A fixed note about executors; no mark for each unit |
| D-06 | Q-6 | ADM-06: a route leads to a unit in the same district; a new main department changes only routes to the old one; complaints without a route go to "Unrouted" |
| D-07 | S-1 | A choice is offered and accepted when the unit is in the district of the route and its department is not deleted, also in a hidden district |
| D-08 | S-2 | Missing: no route, or a route to an inactive unit, in a shown district. The number counts enabled categories only; a disabled category is marked, not counted; a hidden district is marked as hidden, not missing |
| D-09 | S-3 | The page can show only the missing routes and marks a route that differs from the main department |
| D-10 | S-4 | A change names the unit that the admin saw, or none; if the current one differs, 409 `VERSION_CONFLICT`. A change of the category that does not touch this route does not refuse it. An exception to the `version` rule of `ARCHITECTURE.md` |
| D-11 | S-5 | Each route is saved by an explicit "Save"; no bulk change |
| D-12 | S-6 | Audit: entity `CATEGORY`, an own action, district, old and new unit; saving the same unit changes and records nothing |
| D-13 | S-7 | A route to a unit of another district (only by a change in the database) is shown as it is; only units of the same district are offered |
| D-14 | S-8 | A complaint under way at the moment of a change may still be saved in the old unit up to 4.8 s later |
| D-15 | DF-11 | Platform admin only; published cities only; others as in 8a-1 |
| D-16 | DF-01, DF-03 | A page for each city, `/cities/{cityId}/routes`, linked with "Categories" and "Departments" |
| D-17 | DF-02 | One admin read paged by category, with the districts and the current unit; a write addresses one category and one district |
| D-18 | DF-10 | Unknown category or district, one of another city, unpublished city: 404. A unit that is not allowed: 400 at its field. No new problem code |
| D-19 | DF-04, DF-05 | Hidden districts and disabled categories are shown, marked and can be changed |
| D-20 | DF-06 | After a missing route was set, the message says that waiting complaints stay in "Unrouted" |
| D-21 | DF-09, DF-10 | A unit without executors, and a unit of a department that is no main department, can be chosen |
| D-22 | DF-08, DF-11 | The refusal to delete a department names the "Routes" page; a help article "Routes", corrections in the articles about categories and departments |

## 4. Functional behavior

### 4.1. Who may use what

As 8a-1 spec 4.1, for the three new operations of 5.2 and the new page: guest and resident 401, executor, controller and portal admin 403 and "No access", platform admin allowed. Sign-in, sessions and expiry are unchanged. After sign-in the panel also opens a requested `/cities/{cityId}/routes` (`toPanelPath` does not accept it today). The public `/cities/{cityId}/routing-rules` stays 404.

### 4.2. Rules

**State of one route** (a category and a district of the city):

| State of the district | Route | Marks on the page |
|---|---|---|
| Shown | none, or to an inactive unit | "Missing route" |
| Shown | to an active unit | none |
| Hidden | any or none | "Hidden district", never "Missing route" |

In addition, "Not the main department" when a unit is named and its department is not the main department of the category. A disabled category is marked "Disabled". A unit of another district is shown as "{{department}}, {{district}} (another district)" (D-13). "Inactive" is what the catalog means for a submission: the unit's district is hidden or belongs to another city (possible only by a change in the database), or its department is deleted (the city is published here).

**Number of missing routes:** the routes marked "Missing route" of enabled categories. The number and the filter cover every category of the city, not only the first page of the list (`risk.md` R-3).

**Set or change** (D-01, D-07). Allowed units: those of the district whose department is not deleted. Creates the route or replaces its unit.

**Remove** (D-02). Deletes the route. Nothing creates it again by itself: not the synchronisation, a new main department, a new department, or disabling and enabling. It is set again only on this page. (A district that is new to the catalog gets its initial routes; a removed route of another district stays removed.)

**Saving the same** unit, or "No unit" where there is none, succeeds, changes nothing and records nothing.

**Effect** (D-04, D-14). A complaint submitted or transferred after the answer of the change gets the unit that the route now names, or none. One that was under way at that moment may still be saved in the old unit, up to 4.8 s later. Existing complaints keep their unit, also when reopened (LIF-09). Unrouted ones stay unrouted until a portal admin sends them on (LIF-08). Without a route, a submission is accepted and is "Unrouted"; a transfer of a complaint to that category and district is refused (409 `CONFLICT`, `districtId` `NO_DEPARTMENT`, as today). The resolution deadline runs as for every complaint.

**Main department** (D-03). Unchanged from 8a-1: the routes to units of the old department go to the unit of the new one in the district of that unit. A route set by hand to the old department therefore moves too, and a route set by hand to the new one follows it if the main department changes again. A route does not remember that it was set by hand.

**Deletion of a department.** Unchanged rule of 8a-2: refused while any route leads to one of its units, also of a hidden district or a disabled category. The page shows all of these, and after the first refusal reason (main department) is gone, every such route is marked "Not the main department".

**Versions** (D-10). A route has no version. A change names `seenUnitId`, the unit (or none) that the admin saw when the dialog opened. If the route leads elsewhere by now, the answer is 409 and nothing changes, also when the wanted unit equals the current one. It does not matter what else changed in the category. A route that was changed and then changed back is not noticed. A change of a route does not raise `category.version`, so it does not refuse a later save of the category form.

**Order of checks** for a change: origin, session, role, shape of the request, existence (category, its city, district of that city), `seenUnitId`, same unit (success, nothing written), allowed unit.

**Concurrency.** A route change locks the city row first, as all admin changes of a city do (8a-1 spec 5.3), and checks the unit inside this transaction.

| Race | Result |
|---|---|
| Two changes of one route with the same `seenUnitId` | One succeeds, the other 409 `VERSION_CONFLICT` |
| Route change and a new main department that moves this route | Category first: the route change gets 409. Route first: the category save moves what leads to the old department, the new unit included if it is one of it |
| Route change and deletion of the department that is chosen | Exactly one succeeds: deletion first, the change gets 400 `unitId`; change first, the deletion gets 409 `routes` |
| Route change and deletion of the category | Deletion first: 404 |
| Route change and a synchronisation | A run that only hides or returns a district does not lock the city, so a chosen unit can become inactive just after. It then counts as missing |
| Route change and a submission or transfer that already read the route | The old unit, up to 4.8 s (D-14). If the old department is deleted in that time, the complaint is in an inactive unit, as 8a-2 spec 4.2 |

### 4.3. Screens and states

Header, language and session as 8a-1 spec 4.3. All three pages of a city show "All cities" and the links "Categories", "Departments", "Routes"; the current one is marked as the current page.

| Screen | Content | States |
|---|---|---|
| Routes (`/cities/{cityId}/routes`) | Title with the city, the links, the two fixed notes, the number of missing routes, the checkbox "Show only missing routes" (off at the start, not kept after a reload), then one block for each category | Loading; no categories; no missing routes (filter on); error with "Try again"; unknown or unpublished city |
| Change a route (dialog) | Title with category and district, the list "Unit" with "No unit" first and then the allowed units by department name in the order of the departments, the warning, "Save", "Cancel" | Working; field error; general error |

**Layout.** No table and nothing side by side that cannot wrap. The categories stand one under another in their order. A block has the category name, "Disabled" if so, "Main department: {{name}}", and one row for each district: shown districts by name in the current language, then hidden ones the same way. A row holds, one under another where the window is narrow: district name, unit (department name, or "No unit"), its marks as text, the button "Change". Long names break. A city with many districts and categories makes a long page that scrolls only vertically, also at 360 px. A city without districts shows "This city has no districts." in the block.

**Buttons** are named "Change: {{category}}, {{district}}".

**Dialog.** The list starts at the current unit; at "No unit" when there is no route; unchosen ("Choose a unit") when the current unit is not among the allowed ones, and then "Save" shows `fieldError.REQUIRED` without a request. The warning of 4.4 is shown, and announced, while "No unit" is chosen and the route exists. A refused unit (400 `unitId`) stays in the dialog with its text at the field, and the lists are read again, so the unit leaves the choices and the list is unchosen ("Choose a unit"): a second "Save" must not remove the route.

**Filter.** With it on, only rows marked "Missing route" are shown, those of disabled categories included, and only the categories that have such a row. With none: "There are no missing routes."

**After a save** the dialog closes, everything is read again and a message says what happened:

| Case | Message |
|---|---|
| "No unit" chosen and there was a route | Removed |
| A unit chosen for a row that was marked "Missing route" | Saved, was missing |
| Anything else | Saved |
| 409 | Changed meanwhile |
| 404 | `admin.gone` |

**Focus and failures** (as 8a-2, B-13 of 8a-1). After a message above the list the focus goes to the screen heading, so the message is in the window. After "Cancel" or Escape it returns to the button that opened the dialog. A refusal or general error stays in the dialog: at the field with the focus on the field, or as a general message with the focused button still in the window (`revealFocus`). The list is shown only when routes, units and departments are all known; if reading fails after a saved action, the rows give way to the error and the message stays. "Try again" asks for all.

### 4.4. Texts

Reused keys: `cities`, `common.*`, `problem.*`, `state.retry`, `fieldError.REQUIRED` / `INVALID`, `admin.allCities`, `admin.unknownCity`, `admin.noCategories`, `admin.department`, `admin.disabled`, `admin.save`, `admin.gone`, `admin.departments.categoriesLink`, `admin.departments.link`. New texts go to `packages/i18n`, `admin.routes`, both languages together. `{{city}}`, `{{category}}`, `{{district}}`, `{{department}}` are in the current language. The last two rows replace existing texts (4.5).

| Use | `uk` | `en` |
|---|---|---|
| Link to the page | Маршрути | Routes |
| Screen title | Маршрути: {{city}} | Routes: {{city}} |
| Note on the effect | Зміна діє для нових звернень і переміщень. Уже подані звернення залишаються у своїх підрозділах, також відкриті повторно. Звернення з «Нерозподілених» чекають, доки адміністратор порталу надішле їх далі. | A change applies to new complaints and transfers. Complaints already submitted stay with their unit, also after reopening. Complaints in "Unrouted" wait until a portal administrator sends them on. |
| Note on executors | Панель не знає, чи є в підрозділі виконавці. Перевірте це в порталі працівників. | The panel does not know whether a unit has executors. Check this in the staff portal. |
| Number of missing routes | Відсутні маршрути: {{number}} | Missing routes: {{number}} |
| Filter | Показувати лише відсутні маршрути | Show only missing routes |
| Nothing under the filter | Відсутніх маршрутів немає. | There are no missing routes. |
| No districts | У цьому місті немає районів. | This city has no districts. |
| No route, also the first choice | Немає підрозділу | No unit |
| Unit of another district | {{department}}, {{district}} (інший район) | {{department}}, {{district}} (another district) |
| Mark: missing | Маршрут відсутній | Missing route |
| Mark: hidden | Район приховано | Hidden district |
| Mark: differs | Не головна служба | Not the main department |
| Row button | Змінити | Change |
| Dialog title | Маршрут: {{category}}, {{district}} | Route: {{category}}, {{district}} |
| Field | Підрозділ | Unit |
| Placeholder | Оберіть підрозділ | Choose a unit |
| Warning before removing | Без маршруту нові звернення цієї категорії в цьому районі потраплятимуть до «Нерозподілених», а переміщення звернень у цю категорію й район буде відхилено. Строк виконання для таких звернень спливає так само. | Without a route, new complaints of this category in this district go to "Unrouted", and transfers to this category and district are refused. The resolution deadline of these complaints runs all the same. |
| Saved | Маршрут збережено: {{category}}, {{district}}. | Route saved: {{category}}, {{district}}. |
| Saved, was missing | Маршрут збережено: {{category}}, {{district}}. Звернення, які вже чекають у «Нерозподілених», залишаться там, доки адміністратор порталу не надішле їх далі. | Route saved: {{category}}, {{district}}. Complaints already waiting in "Unrouted" stay there until a portal administrator sends them on. |
| Removed | Маршрут видалено: {{category}}, {{district}}. | Route removed: {{category}}, {{district}}. |
| Unit refused (at the field) | Цей підрозділ уже не можна обрати. Оберіть інший. | This unit can no longer be chosen. Choose another one. |
| Changed meanwhile | Маршрут тим часом змінили. Цього разу нічого не збережено. Перевірте поточні дані. | The route has changed in the meantime. Nothing was saved this time. Check the current data. |
| Shown when another department is chosen | У районах, де маршрут веде до нинішньої головної служби, нові звернення потраплятимуть до обраної. Інші маршрути, також відсутні, не зміняться: дивіться сторінку «Маршрути». Наявні звернення залишаться у своїх підрозділах. | In districts where the route leads to the present main department, new complaints will go to the chosen one. Other routes, missing ones too, stay as they are: see the "Routes" page. Existing complaints stay with their unit. |
| Refusal: routes lead to it | До підрозділів цієї служби ще ведуть маршрути звернень. Спочатку змініть або видаліть ці маршрути на сторінці «Маршрути», також у прихованих районах і вимкнених категоріях, а потім видаліть службу. | Routes still lead to units of this department. First change or remove these routes on the "Routes" page, also those of hidden districts and disabled categories, then delete the department. |

### 4.5. Changed texts: old and new

The new wording is in the last two rows of 4.4. The earlier specifications are not edited.

| Key, and the row of the earlier table | Old `uk` | Old `en` |
|---|---|---|
| `admin.newDepartment`: 8a-1 spec 4.4, "Shown when another department is chosen" | Нові звернення потраплятимуть до цієї служби в усіх районах. Наявні звернення залишаться у своїх підрозділах. | New complaints will go to this department in every district. Existing complaints stay with their unit. |
| `admin.departments.usedByRoutes`: 8a-2 spec 4.4, "Refusal: routes lead to it" | До підрозділів цієї служби ще ведуть маршрути звернень. Спочатку спрямуйте ці маршрути до іншої служби, а потім видаліть цю. | Routes still lead to units of this department. First point these routes to another department, then delete this one. |

## 5. Technical design

### 5.1. Modules and boundaries

No new service, database, dependency, setting, credential, migration or runtime call. Only `CAT` writes the catalog.

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2 |
| `CAT/src/domain/` | Allowed unit for a route, the change and its refusals |
| `CAT/src/application/`, `infrastructure/`, `api/` | Own route files (the category files are near 210 lines), sharing the city transaction (`inCity`) and `writeAudit` |
| `GW` | `GET /admin/cities/:cityId/routing-rules`, `GET /admin/cities/:cityId/units`, `PUT /admin/categories/:id/routing-rules/:districtId` in `CATALOG_ADMIN_ROUTES` |
| `apps/admin-panel` | Route, page, block, dialog, third link in `city-page.tsx`, `toPanelPath`, API calls, stories for every state of 4.3 |
| `packages/i18n`, `docs/help` | 4.4, 5.6 |

**Writing.** One transaction in the admin pool: city `FOR UPDATE`, `transaction_timeout` 3 s, no HTTP call. Setting is an insert or update on `(category_id, district_id)`; removal deletes the row. The existing `saveRoutes` only updates and is not enough. The unit check must not reuse the category store's `units()`, which also returns units of deleted departments.

**Reading.** Each page of the routes read is one SQL statement (or one snapshot), so the categories on it, their districts and units belong together. Different pages and the other lists are separate readings; a stale one is caught by `seenUnitId` and the unit check.

**Audit** (D-12). `catalog_audit_log`: `entity_type` `CATEGORY`, `entity_id` the category, `action` `routed`, `old_value` `{districtId, unitId}`, `new_value` `{districtId, unitId}`, `unitId` null for no route. One row for each saved change, in the same transaction. Refused and unchanged requests write nothing.

### 5.2. API and contracts

Staff session, platform admin, `no-store`; writes also need origin and `x-msrp-csrf`.

| Method and path | Body or query | Success |
|---|---|---|
| `GET /admin/cities/{cityId}/routing-rules` | `cursor`, `limit` (1 to 100, default 50) | 200 `AdminCategoryRoutingPage`: categories in their order, disabled ones included |
| `GET /admin/cities/{cityId}/units` | `cursor`, `limit` (the same) | 200 `AdminUnitPage`: every unit of the city whose department is not deleted, hidden districts included; ordered by district ID, department position, unit ID |
| `PUT /admin/categories/{id}/routing-rules/{districtId}` | `ChangeRoutingRule` | 200 `AdminRoutingRule`, the route as it is now |

Both lists use the existing `Cursor` and `Limit` parameters; an unknown cursor is 400.

| Schema | Fields, all required, no others |
|---|---|
| `AdminCategoryRoutingPage` | `items: AdminCategoryRouting[]`, `nextCursor: string or null` |
| `AdminCategoryRouting` | `id`, `name: LocalizedText`, `enabled`, `departmentId`, `rules: AdminRoutingRule[]` (one for every district of the city, ordered by district ID) |
| `AdminRoutingRule` | `district: {id, name: LocalizedText, active: boolean}`, `unit: AdminRouteUnit or null` |
| `AdminRouteUnit` | `id`, `departmentId`, `departmentName: LocalizedText`, `districtId`, `districtName: LocalizedText`, `active: boolean` |
| `AdminUnitPage` | `items: AdminUnit[]`, `nextCursor: string or null` |
| `AdminUnit` | `id`, `districtId`, `departmentId` |
| `ChangeRoutingRule` | `seenUnitId: uuid or null`, `unitId: uuid or null` |

| Status, code | lists | `PUT` | `errors` |
|---|---|---|---|
| 400 `VALIDATION_FAILED` | ID, cursor, limit | shape, ID, unknown field, unit not allowed | `PUT`: `seenUnitId`, `unitId`: `REQUIRED` (field absent), `INVALID` (not an ID or null; for `unitId` also unknown, of another district or city, or of a deleted department) |
| 401 `UNAUTHENTICATED`; 403 `FORBIDDEN` | yes | yes | |
| 403 `CSRF_REJECTED` | no | yes | |
| 404 `NOT_FOUND` | unknown or unpublished city | unknown category, unpublished city, district that is unknown or of another city | |
| 409 `VERSION_CONFLICT` | no | the route leads elsewhere than `seenUnitId` | |
| 502 `UPSTREAM_UNAVAILABLE`; 503 `SERVICE_UNAVAILABLE` (city not read, database fails) | yes | yes | |

No new problem code or field reason. The public `/cities/{cityId}/routing-rules` does not exist and stays 404. **Compatibility:** only additions; `api.yaml` gets version 0.10.0; no existing schema, internal contract or event changes.

**Contract tests:** new interactions `admin-panel` to `api-gateway` and `api-gateway` to `catalog-service`, verified by the providers.

### 5.3. Existing tests that must change

No assertion is removed or loosened.

| File | Why |
|---|---|
| `packages/i18n/src/complaint-texts.spec.ts` | A new entry for 4.4 of this file (`admin.routes`, `admin.newDepartment`, `admin.departments.usedByRoutes`). In the 8a-1 and 8a-2 entries the row with the same "Use" is taken from this file, and `admin.routes` is left out of the 8a-1 texts |
| `tests/api/src/permissions/matrix.ts` | Three operations, platform admin only |
| `tests/api/src/gateway-bypass.spec.ts` | 11 admin operations instead of 8, with the new paths |
| `tests/api/playwright.config.ts` | New catalog-changing files run in `catalog-sync`, with `ownCity()`, never a seeded city (`catalog.spec.ts` compares the routes of the seeded cities) |
| `GW` contract stubs, `CAT/test/contract/provider.spec.ts`, panel consumer test | New interactions |

`catalog.spec.ts` (public 404), `CAT` `routes.spec.ts`, `admin-change.spec.ts` and `submission-rules.spec.ts` (the reader still understands a route to another district) stay as they are. `test-strategist` owns the full list.

### 5.4. Upgrade and rollback

No migration. Order: `catalog-service`, `api-gateway`, panel. The previous version runs on the same data: routes set by hand stay and work, removed ones stay removed, and nobody can change them. Its audit readers meet the action `routed`, which the database accepts.

### 5.5. ARCHITECTURE.md

| Line | Change |
|---|---|
| 174 `routing_rule` | A route leads to a unit of the same district; no row means "Unrouted". Set and removed by a platform admin |
| 182 | "categories and departments" becomes "categories, departments and routes"; a change of a route writes `catalog_audit_log` with the category; "as the synchronisation does" is made exact: the synchronisation locks a city only when it publishes it or inserts a district (B-06 of 8a-2) |
| 331 | "Categories and departments" becomes "Categories, departments and routes" |
| table after 335 | The three operations of 5.2 |
| 346 | `/admin/units` and `/admin/routing-rules` leave the "later" list |
| 353 | Add: a change of a route has no `version`; it names the unit that the admin saw, or none, and gets `409` when the route leads elsewhere by now |
| 364 | `VERSION_CONFLICT`: "The complaint, category, department or route has already been changed" |

`SLICES.md` status at acceptance. `PROJECT-SPECIFICATION.md` by `ba-spec-update` afterwards.

### 5.6. Help

**New:** `docs/help/uk/routes.md` and `docs/help/en/routes.md`, `slug: routes`, `roles: [PLATFORM_ADMIN]`: where the page is; what a route is and that it leads to a unit of the same district; the marks and the number of missing routes, what "missing" means, hidden districts and disabled categories; the filter; changing a route; removing it, the warning, "Unrouted", refused transfers, the deadline, that it does not come back by itself; setting a missing one, and that waiting complaints stay until a portal administrator sends them on in the staff portal; existing and reopened complaints keep their unit; a change of the main department (only routes to the old one; a route does not remember that it was set by hand); a unit without executors, to be checked in the staff portal, and that complaints already sent there do not follow a corrected route: a portal administrator moves them by changing the category or district and back (`risk.md` R-1); changes by another admin; the audit log.

**`categories.md`:**

| Where | Old | New |
|---|---|---|
| Add, `en` | Its complaints go to the main department in every district. | Its routes lead to the main department in every district. You can change them on the **Routes** page. |
| Add, `uk` | Її звернення потрапляють до головної служби в усіх районах. | Її маршрути ведуть до головної служби в усіх районах. Змінити їх можна на сторінці **Маршрути**. |
| Edit, `en` | After you choose another main department, new complaints go to it in every district. Existing complaints stay with their unit. | After you choose another main department, the routes that led to the old one lead to the new one. Other routes, missing ones too, stay as they are: check the **Routes** page. Existing complaints stay with their unit. |
| Edit, `uk` | Коли ви оберете іншу головну службу, нові звернення потраплятимуть до неї в усіх районах. Наявні звернення залишаться у своїх підрозділах. | Коли ви оберете іншу головну службу, маршрути, які вели до попередньої, поведуть до нової. Інші маршрути, також відсутні, не зміняться: перевірте сторінку **Маршрути**. Наявні звернення залишаться у своїх підрозділах. |

**`departments.md`:**

| Where | Old | New |
|---|---|---|
| Introduction, `en` | A department handles the complaints of the categories that have it as their main department. | A department handles the complaints that routes send to its units. Usually these are the categories that have it as their main department. |
| Introduction, `uk` | Служба опрацьовує звернення тих категорій, для яких вона головна. | Служба опрацьовує звернення, які маршрути спрямовують до її підрозділів. Зазвичай це категорії, для яких вона головна. |
| Add, step 2 of the order, `en` | From then on it gets the new complaints of this category. | From then on it gets the new complaints of this category where the route led to the old main department. You can also send single districts to it on the **Routes** page. |
| the same, `uk` | Відтоді вона отримує нові звернення цієї категорії. | Відтоді вона отримує нові звернення цієї категорії там, де маршрут вів до попередньої головної служби. Окремі райони можна спрямувати до неї на сторінці **Маршрути**. |
| Delete, second bullet, `en` | a route still leads to a unit of the department: first point it to another department. | a route still leads to a unit of the department, also of a hidden district or a disabled category: first change or remove it on the **Routes** page. |
| the same, `uk` | до підрозділу служби ще веде маршрут звернень: спочатку спрямуйте його до іншої служби. | до підрозділу служби ще веде маршрут звернень, також у прихованому районі чи вимкненій категорії: спочатку змініть або видаліть його на сторінці **Маршрути**. |
| Move open complaints, `en` | It goes to the new department. | It goes to the unit that the route names now. |
| the same, `uk` | Тоді воно потрапляє до нової служби. | Тоді воно потрапляє до підрозділу, який тепер вказано в маршруті. |

### 5.7. Decided by this specification, beyond the reconciliation

To be confirmed with the approval: the texts of 4.4 and 5.6; the paths and schemas of 5.2, and a second list for the choices; `seenUnitId` as the field name; the order of checks, so that saving the same unit succeeds before the unit is checked; the block and row layout, the order of districts and that a dialog, not a list in each row, changes a route; the warning inside the dialog, without a second confirmation; the filter also showing missing routes of disabled categories; which message follows which save; the audit action `routed`.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin on all three operations | AC-01 |
| Data integrity | No saved route through the API leads to another district, another city or a deleted department, also under a concurrent deletion; route and audit record are saved together or not at all | AC-08, AC-09, AC-11 |
| Accessibility (NFR-02, NFR-03) | From 360 px without horizontal scrolling; WCAG 2.2 AA; everything by keyboard; no axe A or AA violation | AC-NFR-01 |
| Languages (NFR-01) | Every new and changed text in `uk` and `en` | AC-NFR-01 |
| Audit (ADM-10) | One permanent record for each change | AC-11 |

NFR-04: a page of the routes read is categories times districts rows from one query. No separate target.

## 7. Open items

None of these changes a criterion. Each needs a yes or no with the approval.

| ID | Item | Proposal |
|---|---|---|
| OI-1 | Two texts of approved slices are replaced (4.5). The locked criteria of 8a-1 and 8a-2 point to the 4.4 tables that hold the old wording | Accept that the approval of this specification replaces these two rows; the old files stay as they are, and the text test takes the new rows (5.3) |
| OI-2 | With many categories and districts the page is long; there is no search, folding or filter by department | Accept; backlog. "Show only missing routes" and the marks are enough for now |
| OI-3 | A route changed and changed back between opening and saving is not noticed (4.2) | Accept: the admin saw what is stored. Closing it needs a version and a migration |

## 8. As built

Accepted by the human on 2026-12-26 after one review round and one acceptance round. Built as specified; no criterion was changed and there is no migration.

- `goToHeading` moved from `departments.tsx` to `apps/admin-panel/src/go-to-heading.ts`; the pages for departments and routes use it.
- The page reads its lists again when a dialog opens. The unit that the admin saw is fixed at that moment, so a later change by somebody else is refused with 409.
- Accepted with open remarks: `reviews/backlog.stage1-admin-routes.md`.
- Tests per criterion: `traceability.md`.
- Changed later on 2026-12-26, approved by the human: the second sentence of "Changed meanwhile" is now "Nothing was saved this time.", because the old one was not true after a save whose answer was lost. The locked criterion still quotes the old sentence; the text in this document is the valid one.
