# Specification: stage1-admin-reasons (slice 8b-2)

Stage 1, step 8: the platform admin manages the rejection reasons of a city. Base: commit `176750b`. Sources: `reviews/reconcile.stage1-admin-reasons.md` (it wins over both analyses), both BA reports, `risk.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `app.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). "8a-1 spec" is [the specification of the categories](../stage1-admin-categories/spec.md); its rules for lists, dialogs, conflicts and messages apply here where this file says so.

`CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `NS` is `services/notification-service`, `GW` is `services/api-gateway`. Statements about the code come from reading it; nothing was run.

**Status of the decisions.** The human answered Q-1 to Q-5 and accepted all defaults on 2026-12-26 (Gate 1).

## 1. Goal and user value

The platform admin of a city adapts, without a developer, the reasons for which staff reject complaints: adds, renames, disables and enables them. Executors can always reject with a fitting reason, residents read its name, and complaints already rejected do not change.

## 2. Scope

**In scope:** ADM-08 for rejection reasons, with LIF-07 and ADM-10: an admin list, add, rename, disable, enable; the audit record; a "Rejection reasons" page in `apps/admin-panel`; a help article. One service changes (`CAT`); `GW` only gets routes.

**Already built, only proved again** (no product change):

| What | Where |
|---|---|
| Four reasons for each city, given once with the initial data; the synchronisation never overwrites or revives one | `CAT/src/domain/initial-data.ts`, `infrastructure/postgres-catalog-writer.ts` (`giveInitialData`) |
| Public list of the enabled reasons, also of a switched-off city; no cache | `GET /cities/{id}/rejection-reasons` |
| A rejection is accepted only with a reason that is enabled at that moment | `CS/src/domain/transitions.ts`, case `reject` |
| A complaint keeps its own copy of code and name. Own page, follower's view, staff card and history, and emails, also delayed ones, use the copy | `rejection_code`, `rejection_name`, `rejection_comment` in `complaint` |
| A form with a reason disabled meanwhile says so, keeps the comment and reads the list again | `apps/service-portal/src/complaints/action-form.ts`, `use-actions.ts` |
| A repeat of a rejection whose answer was lost succeeds, also when the reason was disabled meanwhile | `CS/src/application/staff-actions.ts` |

**Out of scope:** deleting a reason; changing the order; a limit on the number of reasons; analytics by reason (LIF-11, stage 2); email templates; a screen for the history of changes (stage 3); the Help section (8c). No change of `CS`, `NS`, `apps/service-portal`, `apps/citizen-web`, events or emails.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 | The four reasons of LIF-07 are only the starting list. All reasons are equal and can be renamed and disabled; each city has its own list |
| D-02 | Q-2 | The last enabled reason of a city cannot be disabled |
| D-03 | Q-3 | A reason cannot be deleted, only disabled and enabled again |
| D-04 | Q-4 | A reason renamed while an executor has the form open: the rejection is accepted with the new name. The page asks to correct wording only |
| D-05 | Q-5 | New wording of LIF-07 and ADM-08 (3.1) |
| D-06 | Default | Names are required in `uk` and `en`, 2 to 80 characters, unique in the city for each language, disabled reasons included |
| D-07 | Default | A new reason is enabled and stands last. The order cannot be changed. The code is made by the system, is permanent and is not shown |
| D-08 | Default | A new name applies to later rejections only. Nobody is notified |
| D-09 | Default | Disabling asks for confirmation, enabling does not |
| D-10 | Default | A change based on old data is refused; saving without a change records nothing; every saved change is in the audit log. Of two admins who disable the last two reasons at the same time only one succeeds |
| D-11 | Default | The staff of a switched-off city go on rejecting; its reasons cannot be changed |
| D-12 | Default | The page and the help say that residents see the name, and that a solved problem is closed with evidence and not rejected |
| D-13 | Default | One help article in `uk` and `en` |
| D-14 | Default | LIF-11 is stage 2 |

### 3.1. Requirement wording (approved, already in `REQUIREMENTS.md`)

| ID | Text |
|---|---|
| LIF-07 | Rejection requires a reason from the list of the city and a comment. The list is initially: spam, not a municipal problem, duplicate, insufficient information. A complaint keeps the name that its reason had when it was rejected. |
| ADM-08 (added) | Rejection reasons can be added, renamed, disabled and enabled; at least one stays enabled. |

## 4. Functional behavior

### 4.1. Who may use what

| Caller | Admin API | Panel |
|---|---|---|
| Guest, resident | 401 `UNAUTHENTICATED` | Sign-in screen |
| Executor, controller, portal admin | 403 `FORBIDDEN` | "No access", link to the portal, "Sign out" |
| Platform admin | Allowed | The page below |

The server decides (ROLE-02) before anything is read. Sign-in, sessions and expiry are unchanged. After sign-in the panel also opens a requested `/cities/{cityId}/rejection-reasons`. The public list stays open to everybody, as today.

### 4.2. Page, states and dialogs

Address `/cities/{cityId}/rejection-reasons`, published cities only. All five pages of a city show "All cities" and the links "Categories", "Departments", "Routes", "Settings", "Rejection reasons" in this order; the current one is marked as the current page.

| Screen | Content | States |
|---|---|---|
| Rejection reasons | Title with the city, the links, the two notes, "Add reason", all reasons in their order. Each is a card with the name in the current language, "Status" with "Enabled" or "Disabled" as text, "Edit", and "Disable" or "Enable" | Loading; no reasons (only possible by SQL; with "Add reason"); error with "Try again"; unknown or unpublished city (text and "All cities") |
| Add or edit (dialog) | Name (`uk`), name (`en`), "Save", "Cancel". "Edit" also shows the rename note | Field errors; saving; general error |
| Confirm disable (dialog) | Text, "Disable", "Cancel" | Working; refusal of the last enabled reason; general error |

- Accessible names of the card buttons include the reason: `{{action}}: {{name}}`.
- **The version that the admin saw** is fixed when the dialog opens. A later reading of the list (for example after the connection returns) replaces neither what was typed nor that version.
- "Enable" has no confirmation. A failure of it shows the general problem text above the list.
- "Disable" is offered on every enabled reason, also on the last one. The server decides. On its refusal the dialog stays open with the text "Last enabled", and the list behind it is read again.
- After a saved action, also a save without a change, the dialog closes, the list is read again and a status message names what happened.
- **The message of an earlier action disappears when the next attempt starts:** "Save" in a form (also when it is then refused), "Disable" in the confirmation, or "Enable".
- 409 `VERSION_CONFLICT`: the dialog closes, "Changed meanwhile" is shown above the list, the list is read again, what was typed is dropped. 404: the same with "Already gone"; if the city is no longer published, the page of the unknown city.
- Any other failure keeps the dialog open with everything typed and shows the general text (`problem.*`). After a lost answer the admin can repeat: a saved addition is then refused as a duplicate, a saved change as changed meanwhile.
- Focus, as in the categories: a dialog takes it and gives it back; when the used button has gone, it goes to the heading of the screen.

### 4.3. Texts

Texts go to `packages/i18n`, namespace `admin.reasons`, both languages together. Rows marked "Reused" use existing keys.

| Use | `uk` | `en` |
|---|---|---|
| Link to the page | Причини відхилення | Rejection reasons |
| Screen title | Причини відхилення: {{city}} | Rejection reasons: {{city}} |
| Note 1 (on the page) | Мешканці бачать назву причини на сторінці звернення та в листі. Не пишіть у ній внутрішньої інформації. | Residents see the name of a reason on the complaint page and in emails. Do not put internal information in it. |
| Note 2 (on the page) | Розв’язану проблему закривають із доказами, а не відхиляють. Тому не додавайте причин на зразок «Виконано». | A solved problem is closed with evidence, not rejected. So do not add reasons such as "Fixed". |
| Rename note (edit dialog) | Перейменовуйте причину лише для того, щоб виправити формулювання. Якщо змінюється зміст, додайте нову причину, а цю вимкніть. Нова назва діє для відхилень після збереження, також коли виконавець уже відкрив форму. Раніше відхилені звернення та листи про них зберігають попередню назву. | Rename a reason only to correct its wording. If the meaning changes, add a new reason and disable this one. The new name applies to rejections made after saving, also when an executor already has the form open. Complaints rejected earlier and their emails keep the old name. |
| Add button | Додати причину | Add reason |
| No reasons | У цьому місті немає причин відхилення. | This city has no rejection reasons. |
| Form title: add | Нова причина відхилення | New rejection reason |
| Form title: edit | Редагування причини відхилення | Edit rejection reason |
| Duplicate name (at the field) | Причина з такою назвою вже є. Якщо вона вимкнена, увімкніть її. | A reason with this name already exists. If it is disabled, enable it. |
| Disable: title | Вимкнути причину? | Disable the reason? |
| Disable: text | {{name}}: цю причину більше не можна буде обрати для відхилення. Уже відхилені звернення зберігають її. | {{name}}: this reason can no longer be chosen for a rejection. Complaints already rejected keep it. |
| Last enabled (refusal) | Це остання увімкнена причина, тому її не можна вимкнути: без причини звернення неможливо відхилити. Спочатку увімкніть або додайте іншу. | This is the last enabled reason, so it cannot be disabled: without a reason no complaint can be rejected. Enable or add another one first. |
| Done: added | Причину додано: {{name}}. | Reason added: {{name}}. |
| Done: disabled | Причину вимкнено: {{name}}. | Reason disabled: {{name}}. |
| Done: enabled | Причину увімкнено: {{name}}. | Reason enabled: {{name}}. |
| Changed meanwhile | Причину тим часом змінили. Цього разу нічого не збережено. Перевірте поточні дані. | The reason has changed in the meantime. Nothing was saved this time. Check the current data. |
| Already gone | Цієї причини вже немає. | This reason no longer exists. |
| Reused: `admin.saved` | Зміни збережено: {{name}}. | Changes saved: {{name}}. |
| Reused: `admin.nameUk` | Назва українською | Name in Ukrainian |
| Reused: `admin.nameEn` | Назва англійською | Name in English |
| Reused: `admin.nameShort` | Назва закоротка: потрібно щонайменше 2 символи. | The name is too short: use at least 2 characters. |
| Reused: `admin.nameLong` | Назва задовга: дозволено щонайбільше 80 символів. | The name is too long: use at most 80 characters. |
| Reused: `fieldError.REQUIRED` | Заповніть це поле. | Fill in this field. |
| Reused: `fieldError.INVALID` | Перевірте це значення. | Check this value. |
| Reused: `admin.status` | Стан | Status |
| Reused: `admin.enabled` | Увімкнена | Enabled |
| Reused: `admin.disabled` | Вимкнена | Disabled |
| Reused: `admin.edit` | Редагувати | Edit |
| Reused: `admin.disable` | Вимкнути | Disable |
| Reused: `admin.enable` | Увімкнути | Enable |
| Reused: `admin.save` | Зберегти | Save |
| Reused: `common.cancel` | Скасувати | Cancel |
| Reused: `common.loading` | Завантажуємо… | Loading… |
| Reused: `state.retry` | Спробувати ще раз | Try again |
| Reused: `problem.network` | Немає з’єднання із сервером. Перевірте інтернет і спробуйте ще раз. | Cannot reach the server. Check your connection and try again. |
| Reused: `problem.temporary` | Сервіс тимчасово недоступний. Спробуйте трохи пізніше. | The service is temporarily unavailable. Try again a little later. |
| Reused: `problem.unknown` | Сталася помилка. Спробуйте ще раз. | Something went wrong. Try again. |
| Reused: `problem.sessionEnded` | Сеанс завершено. Увійдіть знову. | Your session has ended. Sign in again. |
| Reused: `problem.forbidden` | У вас немає прав на цю дію. | You do not have permission to do this. |
| Reused: `problem.refresh` | Не вдалося перевірити запит. Оновіть сторінку та спробуйте ще раз. | The request could not be verified. Refresh the page and try again. |
| Reused: `admin.unknownCity` | Такого міста немає. | This city does not exist. |
| Reused: `admin.allCities` | Усі міста | All cities |
| Reused: `admin.departments.categoriesLink` | Категорії | Categories |
| Reused: `admin.departments.link` | Служби | Departments |
| Reused: `admin.routes.link` | Маршрути | Routes |
| Reused: `admin.settings.link` | Налаштування | Settings |

Texts of the staff portal that this slice relies on, unchanged: `queue.form.reasonGone` "Ця причина більше недоступна. Виберіть іншу." / "This reason is no longer available. Choose another one."

### 4.4. Names, states and effects

- Names are cleaned and checked as category names (8a-1 spec 4.5): invisible characters removed, trimmed, every run of white space becomes one space, other control characters refused; 2 to 80 characters (code points) of the result.
- A name is compared with the other reasons of the same city, per language, ignoring case, disabled ones included. A language whose name stays as it is does not block a change.
- **Add:** enabled, `version` 1, after the last one. No limit on the number.

| From | Action | To | Condition |
|---|---|---|---|
| (none) | add | Enabled | |
| Enabled | rename | Enabled | |
| Disabled | rename | Disabled | |
| Enabled | disable | Disabled | Another reason of the city is enabled; otherwise 409 |
| Disabled | enable | Enabled | |
| any | delete | not possible | There is no operation |

A city whose reasons were all disabled by hand in the database still opens on the page, and a reason can be renamed, enabled or added.

| Who is affected | Effect |
|---|---|
| Public list, new rejection forms | Show the enabled reasons with their present names, at the next reading |
| Rejection after a rename | Stores the new name, also when the form was opened before the rename (D-04) |
| Rejection with a reason disabled before it is sent | `CS` answers 400 for `reason`; the form shows `reasonGone`, keeps the comment and reads the list again; nothing is saved |
| Rejection under way at the moment of a disabling | May still be saved, within about 5 seconds |
| Complaints rejected before | Keep the stored name and comment on every page, in the staff history and in emails, also in emails sent later. Nobody is notified |
| Switched-off city | Staff go on rejecting with its reasons; the admin operations answer 404 |

## 5. Technical design

### 5.1. Modules and boundaries

No new service, database, dependency, event or runtime call. Only `CAT` writes reasons; `CS` reads them through the existing `submission-rules` call, whose contract does not change.

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2 |
| `CAT/src/domain/` | Pure rules: the code of an added reason, state changes, "last enabled". Text and duplicate rules of `category-texts.ts` are used again |
| `CAT/src/application/`, `infrastructure/`, `api/` | Own files for reasons (use case, store, controller, request reading), sharing `inCity`, `readPage`, `writeAudit` and the caller guard. The lists of types in `AdminList`, `AuditEntry` and `versionConflict` get the reason |
| `CAT/drizzle/` | 5.4 |
| `GW` | Three routes in `CATALOG_ADMIN_ROUTES` |
| `apps/admin-panel` | Route, page, card, form, fifth link in `city-page.tsx`, `toPanelPath` in `paths.ts`, API calls, stories for the states of 4.2. `ConfirmDialog` gets its texts as parameters; the category page behaves as before |
| `packages/i18n`, `docs/help` | 4.3, 5.8 |

**Code of an added reason.** `CS` puts the code into `complaint.rejected.v1`, which allows only `^[A-Z0-9_]{1,64}$`; `NS` sends an invalid event to the dead-letter queue, so no rejection email would leave and nobody would see an error. An added reason therefore gets `ADDED_` followed by a random UUID in upper case with `_` instead of `-` (42 characters). The `added-<uuid>` form of categories must not be used. The initial codes do not change.

**Check in the database: yes.** `rejection_reason` gets `CHECK (code ~ '^[A-Z0-9_]{1,64}$')`. It is one line in a migration that changes the table anyway, every existing writer already meets it (initial codes, the new codes, the synchronisation of the previous version), and it turns a silent loss of emails into a refused write for any later writer or manual SQL. It closes the note "no database check until step 8". Its one cost: the migration stops if a database holds a hand-written code of another form; such a reason already sends no emails and must be corrected first.

### 5.2. API and contracts

Staff session, platform admin, `Cache-Control: no-store`; writes also need the allowed `Origin` and `x-msrp-csrf: 1`.

| Method and path | Body or query | Success |
|---|---|---|
| `GET /admin/cities/{cityId}/rejection-reasons` | `cursor`, `limit` | 200 `AdminRejectionReasonPage`: every reason, disabled ones included, in order |
| `POST /admin/cities/{cityId}/rejection-reasons` | `AddRejectionReason` | 201 `AdminRejectionReason` |
| `PUT /admin/rejection-reasons/{id}` | `ChangeRejectionReason` | 200 `AdminRejectionReason` |

| Schema | Fields, all required, no others |
|---|---|
| `AdminRejectionReason` | `id` (UUID), `name` (`LocalizedText`), `enabled` (boolean), `version` (integer, at least 1). No code |
| `AdminRejectionReasonPage` | `items`, `nextCursor` |
| `AddRejectionReason` | `name` |
| `ChangeRejectionReason` | `version` (the version that the admin saw), `name`, `enabled` |

The public `GET /cities/{id}/rejection-reasons` and its schema `RejectionReason` stay `{code, name}` of the enabled reasons.

**Order of checks.**

- `GET`: session, role, ID and page query, city, cursor.
- `POST`: origin and CSRF, session, role, ID, shape and texts (all field errors together), city, duplicate name, write.
- `PUT`: origin and CSRF, session, role, ID, shape and texts (all together), existence of the reason in a published city, `version`, duplicate name, last enabled reason; then a request that changes nothing answers 200 without writing; otherwise write.

| Status, code | When | `errors` |
|---|---|---|
| 400 `VALIDATION_FAILED` | Wrong ID, shape, `version`, `enabled`, text, cursor or limit; unknown field | `name.uk`, `name.en` with `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `INVALID`; `name`, `version`, `enabled` with `REQUIRED` or `INVALID`. An unknown field gives no `errors` |
| 401 `UNAUTHENTICATED` | No staff session or assertion, wrong service credential | |
| 403 `FORBIDDEN` | Staff, not platform admin | |
| 403 `CSRF_REJECTED` | Write without allowed origin or header | |
| 404 `NOT_FOUND` | Unknown or unpublished city; unknown reason, or one of an unpublished city | |
| 409 `VERSION_CONFLICT` | Stale `version`, also when the content equals the stored one | |
| 409 `CONFLICT` | Duplicate name | `name.uk` and/or `name.en`, `REUSED` |
| 409 `CONFLICT` | Disabling the last enabled reason | `enabled`, `INVALID` |
| 502 `UPSTREAM_UNAVAILABLE` | The gateway got no usable answer | |
| 503 `SERVICE_UNAVAILABLE` | City not read yet, or the database fails | |

No new problem code or field reason. **Compatibility:** additions only; `api.yaml` gets version 0.12.0; `RejectionReasons`, `SubmissionRules` and events are unchanged. **Contract tests:** new interactions `admin-panel` to `api-gateway` and `api-gateway` to `catalog-service`, verified by the providers. No provider state may leave a city without an enabled reason, which the pact of `complaint-service` expects.

### 5.3. Writing, concurrency, audit

- Every write is one transaction in the admin pool with `inCity`: city `FOR UPDATE`, `transaction_timeout` 3 s, no HTTP call. Version, duplicate name and "last enabled" are read and checked **inside** this lock, over all reasons of the city, not one page. So two additions of one name, or two admins who disable the last two reasons at once, cannot both succeed: the second gets 409.
- Every saved change raises `version` by one.
- `catalog_audit_log`: `entity_type` `REJECTION_REASON`, `entity_id` the ID of the reason, `city_id`, `actor_id` the staff account, `action` `created`, `updated`, `disabled` or `enabled` (a change of `enabled` together with the name is `disabled` or `enabled`), `old_value` and `new_value` `{name, enabled}` (no old value for `created`), `created_at` from `Clock`. One row for each saved change, in the same transaction. Refused and unchanged requests write nothing. No screen (stage 3).
- Logs hold IDs and error kinds only.

### 5.4. Migration, deployment, rollback

`CAT/drizzle/0004_rejection_reason_admin.sql`, with a journal `when` later than 1798293600000. It only adds:

1. `rejection_reason.id uuid NOT NULL DEFAULT gen_random_uuid()`, unique. The primary key `(city_id, code)` stays. Existing rows get IDs. **The default is required:** the synchronisation of this and of the previous version inserts reasons without an ID.
2. `rejection_reason.version integer NOT NULL DEFAULT 1`.
3. The check of the code (5.1).
4. `catalog_audit_log_entity_type_check` replaced by one that also allows `REJECTION_REASON`.

No complaint is migrated: existing rejected complaints keep their stored copy, and no code or name of an existing reason changes.

**Order of deployment:** migration, `catalog-service`, `api-gateway`, panel. **Rollback:** deploy the previous versions and stop serving the panel; no database change. The previous version's public list, `submission-rules` and synchronisation work on the new table; added, renamed and disabled reasons stay in effect, and nobody can change them.

### 5.5. Existing tests that must change

No assertion is removed or loosened.

| File | Why |
|---|---|
| `CAT/test/integration/upgrade-rows.spec.ts` (all three tests) | Each runs every later migration again: it must first drop `rejection_reason.id`, `version` and the code check, or `0004` fails |
| `tests/api/src/gateway-bypass.spec.ts` | Three new admin operations: 16 instead of 13 |
| `tests/api/src/permissions/matrix.ts`, `permissions.spec.ts` | Three operations, platform admin only; their own criterion label `stage1-admin-reasons AC-01` |
| `tests/api/playwright.config.ts` | The new API file changes the catalog: it runs in `catalog-sync`, with a city of its own, never City A |
| `apps/admin-panel/src/settings.stories.tsx` and other stories that list the city links; `session.spec.ts`; API and contract tests of the panel | Fifth link, new address, new calls |
| `CAT/test/contract/provider.spec.ts`, `GW` contract stubs | New interactions and states |
| `packages/i18n/src/complaint-texts.spec.ts` | A new entry for 4.3; `admin.reasons` is left out of the 8a-1 entry |
| `scripts/help.spec.mjs` | New test for the new article |

Unchanged and useful as guards: `rejection-reasons.spec.ts`, `submission-rules.spec.ts`, `initial-data.spec.ts` of `CAT`, the `reject` tests of `CS`, `catalog.spec.ts`. `test-strategist` owns the full list.

**Needed new proofs** (they stay green today without them): a rejection with an **added** reason that reaches both emails; the synchronisation after a rename and an addition; the insert of the previous version without `id` and `version`; two simultaneous disablings.

### 5.6. ARCHITECTURE.md

| Where | Change |
|---|---|
| Data of `catalog-service`: `rejection_reason` | `id`, `version`; `code` with its format and the database check; codes of added reasons |
| `catalog_audit_log` | `entity_type` also `REJECTION_REASON` |
| The paragraph on the platform admin | Also adds, renames, disables and enables rejection reasons; one stays enabled; none is deleted |
| "Admin panel" introduction and table | The three operations of 5.2 |
| "Later slices and stages" | "rejection reasons" leaves the list |
| Codes, `VERSION_CONFLICT` | Also a rejection reason |

### 5.7. Other documents

`SLICES.md` status at acceptance. `PROJECT-SPECIFICATION.md` by `ba-spec-update` after acceptance: the statements "no screen manages them", "cannot be changed", "ADM-08 is met only in part" (as far as reasons go) and "no database check until step 8"; the summary of `catalog-service` (public read of reasons); and the stale statement that a follower of a rejected complaint "sees that it does not exist" (the follower sees status, category, dates and reason).

### 5.8. Help

**New:** `docs/help/uk/rejection-reasons.md` ("Причини відхилення звернень") and `docs/help/en/rejection-reasons.md` ("Rejection reasons"), `slug: rejection-reasons`, `roles: [PLATFORM_ADMIN]`, the same content, with these headings:

| `en` | `uk` | Content |
|---|---|---|
| Add a reason | Додайте причину | Where the page is; only published cities; names in both languages, 2 to 80 characters, unique, disabled ones included; enabled at once and last; the order cannot be changed |
| Rename a reason | Перейменуйте причину | Only to correct wording; a new reason for a new meaning; applies to later rejections, also with a form already open; earlier complaints and emails keep the old name; nobody is notified |
| Disable and enable a reason | Вимкніть або увімкніть причину | No deletion; an open form is told to choose another one, a rejection sent at that very moment may still pass; old complaints keep it; at least one stays enabled |

Also: residents see the name, so no internal information; a solved problem is closed with evidence and not rejected, so no reason such as "Fixed"; a change by another administrator saves nothing; every change is in an audit log that cannot be edited. The optional reason for refusing a staff access request is a different thing and is not managed here. Other help articles do not change.

### 5.9. Decided by this specification, beyond the reconciliation

To be confirmed with the approval: the exact texts of 4.3; the address, the link "Rejection reasons" as the fifth one; the button "Edit" for renaming; "Disable" offered also on the last enabled reason and refused by the server in the dialog; the API of 5.2, with no code in the admin answer; the `errors` of the last-enabled refusal (`enabled`, `INVALID`); the form of the code and the database check (5.1); invisible characters removed as for category names; the audit fields; the name of the help file.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin on all three operations; the public list gains no field | AC-01 |
| Data integrity | A city always keeps an enabled reason through the API; no complaint changes; a change and its audit row are saved together or not at all | AC-07, AC-05, AC-10 |
| Reliability (events) | Every reason that can be chosen yields a valid `complaint.rejected.v1` | AC-03, AC-09 |
| Compatibility | Upgrade and rollback without loss and without a manual database step | AC-09 |
| Accessibility (NFR-02, NFR-03) | From 360 px without horizontal scrolling; WCAG 2.2 AA; everything by keyboard; no axe A or AA violation | AC-NFR-01 |
| Languages (NFR-01) | Every new text in `uk` and `en` | AC-NFR-01 |
| Audit (ADM-10) | One permanent record for each saved change | AC-10 |

No separate response-time target (NFR-04 applies as to every read).

## 7. Open items

No business question is open. These are limits found in the analysis; none blocks a criterion.

| ID | Item | Proposal |
|---|---|---|
| OI-1 | In an open rejection form, a chosen reason that has left the re-read list is shown as "Choose a reason" while the form still holds it. Sending is refused with `reasonGone`; if the reason is enabled again first, it is used although nothing looks selected (like B-08 of 8a-1) | Accept; `reviews/backlog.stage1-admin-reasons.md`. The staff portal stays unchanged |
| OI-2 | The categories, departments and routes pages keep the message of an earlier success while the next attempt runs or fails in its dialog; only the settings page removes it. The new page removes it (4.2), so the four list pages differ | Accept here; backlog item to align the three older pages |
| OI-3 | A web address in a reason name may become a link in the email, as for categories (B-10 of 8a-1). Only the platform admin writes names | Accept; backlog |

## 8. As built

Accepted by the human on 2026-12-26 after two code review rounds. The acceptance testing (two testers, accessibility pass) had not been run. No criterion was changed. Migration `0004_rejection_reason_admin.sql` must run before the new version; it stops if a reason that somebody added by hand has a code outside `[A-Z0-9_]`, 1 to 64 characters.

- The name form and the confirmation dialog of the panel are now shared: `screens/name-form.tsx` (departments and reasons) and `screens/confirm-dialog.tsx` (texts as parameters).
- Found in the review: an "Enable" that ended closed a dialog opened meanwhile, with the typed text. Corrected for this page; the categories page still does it (backlog B-04).
- Nothing technical stops an admin from adding a reason such as "Solved". The page and the help advise against it.
- Accepted with open remarks: `reviews/backlog.stage1-admin-reasons.md`.
- Tests per criterion: `traceability.md`.
