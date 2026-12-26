# Specification: stage1-admin-categories (slice 8a-1)

Stage 1, step 8, first delivery: the platform admin manages categories in a new admin panel. Base: commit `bec1d2e`. Sources: `reviews/reconcile.stage1-admin-categories.md` (it wins over both analyses), both BA reports, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `TESTING.md`, `app.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `GW` is `services/api-gateway`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The platform admin opens a new admin panel, chooses a city and changes its categories without a developer: adds, edits, disables, enables and deletes them. Residents and staff see the change the next time they open a form or a list, and no complaint is ever left in a category that no longer exists.

## 2. Scope

**In scope:** ADM-06 for categories, ADM-07, API-14, and the first version of `apps/admin-panel` (sign-in of the platform admin, choice of a city). Services: `CAT` and `CS`; `GW` only gets routes (D-07).

**Already built, only proved again** (no product change):

| What | Where |
|---|---|
| A disabled category refuses a new complaint and a transfer into it (`CATEGORY_DISABLED`); both forms offer enabled ones only | `CS/src/application/submissions.ts`, `CS/src/domain/transitions.ts` |
| A complaint keeps its own copy of the category name; closing, rejecting and reopening do not need the category to be enabled | `complaint.category_name`, `transitions.ts` |
| A new district gets a route from every category of the city, also added and disabled ones | `CAT/src/infrastructure/postgres-catalog-writer.ts`, `giveInitialRoutes` |
| The synchronisation gives a city its initial categories once, so it never overwrites or revives one | the same, `giveInitialData` |

**Out of scope:** departments, except reading the list to choose one (8a-2); routes set by hand (8a-3); settings and blocking of staff (8b); the Help section and links to it (8c); the audit log screen, cities, map, staff and templates (stage 3); changing the order of categories (backlog); first 2FA setup and password recovery in the panel; `catalog.changed.v1`; any change of `service-portal`, `citizen-web`, `identity-service`; reloading the category list in a resident's form that stays open after a deletion (backlog, D-10).

## 3. Decisions

From the reconciliation of 2026-12-26. "Early agreement": the human agreed to the recommendations before seeing the questions and can change any row until the criteria are locked.

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 | A category can be deleted when no complaint is in it now, whatever the complaint's status |
| D-02 | Q-2 | Deletion has two steps: disable, then delete at the earliest 10 seconds later |
| D-03 | Q-3 | A new main department moves the routes that lead to units of the old one to units of the new one, in every district. Existing complaints keep their unit |
| D-04 | Q-4 | The last enabled category may be disabled, after a clear warning |
| D-05 | Q-5 | Changes are recorded now: a permanent record with old and new values, no screen |
| D-06 | Q-6 | The panel has sign-in with password and app code or recovery code, sign-out and expiry. First 2FA setup and password recovery stay in the staff portal. No refactoring of `service-portal` |
| D-07 | Q-7 | `api-gateway` does not count towards the services of the slice |
| D-08 | X-1 | One help article in `uk` and `en` in `docs/help/` now; the searchable Help section in 8c |
| D-09 | X-2 | Names 2 to 80 characters, examples 2 to 200, one line |
| D-10 | X-3 | Reloading the list in an open resident form after a deletion goes to the backlog |
| D-11 | X-4 | A new category gets a random ID and code |
| D-12 | DF-01 | Name and examples required in `uk` and `en`. Names unique in a city per language, ignoring case and extra spaces; disabled ones count |
| D-13 | DF-02 | New texts apply to new complaints and transfers; old ones and their emails keep the old name |
| D-14 | DF-03 | A new category is enabled, stands last and gets a route to every existing unit of its main department, also inactive ones |
| D-15 | DF-04 | Disabling asks for confirmation. Existing complaints keep every action. Enabling restores the category with its routes |
| D-16 | DF-05 | Deletion asks for confirmation and is final. A complaint in the category: 409. `complaint-service` does not answer: 503, nothing is deleted; disabling still works |
| D-17 | DF-06 | Each change sends `version`; a stale one gets 409, the admin is told, nothing is overwritten |
| D-18 | DF-07 | Other staff see "no access" and a link to the portal. The server answers 403 to them, 401 to guests and residents |
| D-19 | DF-08 | Only published cities are listed; the chosen one is in the address. Disabled categories are shown with the state as text |
| D-20 | DF-09 | API: `GET`, `POST /admin/cities/{cityId}/categories`; `GET /admin/cities/{cityId}/departments`; `PUT`, `DELETE /admin/categories/{id}` |
| D-21 | DF-10 | `catalog.changed.v1` is not published |
| D-22 | DF-11 | Panel on port 5175; new setting `ADMIN_PANEL_URL`, added to the allowed origins; new credential `COMPLAINT_CATALOG_TOKEN` |
| D-23 | DF-12 | The 16 kB body limit stays; no rate limit for admin writes |
| D-24 | DF-13 | API-14 is an API test with a city of its own |
| D-25 | DF-14 | Migrations only add. Rollback needs no database change |
| D-26 | DF-15 | Tier Standard, unless `risk-triage` raises it |

## 4. Functional behavior

### 4.1. Who may use what

| Caller | Admin API | Panel |
|---|---|---|
| Guest | 401 `UNAUTHENTICATED` | Sign-in screen |
| Resident (a resident session only, ROLE-04) | 401 `UNAUTHENTICATED` | Sign-in screen |
| Executor, controller, portal admin | 403 `FORBIDDEN` | "No access", link to the portal, "Sign out" |
| Platform admin | Allowed | Everything below |

The server decides (ROLE-02). The check comes before anything is read, so a refusal tells nothing about a city or category. ROLE-01 holds (a controller changes nothing). ROLE-03 is not affected. Rules of sign-in, sessions and 2FA on the server do not change.

### 4.2. Sign-in (D-06)

- **Password** (`/sign-in`): email and password; link "Forgot your password?" to `<portal>/forgot-password`. No link to request access.
- **Second factor** (`/2fa`): code from the app, or "Use a recovery code"; "Start sign-in again".
- **No 2FA yet** (sign-in answers `next: SETUP`): the panel shows the title and text of `admin.setup.*` with a link to the portal and a link back to sign-in. It does **not** call any `/staff/auth/2fa/*` setup endpoint, so no key is created or replaced. This applies to every role, because the role is not known before sign-in is complete.
- **After sign-in** the panel opens the address that was asked for (a path of the panel only), or the city list.
- **Sign out** is in the header. It ends the session and opens the sign-in screen.
- **Expiry**: the server's limits (30 minutes idle, 12 hours). The panel warns `warningSeconds` before the end, as the portal does, with "Stay signed in" when the session can be extended. An ended session opens the sign-in screen with "Your session has ended, so you need to sign in again." and returns to the same address. Typed, unsaved form content is lost.
- A wrong password or code, too many attempts and an expired step show the same messages as the portal.
- On `localhost` the portal and the panel share one session cookie: signing out in one ends the other. This is accepted and needs no handling beyond the expiry rule.

### 4.3. Screens and states

The header holds the panel name, the language switch (`uk` default; it is saved to the account as in the portal) and, after sign-in, "Sign out". Every screen works from 360 px.

| Screen | Content | States |
|---|---|---|
| Cities (`/`) | Every published city, test cities included, as a link | Loading; no cities; error with "Try again" |
| Categories (`/cities/{cityId}`) | City name, "All cities", "Add category", the categories in their order. Each shows names and examples in the current language, main department, state as text, "Edit", "Disable" or "Enable", and on a disabled one "Delete" | Loading; no categories (with "Add category"); error with "Try again"; unknown or unpublished city (text and "All cities") |
| Add or edit (dialog) | Name (`uk`), name (`en`), examples (`uk`), examples (`en`), main department (choice), "Save", "Cancel" | Departments loading or failed; field errors; saving; general error |
| Confirm disable, confirm delete (dialog) | Text, confirming button, "Cancel" | Working; general error; refusal |

- Accessible names of the row buttons include the category: `{{action}}: {{name}}`.
- "Enable" has no confirmation.
- After a saved action the dialog closes, the list is read again and a status message names what happened.
- A failed request that is not listed in 4.4 keeps the dialog open with everything typed and shows the general message (`problem.*`). After a lost answer the admin can repeat: an addition that was saved is then refused as a duplicate, a change as stale, a deletion as gone.

### 4.4. Texts

Existing keys are reused for sign-in (`auth.signInTitle`, `auth.signIn`, `auth.signOut`, `auth.forgot`, `field.*`, `portal.verify.*`, `portal.setup.code`, `portal.setup.codeHint`, `portal.setup.wrongCode`, `portal.signIn.expired`, `portal.signIn.stepExpired`, `portal.signIn.again`, `portal.session.*` except `idle`), `cities`, `common.*`, `problem.*`, `state.retry` and `fieldError.REQUIRED` / `INVALID`. New texts go to `packages/i18n`, namespace `admin`, both languages together:

| Use | `uk` | `en` |
|---|---|---|
| Panel name | Панель адміністратора | Admin panel |
| Idle warning | Ви давно нічого не робили, тому сеанс завершиться через {{minutes}} хв. | There has been no activity for a while, so the session ends in {{minutes}} min. |
| No 2FA: title | Потрібна двоетапна перевірка | Two-step verification is needed |
| No 2FA: text | Налаштуйте двоетапну перевірку в порталі працівників, а потім увійдіть тут ще раз. | Set up two-step verification in the staff portal, then sign in here again. |
| Link to the portal | Відкрити портал працівників | Open the staff portal |
| No access: title | Немає доступу | No access |
| No access: text | Панель адміністратора доступна лише адміністратору платформи. | Only a platform administrator can use the admin panel. |
| No cities | Ще немає опублікованих міст. | There are no published cities yet. |
| Unknown city | Такого міста немає. | This city does not exist. |
| Screen title | Категорії: {{city}} | Categories: {{city}} |
| Back link | Усі міста | All cities |
| Add button | Додати категорію | Add category |
| No categories | У цьому місті немає категорій. | This city has no categories. |
| Labels | Приклади; Головна служба; Стан | Examples; Main department; Status |
| States | Увімкнена; Вимкнена | Enabled; Disabled |
| Row actions | Редагувати; Вимкнути; Увімкнути; Видалити | Edit; Disable; Enable; Delete |
| Form titles | Нова категорія; Редагування категорії | New category; Edit category |
| Fields | Назва українською; Назва англійською; Приклади українською; Приклади англійською; Головна служба | Name in Ukrainian; Name in English; Examples in Ukrainian; Examples in English; Main department |
| Department placeholder | Оберіть службу | Choose a department |
| Save | Зберегти | Save |
| Hint in the edit form | Нові тексти побачать лише в нових зверненнях і переміщеннях. Старі звернення та листи про них зберігають попередню назву. Якщо змінюється зміст, краще додайте нову категорію. | New texts apply to new complaints and transfers. Older complaints and their emails keep the old name. If the meaning changes, add a new category instead. |
| Shown when another department is chosen | Нові звернення потраплятимуть до цієї служби в усіх районах. Наявні звернення залишаться у своїх підрозділах. | New complaints will go to this department in every district. Existing complaints stay with their unit. |
| No department chosen | Оберіть службу. | Choose a department. |
| Name too short; too long | Назва закоротка: потрібно щонайменше 2 символи.; Назва задовга: дозволено щонайбільше 80 символів. | The name is too short: use at least 2 characters.; The name is too long: use at most 80 characters. |
| Examples too short; too long | Приклади закороткі: потрібно щонайменше 2 символи.; Приклади задовгі: дозволено щонайбільше 200 символів. | The examples are too short: use at least 2 characters.; The examples are too long: use at most 200 characters. |
| Duplicate name (at the field) | Категорія з такою назвою вже є. Якщо вона вимкнена, увімкніть її. | A category with this name already exists. If it is disabled, enable it. |
| Disable: title | Вимкнути категорію? | Disable the category? |
| Disable: text | {{name}}: нові звернення з цією категорією не прийматимуться. Наявні звернення опрацьовуються як і раніше. | {{name}}: new complaints cannot use this category. Existing complaints are handled as before. |
| **Added for the last enabled category** | Це остання увімкнена категорія. Мешканці не зможуть повідомляти про проблеми в цьому місті. | This is the last enabled category. Residents will not be able to report problems in this city. |
| Delete: title | Видалити категорію? | Delete the category? |
| Delete: text | {{name}} буде видалено назавжди. Цю дію не можна скасувати. | {{name}} will be deleted for good. This cannot be undone. |
| Done | Категорію додано: {{name}}.; Зміни збережено: {{name}}.; Категорію вимкнено: {{name}}.; Категорію увімкнено: {{name}}.; Категорію видалено: {{name}}. | Category added: {{name}}.; Changes saved: {{name}}.; Category disabled: {{name}}.; Category enabled: {{name}}.; Category deleted: {{name}}. |
| Deleted too soon | Категорію можна видалити щонайменше через 10 секунд після вимкнення. Спробуйте трохи згодом. | A category can be deleted 10 seconds after it was disabled at the earliest. Try again shortly. |
| Has complaints | У цій категорії є звернення, тому її не можна видалити. Залиште її вимкненою. | There are complaints in this category, so it cannot be deleted. Keep it disabled. |
| Could not check | Не вдалося перевірити, чи є в категорії звернення. Категорію не видалено. Спробуйте пізніше. | Could not check whether the category has complaints. Nothing was deleted. Try again later. |
| Changed meanwhile | Категорію тим часом змінили. Цього разу нічого не збережено. Перевірте поточні дані. | The category has changed in the meantime. Nothing was saved this time. Check the current data. |
| Already gone | Цієї категорії вже немає. | This category no longer exists. |

On "Changed meanwhile" and "Already gone" the dialog closes, the message is shown above the list and the list is read again. "Too soon", "Has complaints" and "Could not check" are shown in the delete dialog. The panel has no countdown; "Delete" is offered on every disabled category and the server decides.

### 4.5. Adding and editing

- Texts are normalised before checking and saving: trimmed, and every run of white space (also line breaks and tabs) becomes one space. Characters that nobody sees, such as zero-width spaces and direction marks, are removed (added after acceptance, B-09). Other control characters are refused. Length is counted in characters (code points) of the result: name 2 to 80, examples 2 to 200 (D-09).
- A name is compared with the other categories of the same city, per language, ignoring case (D-12). The `uk` name is compared only with `uk` names.
- The main department is required and is a department of this city. A new or changed one must be enabled.
- **Add** (D-14): enabled, `version` 1, after the last one in the list, with a route in every district that has a unit of the main department, active or not. A district that appears later gets its route from the synchronisation.
- **Edit** (D-13): changes texts and department. Complaints, their log and emails keep the names they have. A later transfer of a complaint into the category, also to another district only, takes the present name.
- **Main department change** (D-03): every route of the category that leads to a unit of the old department now leads to the unit of the new department in the same district as that unit. Other routes stay. No route is created or removed. Complaints keep their unit, also after reopening.
- A save that changes nothing answers success, keeps `version` and writes no record.

### 4.6. States

| From | Action | To | Notes |
|---|---|---|---|
| (none) | add | Enabled | |
| Enabled | edit | Enabled | |
| Enabled | disable | Disabled | The time is stored |
| Disabled | edit | Disabled | The stored time stays |
| Disabled | enable | Enabled | The time is cleared; routes were kept, and are those of the present department |
| Disabled, 10 s or more, no complaint | delete | (gone) | With its routes; final |
| Enabled | delete | refused | 409 |

**Disabled:** new complaints and transfers into it are refused. A submission or transfer that passed its check before the disabling may still be saved during the next 4.8 seconds. Existing complaints keep unit, deadline and every action, including transfer to another district and reopening. The public list still returns it with `enabled: false`; the staff filter still offers it.

**Deleted:** it is in no list. A resident's draft that names it is refused at the category field (400) and keeps text and files; the open list is not read again (D-10). Log entries of complaints that once were in it keep their stored names.

**Refusals of a deletion**, checked in this order: unknown category; stale version; enabled; disabled less than 10 s ago; `complaint-service` does not answer; complaints exist. Nothing is changed by any of them.

### 4.7. Concurrent admins

Every change names the `version` that the admin saw, and every saved change raises it by one. A stale one gets 409 `VERSION_CONFLICT`, also when the requested content equals the stored one. Changes of one city happen one after another, so two additions of the same name cannot both succeed.

## 5. Technical design

### 5.1. Modules and boundaries

No new service, database or major dependency. Each service still reads only its own database. New runtime direction: `CAT` calls `CS` (deletion only); `CS` already calls `CAT`. Neither needs the other to start. Only `CAT` writes the catalog.

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2 |
| `CAT/src/domain/` | Rules for texts, duplicates, state changes, routes on a department change, the 10 s. No NestJS or database |
| `CAT/src/application/` | Use cases of 4.5 and 4.6 behind ports for the store and for "has complaints"; `Clock` |
| `CAT/src/infrastructure/` | Admin store with its own pool, HTTP client of `CS`, audit writes, migration `0001` |
| `CAT/src/api/` | Admin controller; check of the staff assertion (audience `catalog-service`, role `PLATFORM_ADMIN`) as in `CS/src/api/access.ts`; separate DTOs, the public `Category` does not change |
| `CS/src/api/` | Access kind for `catalog`, the internal read |
| `CS/src/infrastructure/` | The read, migration `0004` |
| `GW` | Explicit list of the five admin routes, staff session, assertion for `catalog-service`; `ADMIN_PANEL_URL` |
| `apps/admin-panel` | New; uses `packages/ui` and `packages/i18n`; its own small session code (repetition accepted, D-06); stories for every state of 4.3; its API client counts `/admin/` requests as use of the session |

`identity-service` signs for the audience that the gateway names and needs no change.

### 5.2. API and contracts

All public routes: staff session, platform admin; writes need the allowed `Origin` and `x-msrp-csrf: 1`; answers `Cache-Control: no-store`. Lists use the existing cursor pagination.

| Method and path | Body or query | Success |
|---|---|---|
| `GET /admin/cities/{cityId}/categories` | `cursor`, `limit` | 200, page of `{id, name, examples, enabled, departmentId, version}` |
| `POST /admin/cities/{cityId}/categories` | `{name, examples, departmentId}` | 201, the category |
| `GET /admin/cities/{cityId}/departments` | `cursor`, `limit` | 200, page of `{id, name, enabled}` |
| `PUT /admin/categories/{id}` | `{version, name, examples, departmentId, enabled}` | 200, the category |
| `DELETE /admin/categories/{id}` | query `version` | 204 |

| Status, code | When | `errors` |
|---|---|---|
| 400 `VALIDATION_FAILED` | Wrong shape, ID, `version`, text or department | `name.uk`, `name.en`, `examples.uk`, `examples.en` with `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `INVALID`; `departmentId` with `REQUIRED`, `INVALID`; `version` |
| 401 `UNAUTHENTICATED` | No staff session or assertion, wrong service credential | |
| 403 `FORBIDDEN` | Staff, not platform admin | |
| 403 `CSRF_REJECTED` | Write without allowed origin or header | |
| 404 `NOT_FOUND` | Unknown or unpublished city; unknown or deleted category, or one of an unpublished city | |
| 409 `VERSION_CONFLICT` | Stale `version` | |
| 409 `CONFLICT` | Duplicate name | `name.uk` and/or `name.en`, `REUSED` |
| 409 `CONFLICT` | Delete of an enabled category | `status`, `INVALID` |
| 409 `CONFLICT` | Delete less than 10 s after disabling | `disabledAt`, `INVALID` |
| 409 `CONFLICT` | Delete of a category with complaints | `complaints`, `INVALID` |
| 502 `UPSTREAM_UNAVAILABLE` | The gateway got no usable answer | |
| 503 `SERVICE_UNAVAILABLE` | Catalog not ready for the city or its database fails; `complaint-service` does not answer a deletion | |

The order of checks is: origin, session, role, shape of the request, existence, version, business rule. Shape comes before existence, so a `DELETE` without `version` or a `PUT` with `{}` answers 400 for any ID. No new problem code or field reason is added.

**Internal** (`internal.yaml`): `GET /internal/categories/{categoryId}/complaints` of `complaint-service` answers 200 `{"hasComplaints": true|false}`, `no-store`. Caller: `catalog-service` with `COMPLAINT_CATALOG_TOKEN`; any other credential or none gets 401; the gateway does not route it. A complaint counts by its present `category_id`, whatever its status.

**Compatibility:** additions only. `api.yaml` gets a new version number. The public `Category`, `submission-rules` and events do not change.

**Contract tests:** new pacts `admin-panel` to `api-gateway`, `catalog-service` to `complaint-service`; new interactions from `api-gateway` to `catalog-service`; all verified by the provider.

**`turbo.json`:** `catalog-service#test:contract` already waits for `complaint-service#test:contract`, and the new pact needs the opposite order. Add a task `test:contract:consumer` to `catalog-service` that only writes its pact with `complaint-service`; `complaint-service#test:contract` depends on it. `api-gateway#test:contract` also depends on `admin-panel#test:contract`. `pnpm test:contract` must pass from a checkout without `pacts/`.

### 5.3. Writing the catalog

**Connections.** The synchronisation holds the single connection of the write pool for a whole run, including its calls to `geo-service`. Admin writes get their own pool (about 4 connections, `statement_timeout` 2 s) and every admin write transaction sets `transaction_timeout` to **3 s**. No HTTP call is made inside a transaction.

**Lock order.** Every admin write transaction first runs `SELECT ... FROM city WHERE id = $1 FOR UPDATE`, then reads and writes everything else.

- `FOR UPDATE` and not `FOR NO KEY UPDATE`: inserting a district takes a key-share lock on its city. So either the run adds the district first and the admin then sees it with its units, or the admin commits first and the run's later `giveInitialRoutes` sees the new category. Without this lock a category added during a run could miss a route for ever.
- No deadlock: a run takes category locks only when it inserts routes, which happens only in a transaction that has already inserted a district and therefore holds the city's lock; the admin takes the city before anything.
- The city lock also serialises admin changes of one city, which makes the duplicate check safe. There is no new unique index.
- An integration test must prove the race with a new district.

**City readiness.** Admin reads and writes use the same refusals as public reads: unknown or unpublished city 404, city not read yet 503. A city that was read has its initial data.

**Version and state.** `category.version` starts at 1. `disabled_at` is set when `enabled` goes from true to false, cleared when it goes back, and otherwise kept. A category disabled by hand in the database has no `disabled_at`. Its deletion is refused like one that comes too early (`disabledAt`), until an admin enables and disables it again: nobody knows when it was disabled (risk R-1). The application itself never creates this state.

**Routes.** Add: one `routing_rule` for each `unit` of the main department in the districts of the city, without looking at `active`. Department change: update the category's rules whose unit belongs to the old department to the unit of the new department in the same district. A rule with no such unit stays. Delete: the category's rules, then the category. Units are never deleted.

**Audit record** (D-05, invariant 7). Table `catalog_audit_log`: `id`, `actor_id` (staff ID), `city_id`, `entity_type` (`CATEGORY`), `entity_id`, `action`, `old_value` (null for an addition), `new_value` (null for a deletion), `created_at` from `Clock`. One row for each saved change, in the same transaction. `action` is `created`, `updated`, `disabled`, `enabled` or `deleted`; a change of `enabled` together with texts is `disabled` or `enabled`. Values hold `name`, `examples`, `departmentId`, `enabled`, and for a department change or deletion also `routes` (`districtId`, `unitId`), all routes of the category before and after. A trigger refuses `UPDATE`, `DELETE` and `TRUNCATE`, as for `staff_audit_log`. Refused and unchanged requests write nothing. No screen (ADM-10, stage 3).

**Logs** hold IDs and error kinds only. A deletion stopped because `complaint-service` did not answer is logged as an error with `categoryId` and the correlation ID.

### 5.4. Deletion and why 10 seconds are enough

Steps:

1. Read the category without a lock. Apply the checks of 4.6: exists, version, disabled, `now - disabled_at >= 10 000 ms`.
2. Ask `complaint-service`, with a limit of 1.5 s. Anything but a 200 with a boolean is 503.
3. If there are no complaints, in one transaction: lock the city, read the category again, require the same `version` and disabled, delete the routes and the category, write the record.

**Time.** `now` and `disabled_at` come from the `Clock` of `catalog-service`; `disabled_at` is taken inside the disabling transaction, after the city lock. No SQL `now()`. 10 seconds is a constant, not a city setting.

**The argument**, for submission and transfer, the only two writes that put a complaint into a category:

- Both check the category by reading `submission-rules` during the request. A check made after the disabling committed sees it disabled and refuses.
- A check made before that commit belongs to a request that began earlier still. Both save paths run in a transaction whose `transaction_timeout` is what is left of the 4.8 s answer budget (`TimeBudget`; `postgres-submission-store.ts`, `holdForStaff`). So their complaint is committed within 4.8 s after the check, or never.
- The disabling commits at most 3 s after `disabled_at`. So every such complaint is committed within 7.8 s after `disabled_at`, and the count in step 2 sees it.
- Margin 2.2 s. **Several instances:** one may store `disabled_at` and another compare it; this is safe while their clocks differ by less than 2.2 s. NTP-synchronised hosts are a deployment requirement.
- A closing, rejection, reopening, moderation or overdue run does not change the category. Recovery never saves a complaint; a resumed submission checks again.
- **Limit:** a database that stalls for seconds inside a commit is outside this bound.
- Any change of the 4.8 s budget must keep budget + 3 s below 10 s. A script test reads both constants and states this relation, because the services do not import each other.

**Enabled during a deletion:** enabling raises `version`. If it commits before step 3, step 3 answers 409 `VERSION_CONFLICT` and the category stays enabled with its routes. If step 3 commits first, the enabling gets 404. An unchanged version also proves that the category was disabled all the time since step 1. Two deletions at once: one succeeds, the other gets 404.

### 5.5. Settings, ports, origins

| Variable | Used by | Value in `.env.example` |
|---|---|---|
| `ADMIN_PANEL_URL` | `GW`: its origin is added to the allowed origins | `http://localhost:5175` |
| `VITE_SERVICE_PORTAL_URL` | `admin-panel`: links to the portal; without it the texts are shown without links | `${SERVICE_PORTAL_URL}` |
| `COMPLAINT_CATALOG_TOKEN` | `CAT` sends, `CS` checks | `<generate>` |
| `COMPLAINT_SERVICE_URL` | now also read by `CAT` | existing |
| `ASSERTION_PUBLIC_KEY` | now also read by `CAT` | existing |

- `CS` refuses to start if its three credentials are not all different. `GW`, `CAT` and `CS` refuse to start without a new variable.
- `ALLOWED_ORIGINS` is not edited: `ensure-env` never changes an existing line, so an old `.env` would refuse every write of the panel. The gateway adds the origin of `ADMIN_PANEL_URL` itself.
- Adding the origin lets pages of the panel call every state-changing endpoint, as the other two applications can. The rule of the CSRF check does not change.
- `apps/admin-panel`: Vite, port 5175, `strictPort`, `/api` proxy as the portal. `pnpm dev` and Storybook find it by themselves; `dev-start.spec.mjs` checks the concurrency limit.
- Test stacks: `tests/api/stack/env.ts` gets a panel port (5275), `ADMIN_PANEL_URL` and `COMPLAINT_CATALOG_TOKEN`.
- Root `README.md`: the address of the panel.

### 5.6. Migrations, upgrade, rollback

- `CAT/drizzle/0001_category_admin.sql` (journal `when` later than 1798149600000): `category.version integer NOT NULL DEFAULT 1`, `category.disabled_at timestamptz`, table `catalog_audit_log` with its trigger.
- `CS/drizzle/0004_category.sql` (`when` later than 1798210800000): `CREATE INDEX complaint_category ON complaint (category_id)`. The build blocks writes to `complaint` while it runs, as earlier index migrations.
- **Upgrade order:** run `pnpm infra:up` (adds the variables), migrate, start `complaint-service`, `catalog-service`, `api-gateway`, then the panel. A new `CAT` beside an old `CS` answers 503 to a deletion and nothing is lost.
- **Rollback:** deploy the previous versions and stop serving the panel; no database change. The old synchronisation inserts categories with the column defaults. Added categories and changed routes stay and work; deleted ones stay deleted; nobody can change the catalog.

### 5.7. Existing tests and scripts that must change

No assertion is removed or loosened.

| File | Why |
|---|---|
| `CS/test/integration/service/staff/upgrade-rows.spec.ts` | Reruns every later migration after dropping their indexes: add `complaint_category` |
| `CS/test/integration/service/moderation/upgrade-rows.spec.ts` | Reruns from `0002`: drop `complaint_category` too |
| `CS/test/integration/service/overdue/upgrade-rows.spec.ts` | Removes only the newest migration record, expecting `0003`: remove from `0003` on and drop both indexes, keeping the check that `complaint_overdue` comes back |
| `CS/src/settings.spec.ts`, `test/integration/harness.ts`, `child.ts` | The third credential; `readTokens` returns three |
| `CAT/test/integration/harness.ts`, `test/contract/provider.spec.ts` | The app needs the new options; new provider states |
| `GW` contract tests and stubs | New consumer `admin-panel`, new interactions, new options |
| `turbo.json` | 5.2 |
| `tests/api/playwright.config.ts` | New catalog-changing tests run in the `catalog-sync` project, not beside `api` |
| `tests/api/stack/env.ts` | 5.5 |
| `tests/api/src/permissions/matrix.ts` | Five operations, platform admin only. They need no special data: with `{}` or no `version` an allowed call answers 400 |
| `tests/api/src/gateway-bypass.spec.ts`, `log-scan.spec.ts` | The new internal address and credential are added to their lists |
| `scripts/env-file.spec.mjs` | New test: an older `.env` gets the variables of 5.5 |

Further files that change are listed in `test-plan.md` 3.2; that list is part of this section.

`tests/api/src/catalog.spec.ts` stays unchanged: its AC-07 sends writes to `/admin/categories` without an ID, which stays 404. It compares every catalog row of all cities, and AC-04 expects five categories in city A, so no test of the `api` project may change a category.

**API-14** (D-24): in `catalog-sync`, a city of its own made as `catalog-sync.spec.ts` does, plus an object in it so that a complaint can be submitted.

### 5.8. Documents and help

- `ARCHITECTURE.md`: section 1, `catalog-service` to `complaint-service` over HTTP; section 5, the new columns, table and index; the sentence "never deletes units or routes" now says that the synchronisation never does, that the deletion of a category by the platform admin removes its routes, and that `catalog-service` asks `complaint-service` first; "answers only from its own database" applies to reads; section 8, the five routes, the internal read, `version` for admin changes.
- `TESTING.md`: where API-14 runs and why.
- `.env.example`, root `README.md`.
- Help: `docs/help/uk/categories.md` and `docs/help/en/categories.md`, `slug: categories`, `roles: [PLATFORM_ADMIN]`: where the panel is and that 2FA is set up in the portal first; adding; texts and their limits; what editing and a new department change; disabling and enabling, the last category; deleting, the 10 seconds, when it is refused; a change by another admin.
- `SLICES.md` status at acceptance and a backlog line for the order of categories; `PROJECT-SPECIFICATION.md` by `ba-spec-update` after acceptance.

### 5.9. Decided by this specification, beyond the reconciliation

To be confirmed with the approval: the exact texts of 4.4; no 2FA setup call for a staff member without it, whatever the role; unsaved form content is lost when the session ends; no countdown before "Delete"; `version` of a deletion as a query parameter; the status and `errors` table of 5.2; a stale `version` is refused also for equal content; a save without changes keeps `version` and writes no record; 10 s measured with `Clock` (not database time) with 3 s for admin transactions and clock difference under 2.2 s; 1.5 s for the call to `complaint-service`; main department must be enabled when chosen; control characters refused; the audit fields; the new variable `VITE_SERVICE_PORTAL_URL`; the help file name.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin on all five routes; internal read only for its caller | AC-02 |
| Reliability, data integrity | No complaint in a deleted category, also with `complaint-service` down or slow | AC-09 |
| Accessibility (NFR-02, NFR-03) | From 360 px without horizontal scrolling; WCAG 2.2 AA; everything by keyboard; no axe A or AA violation | AC-NFR-01 |
| Languages (NFR-01) | Every text of the panel in `uk` and `en` | AC-NFR-01 |
| Observability, audit | One permanent record for each change | AC-11 |

NFR-04 is unchanged: public reads get no new work.

## 7. Open items

None. No decision was found impossible, contrary to a requirement, or changing a rule of permission or sign-in or an existing contract.

## 8. As built

Accepted by the human on 2026-12-26 after one review round and two acceptance rounds. Built as specified; no criterion was changed.

- The list of categories appears only when the departments are known too, and "Try again" asks for both. Before, "Try again" lost the main departments (D-01, found in acceptance).
- Accepted with open remarks, all in `reviews/backlog.stage1-admin-categories.md`. The two to fix first: an error can be lost after Escape is pressed twice during a request (B-11), and names of invisible characters are accepted (B-09).
- The integration tests of `identity-service` run by themselves, also in CI, because all together used up the 100 connections of the database. The API tests that change the catalog keep each file whole.
- Tests per criterion: `traceability.md`.
- Changed later on 2026-12-26, approved by the human: the second sentence of "Changed meanwhile" is now "Nothing was saved this time.", because the old one was not true after a save whose answer was lost. The locked criterion still quotes the old sentence; the text in this document is the valid one.
