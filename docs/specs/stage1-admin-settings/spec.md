# Specification: stage1-admin-settings (slice 8b-1)

Stage 1, step 8: the platform admin sees and changes the numeric settings of a city. Base: commit `b86b514`. Sources: `reviews/reconcile.stage1-admin-settings.md` (it wins over both analyses), both BA reports, `risk.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `app.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). "8a-1 spec" is [the specification of the categories](../stage1-admin-categories/spec.md), "8a-3 spec" [that of the routes](../stage1-admin-routes/spec.md); their rules apply here where this file says so.

`CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `MS` is `services/media-service`, `GW` is `services/api-gateway`. Statements about the code come from reading it; nothing was run.

A **setting** is one of seven whole numbers of a city (table `setting`, stored in hours, counts and bytes). 1 day is 24 hours, 1 MB is 1,048,576 bytes.

**Status of the decisions.** The human answered Q-1 (the split) at Gate 1 and Q-2 to Q-5 (D-02 to D-05) with the approval of the criteria on 2026-12-26.

## 1. Goal and user value

The platform admin of a city changes, without a developer, how long executors have, how long an author can reopen, and how many complaints and files of what size are accepted, can see whom each change affects, and cannot by a slip stop submission or closing in the city.

## 2. Scope

**In scope:** ADM-08 for the numeric settings and SLA-05: see and change the seven values; allowed ranges; the audit record; a "Settings" page in `apps/admin-panel`; a help article. One service changes (`CAT`); `GW` only gets routes.

**Already built, only proved again** (no product change):

| What | Where |
|---|---|
| Seven values for each city, given once with the initial data and never overwritten by the synchronisation | `CAT/src/domain/initial-data.ts`, `infrastructure/postgres-catalog-writer.ts` |
| Every reader reads the database for each request, no cache | `CAT/src/infrastructure/postgres-catalog-reader.ts` |
| Deadline at submission and reopening; end of the window at closing; daily limit; file counts at submission and closing | `CS/src/domain/submit.ts`, `transitions.ts`, `media-rules.ts` |
| File size at the request for an upload, stored with the file | `MS/src/application/uploads.ts` |
| Both forms show the limits of the city; no interface text, email or help article names one of the seven values as a fixed number | `packages/ui/src/complaints/files-field.tsx` |
| STF-06: blocking staff, in the staff portal | criteria stage1-sign-in AC-54 to AC-56 and stage1-queue AC-38 to AC-44, AC-47 |

**Out of scope:** rejection reasons (8b-2); the overdue threshold (stage 2, with ANL-04 and NOT-04); email templates; a screen for the history of changes (stage 3); a staff page in the admin panel (ADM-09); the fix of the wrong file named in an open form (Q-4, a separate fix later); a confirmation before saving; recalculation of existing complaints; a change of conversion, scanner, upload permission or file places. No change of `CS`, `MS`, `ID`, `apps/citizen-web`, `apps/service-portal` or `packages/ui`.

## 3. Decisions

| ID | Source | Status | Decision |
|---|---|---|---|
| D-01 | Q-1 | Human, 2026-12-26 | 8b is split: 8b-1 is the numeric settings, 8b-2 the rejection reasons (stage 1). STF-06 is traced as built. The overdue threshold belongs to stage 2 |
| D-02 | Q-2 | Human, 2026-12-26 (approval of the criteria) | Ranges of 4.2; zero is never allowed |
| D-03 | Q-3 | Human, 2026-12-26 (the same) | A fixed sentence at each group says whom a change affects, evidence of staff included; no confirmation before saving |
| D-04 | Q-4 | Human, 2026-12-26 (the same) | The wrong file named in a form that was open while a count was lowered is fixed separately after this slice |
| D-05 | Q-5 | Human, 2026-12-26 (the same) | Requirement wording of 3.2 |
| D-06 | default | Used | Platform admin only, published cities only; others as in 8a. No new public read; the public limits stay as they are |
| D-07 | default | Used | A page `/cities/{cityId}/settings` for each city, linked with "Categories", "Departments" and "Routes", opened again after sign-in |
| D-08 | default | Used | One form with all seven values and one "Save"; all are saved or none; each wrong value is reported at its field with the range, and the other fields keep what was typed |
| D-09 | default | Used | Whole days and whole MB on the page, and only those are accepted by the server |
| D-10 | default | Used | A save names the values that the admin saw; if any of the seven differs by now, it is refused, nothing is overwritten and the current values are shown |
| D-11 | default | Used | Saving without a change succeeds and records nothing. Each saved change is recorded with who, when, city, and old and new value of each changed setting |
| D-12 | default (business analysis D-6) | Used, see OI-2 | A stored value outside the range or not a whole day or MB is shown exactly and stays until the admin changes that field |
| D-13 | default | Used | Existing complaints are never recalculated; residents get no message about a changed setting |
| D-14 | default | Used | A city that is switched off cannot be changed; its staff keep closing complaints with the stored values |
| D-15 | default | Used | Texts in `uk` and `en`; a new help article "Settings" in both |
| D-16 | default | Used | The ranges are checked by the admin write only, not by the database: accepted tests set other values by SQL |
| D-17 | both analyses | Agreed | A new value takes effect as the code works now (4.3) |
| D-18 | default | Used | The test plan covers a photo and a video near the new upper limits; API tests change settings only of a city of their own |

### 3.1. What changes with another answer to Q-2 to Q-5

| Other answer | What would change |
|---|---|
| Q-2, other bounds (for example photo up to 256 MB) | The table of 4.2, the constant of 5.1, the Q-5 text, help; AC-03, AC-04, AC-NFR-02 |
| Q-2 B, 0 videos allowed | Lowest number of videos 0; a second hint in both forms (`packages/ui`, `citizen-web`, `service-portal`); video evidence is then refused; AC-04, AC-07 and a new criterion |
| Q-2 C, also 0 complaints a day | Lowest daily limit 0; a new message for a closed city instead of "You can submit the next one from"; AC-04, AC-07 |
| Q-3 B, confirmation with old and new values | A dialog before the save, new texts; AC-03, AC-09, AC-NFR-01 |
| Q-4 B, fix in this slice | Both forms read the limits again after a refusal for too many files; `packages/ui`, `citizen-web`, `service-portal` join the slice; a new criterion |
| Q-4 C, backlog only | Only the "Out of scope" line of section 2 and OI-5 |
| Q-5, other wording | 3.2 only |

### 3.2. Requirement wording (Q-5)

Approved on 2026-12-26 and written to `REQUIREMENTS.md`.

| ID | New text |
|---|---|
| ADM-08 | Portal settings, set for each city: resolution deadline, reopening window, overdue threshold, file and complaint limits, rejection reasons, email templates. The resolution deadline is 1 to 365 days and the reopening window 1 to 90 days, in whole days. A resident can be allowed 1 to 100 complaints a day. A complaint, and the evidence of a closing, can be allowed 1 to 20 photos and 1 to 5 videos; a photo can be allowed 1 to 50 MB and a video 1 to 256 MB, in whole MB. The overdue threshold is set as in ANL-04 (stage 2). |
| SLA-01 | The resolution deadline is initially 14 days (14 × 24 hours) after submission. |
| LIF-09 | First sentence: The author can reopen a closed complaint by giving a reason, within the reopening window after closing, initially 7 days (7 × 24 hours) (A6). The rest is unchanged. |
| CMP-03 | First sentence: Limits, initially: up to 5 photos of 10 MB each and 1 video of up to 100 MB (1 MB = 1,048,576 bytes). The rest is unchanged. |
| CMP-10 | First sentence: A resident can submit a limited number of complaints per calendar day in each city, initially 10; the day follows the city's time zone. The rest is unchanged. |

The split of 8b is already written in `SLICES.md`.

## 4. Functional behavior

### 4.1. Who may use what

As 8a-1 spec 4.1, for the two operations of 5.2 and the new page: guest and resident 401, executor, controller and portal admin 403 and "No access", platform admin allowed. Sign-in, sessions and expiry are unchanged. After sign-in the panel also opens a requested `/cities/{cityId}/settings`. The public `/cities/{cityId}/settings` stays 404.

### 4.2. Settings and ranges

| Group | Setting (API field, stored key) | Unit on the page | Initial | Allowed | Allowed in stored units |
|---|---|---|---|---|---|
| Times | `resolutionHours`, `resolution_hours` | days | 14 | 1 to 365 | 24 to 8760, multiple of 24 |
| Times | `reopenWindowHours`, `reopen_window_hours` | days | 7 | 1 to 90 | 24 to 2160, multiple of 24 |
| Complaints | `complaintsPerDay`, `complaints_per_day` | count | 10 | 1 to 100 | the same |
| Files | `maxPhotos`, `max_photos` | count | 5 | 1 to 20 | the same |
| Files | `maxPhotoBytes`, `max_photo_bytes` | MB | 10 | 1 to 50 | 1,048,576 to 52,428,800, multiple of 1,048,576 |
| Files | `maxVideos`, `max_videos` | count | 1 | 1 to 5 | the same |
| Files | `maxVideoBytes`, `max_video_bytes` | MB | 100 | 1 to 256 | 1,048,576 to 268,435,456, multiple of 1,048,576 |

**Which values are checked.** A wanted value that equals the stored one is accepted whatever it is (D-12). A value that differs must be in the range and a whole day or MB. There is no rule across two fields: 20 photos and 5 videos stay below the 30 files of one request.

**Stored values that do not fit** (only possible by SQL):

| Stored | Page | Save of other fields |
|---|---|---|
| A whole number of days, MB or a count outside the range (also 0) | The number in the field, the range hint below it | Accepted; this value stays |
| Not a whole number of days or MB | The field is empty, with the hint "Odd value" of 4.4 that names the exact hours or bytes. Empty means unchanged | Accepted; this value stays exactly |
| A row is missing | The page shows the general error; API 503 | Not possible; only a developer can repair it |

The readers keep using a stored value as today; a size above 256 MB is still cut to 256 MB by the public limits and by `MS`.

**Saving the same values** succeeds, changes nothing and records nothing, also for `updated_by` and `updated_at`.

### 4.3. When a new value takes effect (D-17, from the code)

| Setting | New value applies to | Does not change |
|---|---|---|
| Resolution deadline | Complaints submitted or reopened afterwards (`dueAt`) | Deadlines and priority of all other complaints, also transferred ones |
| Reopening window | Complaints closed afterwards (`reopenUntil`) | The stored end of complaints already closed |
| Complaints per day | The next submission; those already saved today count | Saved complaints. Lowered to today's count or below: refused until midnight of the city. Raised: allowed at once |
| Number of files | The next submission and the next closing, also with files uploaded earlier | Files of submitted complaints and existing evidence |
| Size of a file | The next request for an upload, of residents and staff | Uploads already permitted and files already uploaded: they can be completed and sent |

- **Exception:** a complaint closed before slice 6b has no stored end of the window and follows the present setting, in both directions. No migration.
- A request that was under way at the moment of the save may still use the old value, up to about 5 seconds, as for routes.
- A repeat of a submission that is already saved returns the saved complaint, whatever the limits are now.
- A refusal for a count or a daily limit saves nothing and loses no file.
- A form that stays open may show the old numbers. After a lowered count it may name a file of the wrong kind (D-04); the server decides correctly.

### 4.4. Screens, states and texts

Header, language and session as 8a-1 spec 4.3. All four pages of a city show "All cities" and the links "Categories", "Departments", "Routes", "Settings"; the current one is marked as the current page.

**The page**: title with the city, the links, one form with three groups in this order: Times (deadline, window), Complaints (daily limit), Files (photos, photo size, videos, video size). Each group has a heading, its fixed sentence, then its fields; the sentence belongs to the group for a screen reader. Each field has a label with the unit and the range hint. One "Save" below. No confirmation.

| State | What happens |
|---|---|
| Loading | "Loading" |
| Reading fails | The error with "Try again" |
| Unknown or unpublished city, also when found out by a save | The page of the unknown city, with "All cities" |
| Saving | "Save" is pending; a second press sends nothing |
| Saved, with or without a change | The message "Saved"; the values are read again and fill the form; focus on the screen heading |
| 409 | The message "Changed meanwhile"; the current values fill the form, what was typed is dropped; focus on the screen heading |
| A wrong value, found by the page or returned by the server | The text at each wrong field, focus on the first of them; all fields keep what was typed; nothing is stored |
| The pressed button is gone: the reading after a save fails, the city is found unknown, "Try again" succeeds | Focus on the screen heading |
| Another failure (network, 502, 503, lost session) | The general problem text above the form, everything typed kept; the focused button stays in the window |

**The page checks first**, with the rule of 4.2: a field must hold digits only (spaces around them ignored, leading zeros allowed). `7,5`, `7.5`, `-1`, `abc` get "Out of range", an empty field "Required"; nothing is sent. The server checks again and is the authority.

**What the admin saw** (`seen`) is fixed when the values fill the form. A background reading (for example on return to the window) replaces neither the typed values nor `seen`.

Texts go to `packages/i18n`, `admin.settings`, both languages together; rows marked "Reused" use existing keys. `{{city}}` is in the current language; `{{min}}`, `{{max}}`, `{{hours}}`, `{{bytes}}` are plain digits.

| Use | `uk` | `en` |
|---|---|---|
| Link to the page | Налаштування | Settings |
| Screen title | Налаштування: {{city}} | Settings: {{city}} |
| Group: times | Строки | Times |
| Group: complaints | Звернення | Complaints |
| Group: files | Фото й відео | Photos and video |
| Sentence: times | Доба — це 24 години. Новий строк виконання діє для звернень, поданих або повторно відкритих після збереження; строки решти звернень не змінюються. Новий строк повторного відкриття діє для звернень, закритих після збереження; дата, яку автор уже бачить, не зміниться. | A day is 24 hours. A new resolution deadline applies to complaints submitted or reopened after saving; the deadlines of all other complaints stay. A new reopening window applies to complaints closed after saving; a date that an author already sees does not move. |
| Sentence: complaints | Нове обмеження діє з наступного подання й враховує звернення, вже подані сьогодні. Подані звернення залишаються. | A new limit applies from the next submission and counts the complaints already submitted today. Submitted complaints stay. |
| Sentence: files | Обмеження діють і для мешканців, і для доказів виконавців. Кількість перевіряється під час наступного подання звернення або закриття, також для вже завантажених файлів. Розмір перевіряється на початку нового завантаження: уже дозволені та завантажені файли залишаються придатними. У вже відкритій формі можуть ще бути попередні числа. 1 МБ — це 1 048 576 байтів. | The limits apply to residents and to the evidence of executors. The number of files is checked at the next submission or closing, also for files already uploaded. The size is checked when a new upload starts: files already permitted or uploaded stay usable. A form that is already open may still show the old numbers. 1 MB is 1,048,576 bytes. |
| Field: deadline | Строк виконання, днів | Resolution deadline, days |
| Field: window | Строк повторного відкриття, днів | Reopening window, days |
| Field: daily limit | Звернень від одного мешканця на день | Complaints per resident per day |
| Field: photos | Найбільша кількість фото | Most photos |
| Field: photo size | Найбільший розмір фото, МБ | Largest photo, MB |
| Field: videos | Найбільша кількість відео | Most videos |
| Field: video size | Найбільший розмір відео, МБ | Largest video, MB |
| Range hint | Від {{min}} до {{max}}. | From {{min}} to {{max}}. |
| Out of range (at the field) | Введіть ціле число від {{min}} до {{max}}. | Enter a whole number from {{min}} to {{max}}. |
| Odd value: days | Зараз збережено {{hours}} год, це не ціла кількість днів. Значення залишиться, доки ви не введете нове. | Stored now: {{hours}} hours, not a whole number of days. It stays until you enter a new value. |
| Odd value: size | Зараз збережено {{bytes}} байтів, це не ціла кількість МБ. Значення залишиться, доки ви не введете нове. | Stored now: {{bytes}} bytes, not a whole number of MB. It stays until you enter a new value. |
| Saved | Налаштування збережено: {{city}}. | Settings saved: {{city}}. |
| Changed meanwhile | Налаштування тим часом змінили. Цього разу нічого не збережено. Перевірте поточні значення. | The settings have changed in the meantime. Nothing was saved this time. Check the current values. |
| Reused: `admin.save` | Зберегти | Save |
| Reused: `fieldError.REQUIRED` | Заповніть це поле. | Fill in this field. |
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

### 4.5. Changed texts

No existing interface text or help sentence is replaced.

## 5. Technical design

### 5.1. Modules and boundaries

No new service, database, dependency, event or runtime call. Only `CAT` writes settings; `CS` and `MS` read them through the existing internal calls, whose contracts do not change.

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2, and one constant with the ranges and units of 4.2, read by `CAT` and the panel |
| `CAT/src/domain/` | Which fields changed, which of them are wrong (pure) |
| `CAT/src/application/`, `infrastructure/`, `api/` | Own settings files (use case, store, controller, request reading), sharing `inCity`, `writeAudit`, the caller guard |
| `CAT/drizzle/` | 5.3 |
| `GW` | `GET` and `PUT /admin/cities/:cityId/settings` in `CATALOG_ADMIN_ROUTES` |
| `apps/admin-panel` | Route, page, form, fourth link in `city-page.tsx`, `toPanelPath` in `paths.ts`, API calls, stories for the states of 4.4 |
| `packages/i18n`, `docs/help` | 4.4, 5.7 |

The ranges are fixed product rules (D-02), not the settings of invariant 9. The page uses the existing `TextField` with `inputMode="numeric"`.

**Writing.** One transaction in the admin pool: city `FOR UPDATE`, `transaction_timeout` 3 s, no HTTP call. It reads the seven rows, compares, updates only the changed rows (`value`, `updated_by`, `updated_at` from `Clock`) and writes the audit row. The lock makes changes of one city happen one after another.

**Reading.** `GET` reads the seven values in one statement and returns them as stored, without the cut to 256 MB.

### 5.2. API and contracts

Staff session, platform admin, `no-store`; the write also needs origin and `x-msrp-csrf`.

| Method and path | Body | Success |
|---|---|---|
| `GET /admin/cities/{cityId}/settings` | none | 200 `CitySettings` |
| `PUT /admin/cities/{cityId}/settings` | `ChangeCitySettings` | 200 `CitySettings`, as it is now |

| Schema | Fields, all required, no others |
|---|---|
| `CitySettings` | `resolutionHours`, `reopenWindowHours`, `complaintsPerDay`, `maxPhotos`, `maxPhotoBytes`, `maxVideos`, `maxVideoBytes`: integers from 0 to 2,147,483,647, in stored units |
| `ChangeCitySettings` | `seen: CitySettings`, `wanted: CitySettings` |

**Order of checks** for `PUT`: origin and CSRF, session, role, shape of the request (all shape errors together), existence of the published city, all seven rows present, `seen` against the stored values (any difference: 409), `wanted` equal to the stored values (200, nothing written), ranges of the changed fields (all errors together), write. `GET`: session, role, ID, city, rows.

| Status, code | `GET` | `PUT` | `errors` |
|---|---|---|---|
| 400 `VALIDATION_FAILED` | city ID | ID, shape, unknown field, range | `seen`, `wanted`, `seen.<field>`, `wanted.<field>`: `REQUIRED` (absent), `INVALID` (not an object; not an integer in the bounds above; for a changed `wanted.<field>`, outside 4.2). An unknown field gives no `errors` |
| 401 `UNAUTHENTICATED`; 403 `FORBIDDEN` | yes | yes | |
| 403 `CSRF_REJECTED` | no | yes | |
| 404 `NOT_FOUND` | unknown or unpublished city | the same | |
| 409 `VERSION_CONFLICT` | no | `seen` differs | |
| 502 `UPSTREAM_UNAVAILABLE`; 503 `SERVICE_UNAVAILABLE` (city not read, missing row, database fails) | yes | yes | |

No new problem code or field reason. **Compatibility:** only additions; `api.yaml` gets version 0.11.0; `CityLimits`, `FileLimits`, `SubmissionRules` and events are unchanged. **Contract tests:** new interactions `admin-panel` to `api-gateway` and `api-gateway` to `catalog-service`, verified by the providers.

A settings row has no version: a value changed and changed back between reading and saving is not noticed.

### 5.3. Audit and migration

`catalog_audit_log`: `entity_type` `SETTINGS`, `entity_id` and `city_id` the city, `action` `changed`, `actor_id` the staff account, `old_value` and `new_value` objects with the API field names of the changed settings only, in stored units. One row for each saved change, in the same transaction. Refused and unchanged requests write nothing.

Migration `0003_settings_admin.sql` (with its journal entry): replace `catalog_audit_log_entity_type_check` by one that also allows `SETTINGS`. No row is written, changed or deleted; `setting` is unchanged.

**Order of deployment:** migration, `catalog-service`, `api-gateway`, panel. Without the migration every save fails. **Rollback:** the previous version runs with the wider check; changed values stay and work; nobody can change them; the migration is not reverted.

### 5.4. Existing tests that must change

No assertion is removed or loosened.

| File | Why |
|---|---|
| `packages/i18n/src/complaint-texts.spec.ts` | A new entry for 4.4 (`admin.settings` and the reused keys); `admin.settings` is left out of the 8a-1 entry |
| `tests/api/src/permissions/matrix.ts` and its titles | Two operations, platform admin only |
| `tests/api/src/gateway-bypass.spec.ts` | 13 admin operations instead of 11 |
| `tests/api/playwright.config.ts` | The new file changes the catalog: it runs in `catalog-sync`, with `ownCity()`, never a seeded city |
| `GW` contract stubs, `CAT/test/contract/provider.spec.ts`, panel consumer test, panel `session.spec.ts` | New interactions and address |
| `scripts/help.spec.mjs`, panel stories that list the city links | New article, fourth link |

`catalog.spec.ts` (public 404) stays as it is. `test-strategist` owns the full list.

### 5.5. Test notes (D-18)

A photo near 50 MB and near 100 megapixels, and a 300 s 4K video near 256 MB, have never been run through scan and conversion (`risk.md` R-2): AC-NFR-02. API tests and testers that change settings restore them or use a city that nobody else reads (`risk.md` R-9).

### 5.6. ARCHITECTURE.md

| Where | Change |
|---|---|
| 175 `setting` | Seven values for each city in hours, counts and bytes; changed by a platform admin, who sets `updated_by`; the ranges are checked by the admin write, not by the database |
| 177 `catalog_audit_log` | `entity_type` also `SETTINGS`, with the city as `entity_id` |
| 182 | "categories, departments and routes" becomes "categories, departments, routes and settings"; one row for each saved change of settings, with the changed values only |
| "Admin panel" introduction and table | "Categories, departments, routes and settings"; the two operations of 5.2 |
| "Later slices and stages" | `/admin/settings` leaves the list; rejection reasons are still to come |
| General rules, versions | Add: a change of settings has no `version`; it names the values that the admin saw and gets `409` when any of them differs by now |
| Codes, `VERSION_CONFLICT` | "The complaint, category, department, route or settings have already been changed" |

`SLICES.md` status at acceptance. `PROJECT-SPECIFICATION.md` by `ba-spec-update` afterwards; it must also correct that 3.1 and 3.4 still say that nothing reopens.

### 5.7. Help

**New:** `docs/help/uk/settings.md` ("Налаштування міста") and `docs/help/en/settings.md` ("Settings of a city"), `slug: settings`, `roles: [PLATFORM_ADMIN]`, with the same content:

1. Where the page is; only published cities.
2. The seven settings with unit, range and initial value (table of 4.2); 1 day is 24 hours, 1 MB is 1,048,576 bytes.
3. Change and save: one "Save" for all; a wrong value stores nothing; there is no confirmation, so read the values before saving.
4. Whom a change affects (table of 4.3), with the exception: a complaint closed before the reopening feature has no stored end and follows the present window.
5. A shorter deadline: a newer complaint can become a priority before an older one.
6. File limits also apply to evidence: an executor with more files attached than the new number must remove some. An open form may show old numbers and name the wrong file: open it again.
7. Choosing sizes: a photo limit of a few MB or less refuses many phone photos; an upload must finish in 15 minutes, so 256 MB needs about 2.4 Mbit/s without a break; higher video limits make processing slower and storage larger.
8. Another admin changed the settings: nothing is saved; check and repeat.
9. A stored value that does not fit is kept until it is changed.
10. Every change is recorded in an audit log that cannot be edited.

The other articles name none of these numbers and do not change.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin on both operations | AC-01 |
| Data integrity | No value outside 4.2 is written through the API; the changed values and the audit row are saved together or not at all; an unchanged value is never rewritten; nothing is overwritten unseen | AC-02, AC-04, AC-09, AC-10 |
| Capacity at the maxima | A 50 MB photo and a 256 MB video within the fixed rules become `READY`; 20 photos and 5 videos can be submitted | AC-NFR-02 |
| Accessibility (NFR-02, NFR-03) | From 360 px without horizontal scrolling; WCAG 2.2 AA; everything by keyboard; no axe A or AA violation | AC-NFR-01 |
| Languages (NFR-01) | Every new text in `uk` and `en` | AC-NFR-01 |
| Audit (ADM-10) | One permanent record for each saved change | AC-10 |

No separate response-time target: one small read and write (NFR-04 applies as to every read).

## 7. Open items

All accepted by the human on 2026-12-26 with the approval.

| ID | Item | Proposal |
|---|---|---|
| OI-1 | Q-2 to Q-5 are not confirmed (D-02 to D-05). AC-03, AC-04 and AC-NFR-02 carry the ranges, AC-02 the sentences | Confirm with the approval, or give other answers (3.1) before it |
| OI-2 | The inputs disagree on a stored value that does not fit: the business analysis keeps it until that field is changed, the technical analysis (section 8) asks for a valid value at saving | Keep it (D-12, AC-02): a save of one field is not blocked by another. A harmful value set by SQL then stays until somebody changes it |
| OI-3 | The upper sizes were tried on 2026-12-26 with the real scanner, converter and limits (one local computer, a copy of the repository): 100-megapixel photos (JPEG 50 MB, progressive JPEG 39 MB, PNG 46 MB) were `READY` in 4 s at most with 718 MB of 1 GB; 4K videos of 299 s and 256 MB in 140 s (H.264, 30 frames) and 362 s (HEVC, HDR, 60 frames) of 1,200 s, with 906 and 1,425 MB of 2 GB. The JPEG had 11% and the videos 10% and 6% added bytes. Not tried: 25 files in one complaint, HEIC at 50 MB, a slower server. AC-NFR-02 is still to be shown with values set through the page | Keep the maxima. If AC-NFR-02 fails, lower the maximum and approve the criteria again |
| OI-4 | At the maxima an account has only 5 spare places of 30 unattached files (a failed or removed file keeps its place for a while), queued uploads may outlast their 15 minutes, and one resident at all limits can send 500 videos a day, while one converter handles about 240 of the slowest kind measured (`risk.md` R-5, R-6) | Accept as a known limit; backlog; the help advises care |
| OI-5 | Until the separate fix (D-04), a resident or executor with an open form can be told to remove the wrong file | Accept; put the fix in `reviews/backlog.stage1-admin-settings.md` |
| OI-6 | Complaints closed before 6b follow a changed window | Accept; no migration |

## 8. As built

Accepted by the human on 2026-12-26 after one review round and one acceptance round. No criterion was changed. Migration `0003_settings_admin.sql` must run before the new version.

- Beyond section 2: `FieldGroup` in `packages/ui` (a group of fields with a heading and a sentence), with its story.
- The general failure message above the form stays in the window while the page is scrolled. On a phone it would otherwise be far above "Save".
- Decided at the sign-off: the text "Changed meanwhile" of 4.4 is not true after a save whose answer was lost, and "Settings saved" stays beside a later error. Both were corrected in a small change after the slice, approved by the human: the second sentence is now "Nothing was saved this time.", which is true in both cases, and the last message goes when the next attempt starts. AC-09 is locked and still quotes the old sentence; the text in 4.4 is the valid one.
- D-04 is done in a small change after the slice: after a refusal for too many files both forms read the limits again, show them, and name the last file of the kind that is over the limit. Point 6 of 5.7 is changed in the help accordingly.
- Accepted with open remarks: `reviews/backlog.stage1-admin-settings.md`.
- Tests per criterion: `traceability.md`.
