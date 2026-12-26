# Specification: stage1-admin-departments (slice 8a-2)

Stage 1, step 8, second delivery: the platform admin manages departments. Base: commit `c8248d9` and the approved new text of ADM-06 (uncommitted in `REQUIREMENTS.md`). Sources: `reviews/reconcile.stage1-admin-departments.md` (it wins over both analyses), both BA reports, `risk.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `TESTING.md`, `app.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). "8a-1 spec" is [the specification of the categories](../stage1-admin-categories/spec.md); its rules apply here where this file says so.

`CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `ID` is `services/identity-service`, `GW` is `services/api-gateway`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The platform admin adds, renames and deletes the departments of a city without a developer. A new department can be staffed in every district at once; a deleted one gets nothing new, while its staff finish the work that is already there.

## 2. Scope

**In scope:** ADM-06 for departments: list, add, rename, delete; units; the audit record; a "Departments" page in `apps/admin-panel`. One service changes (`CAT`); `GW` only gets routes.

**Already built, only proved again** (no product change):

| What | Where |
|---|---|
| A unit that is inactive stays with its staff, is refused for a new assignment and in the approval of a request, and is marked "(inactive)" | `ID/src/domain/roles.ts`, `domain/staff-units.ts`, `application/staff-scope.ts`; `apps/service-portal/src/unit-options.ts` |
| Complaints in an inactive unit keep every action of its staff and return to it when reopened | `CS/src/domain/transitions.ts`, `application/reopening.ts`: neither asks whether a unit is active |
| A new district gets a unit of each department and the routes of the categories | `CAT/src/infrastructure/postgres-catalog-writer.ts` (changed only to skip deleted departments) |

**Out of scope:** routes set by hand and the list of missing routes (8a-3); disabling a department; the number of executors; moving a complaint without a change of category or district (backlog); the order of departments; 8b; 8c; stage 3. No change of `CS`, `ID`, `apps/service-portal`, `apps/citizen-web`. The finished category screen changes only by the link of 4.3; its open remarks stay in their backlog.

## 3. Decisions

From the reconciliation of 2026-12-26. D-01 to D-06 are the human's answers to Q-1 to Q-6; D-07 to D-25 are the agreed defaults.

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 | Deleting a department closes it for good. Its units stay as inactive ones; their executors finish open complaints. The deletion warns about this |
| D-02 | Q-2 | A department cannot be disabled or enabled |
| D-03 | Q-3 | After a rename the new name appears everywhere, also on old complaints. The form says so |
| D-04 | Q-4 | A notice after adding, and the help, say that the units have no executors yet. Nothing is blocked |
| D-05 | Q-5 | Open complaints do not move to another department without a change of category or district. Backlog |
| D-06 | Q-6 | ADM-06: a new department gets a unit in every district; deletion only when no category and no route uses it; inactive units keep their staff, get no new staff or complaints |
| D-07 | DF-01, T D-3 | Name in `uk` and `en`, both required, 2 to 80 characters, cleaned as category names. No other fields |
| D-08 | DF-02 | Unique in the city per language, ignoring case and spaces, among departments that are not deleted. It may equal a category name |
| D-09 | DF-03, T D-4 | A new department stands last; no reordering. It has no categories and receives nothing until a category uses it |
| D-10 | DF-04, T D-1 | A unit at once in every known district, hidden ones included, in the same transaction |
| D-11 | DF-05, T D-5 | Deletion is refused while a category, also a disabled one, has it as main department, or a route leads to one of its units |
| D-12 | DF-06 | Deletion asks for confirmation. No waiting time |
| D-13 | DF-07 | The list shows the categories of each department, or "No categories" |
| D-14 | DF-08, T D-9 | A deleted department gets no unit in a new district; the synchronisation never brings it back. The last department may be deleted |
| D-15 | DF-09, T D-6 | Versions as in 8a-1. A category saved with a department deleted meanwhile is refused at the department field |
| D-16 | DF-10 | A pending request that names a unit of a deleted department stays; approval needs another unit |
| D-17 | DF-11 | Platform admin only; published cities only; other callers as in 8a-1 |
| D-18 | DF-12, T D-8 | Every change is in the existing audit log with old and new values; addition and deletion also list the units |
| D-19 | DF-13, T D-11 | A second page per city, "Departments", linked with "Categories" |
| D-20 | DF-14 | One help article in `uk` and `en`; `staff-management.md` gets the third reason for an inactive unit |
| D-21 | T D-2 | Random ID and code; unit IDs are computed from the code; codes are never reused |
| D-22 | T D-7 | `POST /admin/cities/{cityId}/departments`; `PUT`, `DELETE /admin/departments/{id}` |
| D-23 | T D-10 | Migration only adds; a deletion sets `status = 'DISABLED'` together with `deleted_at`; the effect of a rollback (5.5) is accepted |
| D-24 | T D-12 | No event is published |
| D-25 | task | `normaliseText` is used as it is now: it also removes invisible characters. Tier Standard (`risk.md`) |

## 4. Functional behavior

### 4.1. Who may use what

As 8a-1 spec 4.1, for the three new routes, the existing `GET .../departments` and the new page: guest and resident 401, executor, controller and portal admin 403 and "No access", platform admin allowed. Sign-in, sessions and expiry are unchanged (8a-1 spec 4.2). After sign-in the panel also opens a requested `/cities/{cityId}/departments` (`toPanelPath` accepts only category pages today).

### 4.2. Rules

**Name.** Normalised with `normaliseText` and checked as a category name (8a-1 spec 4.5): 2 to 80 characters in code points, one line, control characters refused. Compared per language with the departments of the city that are not deleted (NFC, lower case). A name that stays unchanged does not block a save. The name of a deleted department is free again.

**Add** (D-09, D-10). `enabled` true, `version` 1, position after the highest one, deleted ones counted. In the same transaction one unit in every district of the city, active or not. No route is created. A unit in a shown district is at once in the public unit list and can be requested and assigned; a unit in a hidden district becomes active when the district returns. A district added later gets its unit from the synchronisation.

**Rename** (D-03). Changes only the name. Nothing is copied into complaints for units, so every screen that reads units shows the new name at its next reading: queue, card, the whole history, filter, staff list, requests, own page, the request form. Category names stored on complaints do not change. The audit record keeps the old name.

**Delete** (D-01, D-11, D-12). Final. The department leaves the admin list and every choice; its units stay stored and are inactive. No complaint, staff role, request or log entry is changed. Name, ID and units are kept.

**Refusals of a deletion**, in this order: unknown, already deleted or unpublished city (404); stale version (409 `VERSION_CONFLICT`); a category has it as main department (409, `categories`); a route leads to one of its units (409, `routes`). Nothing is changed by any of them. In this slice no product function can create a route to a department that no category uses; 8a-3 can.

**Work left in a closed unit** (from D-01, D-04 and D-05). Its complaints stay. An executor who holds the unit works on them as before. A unit that nobody holds cannot get anybody, so its complaints, for example those received before any executor was assigned, can no longer be taken. They are not "Unrouted". A portal admin can only reject such a complaint, or move it by changing its category or district (`CS/src/domain/transitions.ts`: only a portal admin or an executor of the unit may transfer or reject, and a routed complaint cannot be transferred with the same category and district). The delete warning and the help say so.

**Versions** (D-15). As 8a-1 spec 4.7: a change and a deletion name the version that the admin saw; a stale one gets 409, also with equal content; every saved change raises it by one; a save without a difference keeps it and writes no record.

**Concurrency.** All admin changes of a city, of departments and categories, lock the city row first (8a-1 spec 5.3), so they happen one after another:

| Race | Result |
|---|---|
| Deletion and a category that chooses the department | Exactly one succeeds: deletion first, the category save gets 400 `departmentId` `INVALID`; category first, the deletion gets 409 `categories` |
| Two additions or renames to the same name | One succeeds, the other 409 `REUSED` |
| Addition and a run that inserts a district | Whoever commits second sees the other: the district has a unit of the department |
| Addition and a run that reactivates a district | No lock is needed: the admin creates units for hidden districts too |
| Deletion and a run that inserts a district | Deletion first: no unit there. Run first: the unit exists and is inactive with the others |
| Deletion and a submission or transfer that already read the unit | It may still be saved, up to 4.8 s later. The complaint is in an inactive unit, handled as above; hence no waiting time (D-12) |
| Deletion and an approval or role change in `ID` that already read the unit | **Known limit:** the person can still be given the closed unit, against "they get no new staff" of ADM-06. `ID` reads the units before it saves, and it cannot be closed without changing `ID`. The result is an ordinary holder of an inactive unit (OI-4). No test |

### 4.3. Screens and states

Header, language and session as 8a-1 spec 4.3. The category page and the new page each show, under "All cities", the two links "Categories" and "Departments" of the same city; the current one is marked as the current page.

| Screen | Content | States |
|---|---|---|
| Departments (`/cities/{cityId}/departments`) | Title with the city, "All cities", the two links, "Add department", the departments in their order. Each card: name in the current language, its categories (all that have it as main department, in their order, disabled ones marked) or "No categories", "Edit", "Delete" | Loading; no departments (with "Add department"); error with "Try again"; unknown or unpublished city |
| Add or edit (dialog) | Name (`uk`), name (`en`), "Save", "Cancel"; in edit the hint about renaming | Field errors; saving; general error |
| Delete (dialog) | Title, warning, "Delete", "Cancel" | Working; refusal; general error |

- The list is shown only when departments and categories are both known; "Try again" asks for both.
- Row buttons are named `{{action}}: {{name}}`. "Delete" is offered on every department; the server decides.
- After a saved action the dialog closes, both lists are read again and a status message names what happened. On "changed meanwhile" and "already gone" the dialog closes the same way.
- A refusal (`categories`, `routes`) stays in the delete dialog, and the lists behind it are read again. Other failures behave as in 8a-1 spec 4.3.

**Open remarks of 8a-1 that the new page does not repeat:**

| Remark | Rule here |
|---|---|
| B-01 | Does not arise: every row action has its own dialog, no shared "pending" mark |
| B-02 | If the list cannot be read after a saved action, the rows give way to the error with "Try again"; the message of the action stays |
| B-12 | After a failed save or deletion the focused button stays in the window (`revealFocus`), also at 360 x 640 |
| B-13 | After a dialog ends with a message above the list, the focus goes to the screen heading, so the message is in the window. After "Cancel" it returns to the button that opened the dialog |
| B-14 | The delete warning is the dialog's description (`warning` of the shared `Dialog`) |
| B-15 | The two name fields carry `lang="uk"` and `lang="en"` (new optional `lang` of the shared `TextField`) |

### 4.4. Texts

Reused keys: `cities`, `common.*`, `problem.*`, `state.retry`, `fieldError.REQUIRED` / `INVALID`, `admin.allCities`, `admin.unknownCity`, `admin.edit`, `admin.delete`, `admin.save`, `admin.saved`, `admin.nameUk`, `admin.nameEn`, `admin.nameShort`, `admin.nameLong`. New texts go to `packages/i18n`, namespace `admin`, both languages together. `{{city}}` and `{{name}}` are in the current language.

| Use | `uk` | `en` |
|---|---|---|
| Links between the pages | Категорії; Служби | Categories; Departments |
| Screen title | Служби: {{city}} | Departments: {{city}} |
| Add button | Додати службу | Add department |
| No departments | У цьому місті немає служб. | This city has no departments. |
| Card label | Категорії | Categories |
| No categories on a card | Немає категорій | No categories |
| Disabled category on a card | {{name}} (вимкнена) | {{name}} (disabled) |
| Form titles | Нова служба; Редагування служби | New department; Edit department |
| Hint in the edit form | Нова назва з’явиться всюди, також у старих зверненнях та їхній історії. Якщо це інша служба, краще додайте нову. | The new name appears everywhere, also on old complaints and in their history. For a different service, add a new department. |
| Duplicate name (at the field) | Служба з такою назвою вже є. | A department with this name already exists. |
| Added (one message) | Службу додано: {{name}}. Її підрозділи ще не мають виконавців. Призначте їх у порталі працівників, перш ніж обирати цю службу для категорії. | Department added: {{name}}. Its units have no executors yet. Assign them in the staff portal before you choose this department for a category. |
| Delete: title | Видалити службу? | Delete the department? |
| Delete: warning (the dialog's description) | {{name}} буде видалено назавжди. Цю дію не можна скасувати. Підрозділи служби стануть неактивними: працівники збережуть їх і завершать свої звернення, також відкриті повторно, але нових працівників і нових звернень ці підрозділи не отримають. У підрозділ без виконавців призначити когось уже не вдасться: адміністратор порталу зможе лише відхилити його звернення або перемістити їх, змінивши категорію чи район. Якщо додати службу знову, працівників доведеться призначити заново. | {{name}} will be deleted for good. This cannot be undone. Its units become inactive: their staff keep them and finish their complaints, reopened ones too, but the units get no new staff and no new complaints. A unit without executors cannot get one any more: a portal administrator can only reject its complaints or move them by changing the category or district. If you add the department again, you have to assign its staff again. |
| Refusal: categories use it | Ця служба є головною для категорій, можливо й вимкнених. Спочатку оберіть для них іншу головну службу на сторінці «Категорії», а потім видаліть цю. | This department is the main department of categories, possibly disabled ones. First choose another main department for them on the "Categories" page, then delete this one. |
| Refusal: routes lead to it | До підрозділів цієї служби ще ведуть маршрути звернень. Спочатку спрямуйте ці маршрути до іншої служби, а потім видаліть цю. | Routes still lead to units of this department. First point these routes to another department, then delete this one. |
| Deleted | Службу видалено: {{name}}. | Department deleted: {{name}}. |
| Changed meanwhile | Службу тим часом змінили. Цього разу нічого не збережено. Перевірте поточні дані. | The department has changed in the meantime. Nothing was saved this time. Check the current data. |
| Already gone | Цієї служби вже немає. | This department no longer exists. |

### 4.5. What each consumer shows after a deletion

"Active unit" becomes: the city is published, the district is active **and the department is not deleted**. It is decided in three separate places of `CAT/src/infrastructure/postgres-catalog-reader.ts`, and all three need the new condition: the `active` column of `UNITS`, the own `WHERE` of `activeUnits` (it does not use that column), and the `WHERE` of `RULES`. Changing `UNITS` alone would leave the public list offering closed units. A deleted unit still marks its place in the cursor order.

Checked in the code; none of these consumers changes:

| Consumer | Behavior |
|---|---|
| Public `GET /cities/{cityId}/units` | The units are not listed |
| `submission-rules` | No unit from them (no route leads there anyway) |
| Request form | They are not offered. A form opened before the deletion and sent with such a unit gets 400 `unitIds` with the existing text of that error; the list is read again and the unit disappears from it (`withFreshUnits`, `onlyOffered`) |
| `ID`: request, approval, role change | A new request or assignment is refused (400 `unitIds`), apart from the known limit of 4.2. An executor keeps a held unit while role and city stay. A pending request shows the unit as "(inactive)"; approval with it is refused |
| Staff portal: own page, staff list, requests | "Name, district (inactive)"; with the existing hint about removing an inactive unit in the role form |
| `CS` queue, card, history | The unit with its name and "(inactive)", also in old history entries |
| `CS` filter `GET /staff/complaints/units` | Still offered, marked "(inactive)"; an executor sees only their own. A department added by mistake stays there |
| `CS` actions | Take, comment, return, close, reject, transfer and reopening as before. A transfer with the same category and district stays refused (LIF-08) |

Residents see no unit or department name in `citizen-web` or in emails. `ID` keeps the last catalog answer for display during an outage, so it can show the old name or state until the catalog answers again.

## 5. Technical design

### 5.1. Modules and boundaries

No new service, database, dependency, setting, credential or runtime call. Only `CAT` writes the catalog.

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2 |
| `CAT/src/domain/` | Department name rules (reusing `category-texts.ts`), changes, deletion refusals, units of a new department (all districts) |
| `CAT/src/application/`, `infrastructure/`, `api/` | Own files for departments (the category files are near 250 lines), sharing the city transaction and the audit writer. `ADMIN_WRITE_MS` stays where `scripts/deletion-timing.spec.mjs` reads it |
| `CAT` existing queries | The three of 4.5; `departments()` of the admin list leaves out deleted ones (the cursor check keeps them); the department check of a category refuses a deleted one; `addMissingUnits` skips deleted ones |
| `GW` | Three routes in `CATALOG_ADMIN_ROUTES` |
| `apps/admin-panel` | Route, page, form, delete dialog, links, `toPanelPath`, API calls, stories for every state of 4.3 |
| `packages/ui` | `lang` of `TextField` |

**Units** (D-21). Code `added-<random UUID>`, department ID random, unit ID `unitId(districtId, code)` as the synchronisation computes it. Never derived from the name: a department added again must not give former staff the old complaints.

**Writing.** Each write is one transaction in the admin pool: city `FOR UPDATE`, `transaction_timeout` 3 s, no HTTP call. A deletion sets `deleted_at` (from `Clock`) together with `status = 'DISABLED'` and raises `version`; it removes no row.

**Audit** (D-18). `catalog_audit_log` with `entity_type` `DEPARTMENT`, one row for each saved change in the same transaction: `created` (old null; new `name`, `units`), `updated` (old and new `name`), `deleted` (old `name`, `units`; new null). `units` is `[{districtId, unitId}]` for every district. Refused and unchanged requests write nothing. Units that the synchronisation adds later are not recorded.

### 5.2. API and contracts

Public routes: staff session, platform admin, origin and `x-msrp-csrf` for writes, `no-store`, as 8a-1 spec 5.2.

| Method and path | Body or query | Success |
|---|---|---|
| `GET /admin/cities/{cityId}/departments` (exists) | `cursor`, `limit` | 200, page of `{id, name, enabled, version}`; deleted ones left out |
| `POST /admin/cities/{cityId}/departments` | `{name}` | 201, the department |
| `PUT /admin/departments/{id}` | `{version, name}` | 200, the department |
| `DELETE /admin/departments/{id}` | query `version` | 204 |

| Status, code | `POST` | `PUT` | `DELETE` | `errors` |
|---|---|---|---|---|
| 400 `VALIDATION_FAILED` (shape, ID, `version`, name, unknown field) | yes | yes | yes | `name.uk`, `name.en`: `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `INVALID`; `version`: `REQUIRED`, `INVALID` |
| 401 `UNAUTHENTICATED`; 403 `FORBIDDEN`; 403 `CSRF_REJECTED` | yes | yes | yes | |
| 404 `NOT_FOUND` | unknown or unpublished city | unknown or deleted department, unpublished city | as `PUT` | |
| 409 `VERSION_CONFLICT` | no | yes | yes | |
| 409 `CONFLICT`, duplicate name | yes | yes | no | `name.uk` and/or `name.en`: `REUSED` |
| 409 `CONFLICT`, in use | no | no | yes | `categories`: `INVALID`, or `routes`: `INVALID` |
| 502 `UPSTREAM_UNAVAILABLE`; 503 `SERVICE_UNAVAILABLE` (city not read, database fails) | yes | yes | yes | |

**Order of checks:** origin, session, role, shape of the request, existence, version, business rule (name; or categories, then routes). No new problem code or field reason. `POST` and `PUT /admin/cities/{cityId}/categories` answer 400 `departmentId` `INVALID` for a deleted department, as for an unknown one.

**Compatibility:** `AdminDepartment` gets the required `version`; three routes are added; `api.yaml` gets a new version number. `Unit`, `Category`, internal contracts and events do not change in shape (D-24); `active` of an internal unit gets the meaning of 4.5.

**Contract tests:** new interactions `admin-panel` to `api-gateway` and `api-gateway` to `catalog-service`, verified by the providers; `version` in the existing department interactions, stubs and story data.

### 5.3. Existing tests that must change

No assertion is removed or loosened.

| File | Why |
|---|---|
| `tests/api/src/permissions/matrix.ts` | Three operations, platform admin only; with `{}` or no `version` an allowed call answers 400 |
| `tests/api/src/gateway-bypass.spec.ts` | 8 admin operations instead of 5; `/admin/departments/{id}` among the admin paths |
| `tests/api/playwright.config.ts` | New catalog-changing files run in `catalog-sync`, with `ownCity()`, never a seeded city |
| `CAT/test/integration/upgrade-rows.spec.ts` | Reruns every migration after `0000`: also drop the two new columns |
| `CAT/test/contract/provider.spec.ts`, `GW` contract stubs, panel consumer test | New states and `version` |

Tests that expect five departments use a seeded city or a fresh one and stay right. `test-strategist` owns the full list.

### 5.4. Migration and upgrade

`CAT/drizzle/0002_department_admin.sql` (journal `when` later than 1798214400000): `department.version integer NOT NULL DEFAULT 1`; `department.deleted_at timestamptz`; the check on `catalog_audit_log.entity_type` is replaced by one that also accepts `DEPARTMENT`. No row is rewritten or deleted; the append-only trigger stays. Order: migrate, then `catalog-service`, `api-gateway`, panel. No new setting.

### 5.5. Rollback of the code

The previous version runs on the new database without a change. Then:

- added departments and new names stay and work, also in new districts;
- deleted departments are `DISABLED` (set together with `deleted_at`), so the old panel does not offer them to categories and the old server refuses them; no route leads to them;
- **their units are active again**, because the old queries do not look at the department: listed publicly, requestable, approvable and assignable; the old synchronisation also creates their units in new districts;
- nobody can change departments. After the upgrade is applied again, the units are inactive again; who was assigned meanwhile keeps an inactive unit.

### 5.6. Documents and help

- Help: `docs/help/uk/departments.md` and `docs/help/en/departments.md`, `slug: departments`, `roles: [PLATFORM_ADMIN]`: where the page is; adding, limits, units in every district also hidden ones, **no executors yet** and how to assign them in the staff portal before a category uses the department; renaming appears everywhere; deleting: what must be done first, what happens to units, staff and complaints, **that complaints of a unit without executors can no longer be taken and a portal admin can only reject them or move them by changing the category or district, so assign executors or move those complaints before deleting**, that it cannot be undone and staff must be assigned again; that open complaints do not follow a category to its new department, and how to move one (transfer to another category or district, then transfer back); changes by another admin; the audit log.
- `staff-management.md` in `uk` and `en`, "Inactive units": the third reason is "or its department has been deleted".
- `ARCHITECTURE.md`: `department.version`, `deleted_at`; a unit is active while city and district are **and its department is not deleted**; audit `DEPARTMENT`; the admin routes and `/admin/departments` out of "later"; the catalog paragraph: platform admins change departments, a deletion keeps the units, and the synchronisation locks a city only when it publishes it or inserts a district.
- `SLICES.md` status at acceptance. Backlog of this slice: D-05 (move complaints of an inactive unit without another change).
- `PROJECT-SPECIFICATION.md` by `ba-spec-update` after acceptance.

### 5.7. Decided by this specification, beyond the reconciliation

To be confirmed with the approval: the texts of 4.4; the two links and their placing; disabled categories marked on a department card; the refusal does not list category names; the order categories then routes, and the fields `categories` and `routes`; "not deleted" (not `status`) decides whether a unit is active; a `DISABLED` department made by hand in the database keeps active units, as today; audit values; the focus rule for B-13; the help file name; `lang` added to the shared `TextField`.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin on all four department routes | AC-01 |
| Reliability, data integrity | Exactly one unit of each department that is not deleted in every district, also under concurrent synchronisation; a department, its units and its audit record are saved together or not at all | AC-03, AC-04, AC-11 |
| Accessibility (NFR-02, NFR-03) | From 360 px without horizontal scrolling; WCAG 2.2 AA; everything by keyboard; no axe A or AA violation | AC-NFR-01 |
| Languages (NFR-01) | Every new text in `uk` and `en` | AC-NFR-01 |
| Audit | One permanent record for each change | AC-11 |

NFR-04: an addition writes one unit per district; public reads get one more join condition. No separate target.

## 7. Open items

None of these changes a criterion. Each needs a yes or no with the approval.

| ID | Item | Recommendation |
|---|---|---|
| OI-1 | A request form opened before a deletion says "Untick the inactive unit or choose another one", although the unit just disappears from the list. The same happens today with a hidden district | Accept; backlog. A change is in `service-portal`, outside the slice |
| OI-2 | A category form open while its chosen department is deleted shows "Check this value." and keeps the old choices until it is opened again | Accept; backlog with the other category form remarks |
| OI-3 | `ID` accepts at most 200 units for one person or request, and nothing limits the number of departments; the request form is a flat list of checkboxes (departments times districts) | Accept for now; backlog |
| OI-4 | An approval or role change that runs beside a deletion can still give a new employee a closed unit (4.2). Closing it needs a change of `ID` and would raise the tier and the number of services | Accept as a known limit. The window is that of one request, and the result is a state that the portal already handles |

## 8. As built

Accepted by the human on 2026-12-26 after one review round and one acceptance round. Built as specified; no criterion was changed.

- `useHeadingFocus` in `packages/ui` takes the heading of `main`, because Storybook has a hidden `h1` before it. All three applications use it.
- What the pages of one city share (unknown city, links "Categories" and "Departments") is in `apps/admin-panel/src/city-page.tsx`.
- An executor with exactly one unit sees no unit in the queue, so "(inactive)" is only on the card (B-13). This was so before the slice.
- The help article first said that nobody sees the complaints of a unit without executors. The portal administrator does; corrected after acceptance (B-12).
- Accepted with open remarks: `reviews/backlog.stage1-admin-departments.md`.
- Tests per criterion: `traceability.md`.
- Changed later on 2026-12-26, approved by the human: the second sentence of "Changed meanwhile" is now "Nothing was saved this time.", because the old one was not true after a save whose answer was lost. The locked criterion still quotes the old sentence; the text in this document is the valid one.
