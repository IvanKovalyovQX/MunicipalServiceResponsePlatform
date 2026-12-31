# Specification: stage2-overdue-threshold (slice 11d)

Stage 2, the platform admin sets the overdue threshold. Base: commit `50a94e2`. Sources: `reviews/reconcile.stage2-overdue-threshold.md` (D-1 to D-4 and the assumptions; it wins over both analyses), `reviews/ba-business.stage2-overdue-threshold.md`, `reviews/ba-technical.stage2-overdue-threshold.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `app.md`, `SLICES.md` "Stage 2" (S2-1), the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`CAT` is `services/catalog-service`, `GW` is `services/api-gateway`. "8a-3 spec" is [the specification of the routes](../stage1-admin-routes/spec.md). Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The platform admin of a city sets, without a developer, for each unit (a department in a district) the share of overdue complaints that is still acceptable, so that the alerts of 11e can fit each unit. Until 11e the value has no visible effect outside the admin panel.

## 2. Scope

**In scope:** ANL-04 and the threshold of ADM-08: one value for each unit, its audit entry, a page "Overdue thresholds" in `apps/admin-panel`, a help article. Services: `CAT` (column, migration, read, write) and `GW` (one route).

**Out of scope:** comparing a share with the threshold, alerts, email (11e); figures of a single unit; `threshold_state`; the internal structure read and `analytics-service`; a city value or a change of many units at once; a threshold for complaints without a unit; muting a unit; a history screen; help about statistics, new pictures and the trial of a rollback (11h); any change of `service-portal` pages, `citizen-web`, events or `tools/backup`.

**Release:** 11d is released together with 11e.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | D-1, human, 2026-12-31 | One value for each unit, changed one at a time. No city value |
| D-02 | D-2, human | A whole percentage from 1 to 99 |
| D-03 | D-3, human | A page of its own with a sixth tab |
| D-04 | D-4, human | ANL-04 and ADM-08 are made exact; `ARCHITECTURE.md` names `catalog-service` as the owner of the value (section 9) |
| A-1 | assumption | 20% for all present and later units |
| A-2 | assumption | Platform admin only; every change is audited |
| A-3 | assumption | Units of hidden districts can be changed; units of deleted departments leave the page |
| A-4 | assumption | The second of two admins is told that the value has changed |
| A-5 | assumption | Help now, in `uk` and `en`, saying that alerts are not sent yet |
| A-6 | assumption | Release together with 11e |
| A-7 | assumption | Overdue complaints without a department alert nobody |

The task of this specification fixes, within these: the column and migration, the extended units read, the `PUT` with `{seenPercent, percent}`, 409 when stale, nothing saved or audited when unchanged, the names of the tab, the audit entity type `DEPARTMENT`, `api.yaml` 0.15.0 and an unchanged internal contract.

## 4. Functional behavior

### 4.1. Who may use what

The read, the change and the page are for the platform admin only, in published cities. Guest and resident get 401; executor, controller and portal admin 403 and "No access". A change needs the right origin and `x-msrp-csrf`. Sign-in, sessions and expiry are unchanged; after sign-in the panel also opens a requested `/cities/{cityId}/overdue-thresholds`. The public `/cities/{cityId}/units` does not show the value.

### 4.2. Rules

**Value.** A whole number from 1 to 99. Every unit always has one.

**At first 20** (A-1): units that exist at the upgrade, units of a new city or district (synchronisation) and units of a new department. The value comes from the database default only; no code holds a fallback (invariant 9). Initial values are not audited.

**Lifecycle.**

| Event | Threshold |
|---|---|
| Change of one unit | No other unit changes |
| District hidden and shown again; city switched off and on | Kept |
| Department or district renamed | Kept |
| Department deleted | The unit and its value stay stored; the unit leaves the read and the page, and cannot be changed |
| A new department, also with the name of a deleted one | New units, 20 |
| A district that gets a new ID from a map import | New units, 20 |
| Synchronisation | Never changes a stored value |

**Change** (D-01). It names `seenPercent`, the value that the admin saw when the dialog opened, and the wanted `percent`. If the stored value differs from `seenPercent`: 409 `VERSION_CONFLICT` and nothing changes, also when `percent` equals the stored value. If `percent` equals the stored value: success, nothing saved, nothing audited. A value changed and changed back in between is not noticed. Changes of different units do not disturb each other.

**Order of checks:** origin, session, role, shape of the request, existence (unit, its city published, its department not deleted), `seenPercent`, same value, write. The gateway refuses a unit ID that is not a UUID before it asks for the session, as on every admin route.

**Concurrency.** A change locks the city row first, as all admin changes of a city do (`inCity`), and reads the unit inside this transaction. So two changes of one unit with the same `seenPercent` give one success and one 409, and after a deletion of the department the change gets 404.

**Effect.** None outside the admin panel in this slice.

### 4.3. Page

Address `/cities/{cityId}/overdue-thresholds`. The six tabs of a city, in this order: Categories, Departments, Routes, Settings, Rejection reasons, **Overdue thresholds**. The page has the title, "All cities", the tabs, the note, then one card for each department that is not deleted, in the order of the departments. A card has the department name and one row for each district: shown districts by name in the current language, then hidden ones the same way, marked "Hidden district". A row has the district name, "Threshold: N%", the mark and the button "Change", named "Change: {department}, {district}". Items stand one under another in a narrow window; long names break; there is no table and no sideways scrolling.

**Dialog.** Title with department and district, one field "Threshold, %" (`inputMode` numeric) filled with the current value, the hint, "Save", "Cancel". Spaces around the number are ignored; leading zeros are accepted (`05` is 5). An empty field gives `fieldError.REQUIRED`; anything that is not a whole number from 1 to 99 gives the text "Wrong value". In both cases no request is sent and what was typed stays. An unchanged value is sent too.

| State | Behaviour |
|---|---|
| Loading | The loading state of `Loaded`; no card |
| Reading failed | The general error with "Try again", which reads again; no card. A message about a saved action stays |
| No departments | "This city has no departments." and no card |
| No districts | Each department card says "This city has no districts." |
| Unknown or unpublished city (404) | The unknown city page |
| Saving | The "Save" button is busy, "Cancel" unavailable, the dialog cannot be closed |
| Saved (also unchanged) | Dialog closes, lists read again, "Saved" message |
| Wrong value | At the field, focus on the field; also for a 400 that names `percent` |
| Changed meanwhile (409) | Dialog closes, lists read again, "Changed meanwhile" message |
| Unit gone (404 of the change) | Dialog closes, lists read again, "Unit gone" message |
| Other failure | General error in the dialog, which stays open with what was typed |

**Focus:** as 8a-3 spec 4.3: after a message above the list on the screen heading; after "Cancel" or Escape on the button that opened the dialog.

### 4.4. Texts

Reused keys: `cities`, `common.cancel`, `common.loading`, `problem.*`, `state.retry`, `fieldError.REQUIRED`, `admin.allCities`, `admin.unknownCity`, `admin.departments.none`, `admin.routes.noDistricts`, `admin.routes.hidden`, `admin.routes.change`, `admin.save`. New texts go to `packages/i18n`, `admin.thresholds`, both languages together. `{{city}}`, `{{department}}`, `{{district}}` are in the current language.

| Use | `uk` | `en` |
|---|---|---|
| Tab | Пороги прострочення | Overdue thresholds |
| Screen title | Пороги прострочення: {{city}} | Overdue thresholds: {{city}} |
| Note | Поріг — це найбільша прийнятна частка прострочених серед активних звернень підрозділу, тобто відкритих і тих, що в роботі. Частка, яка дорівнює порогу, його не перевищує. | The threshold is the highest acceptable share of overdue complaints among the active complaints of a unit, that is, the open ones and those in progress. A share equal to the threshold is not above it. |
| Value in a row | Поріг: {{percent}}% | Threshold: {{percent}}% |
| Dialog title | Поріг прострочення: {{department}}, {{district}} | Overdue threshold: {{department}}, {{district}} |
| Field | Поріг, % | Threshold, % |
| Hint | Ціле число від 1 до 99. | A whole number from 1 to 99. |
| Wrong value | Введіть ціле число від 1 до 99. | Enter a whole number from 1 to 99. |
| Saved | Поріг збережено: {{department}}, {{district}}. | Threshold saved: {{department}}, {{district}}. |
| Changed meanwhile | Поріг тим часом змінили. Цього разу нічого не збережено. Перевірте поточні дані. | The threshold has changed in the meantime. Nothing was saved this time. Check the current data. |
| Unit gone | Цього підрозділу вже немає. | This unit no longer exists. |

### 4.5. Help

**New:** `docs/help/uk/overdue-thresholds.md` and `docs/help/en/overdue-thresholds.md`, `slug: overdue-thresholds`, `roles: [PLATFORM_ADMIN]`, no `see`, after `rejection-reasons` in `HELP_ORDER`. Titles "Пороги прострочення" / "Overdue thresholds". It says where the page is; what a unit is; which values are allowed and that each unit starts with 20%; what is compared; how to change one unit; hidden districts and deleted departments; the change by another admin; the audit log; and that complaints without a department have no threshold. It has no table row that starts with a bold name. The page links to it, as every city page does. It contains these sentences:

| `uk` | `en` |
|---|---|
| Ціле число від 1 до 99. | A whole number from 1 to 99. |
| Спочатку кожен підрозділ має поріг 20%. | At first every unit has a threshold of 20%. |
| Сповіщення поки що не надсилаються. | Alerts are not sent yet. |
| Частка, яка дорівнює порогу, його не перевищує. | A share equal to the threshold is not above it. |
| Звернення без служби не мають порога. | Complaints without a department have no threshold. |
| Кожна зміна записується в журнал, який неможливо редагувати. | Every change is recorded in an audit log that cannot be edited. |

**`panel-first-steps.md`**, both languages: `overdue-thresholds` in `see` after `rejection-reasons`; the last bullet of the pages ends with ";" and one follows: `- **Пороги прострочення**: яку частку прострочених звернень може мати підрозділ.` / `- **Overdue thresholds**: how large a share of overdue complaints a unit may have.`

11e removes the sentence "Alerts are not sent yet".

## 5. Technical design

### 5.1. Owner, storage and modules

The value is a property of a unit and belongs to `CAT`. Storing it in `analytics-service` was rejected: that database is rebuildable (the printed repair drops it), and it does not own units.

**Migration** `CAT/drizzle/0005_overdue_threshold.sql`, additive, no row is deleted:

```sql
ALTER TABLE unit ADD COLUMN overdue_threshold_percent integer NOT NULL DEFAULT 20
  CONSTRAINT unit_overdue_threshold_percent_check
  CHECK (overdue_threshold_percent BETWEEN 1 AND 99);
```

Both inserts of units (`postgres-catalog-writer.ts`, `postgres-department-store.ts`) name their columns, so they stay as they are and the default applies.

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2 |
| `CAT/src/domain` | Pure rule of a change: stale, same or set |
| `CAT/src/application`, `infrastructure`, `api` | Own threshold use case with a store interface and `Clock`; `inCity` and `writeAudit` reused; the units read extended; request reader |
| `GW` | `PUT /admin/units/:id/overdue-threshold` in `CATALOG_ADMIN_ROUTES` |
| `apps/admin-panel` | Route, page, card, dialog, sixth link in `city-page.tsx`, `toPanelPath`, API call, stories for every state of 4.3 |
| `packages/i18n`, `packages/ui/src/help`, `docs/help` | 4.4, 4.5 |

No new service, database, dependency, setting, credential, event or runtime call.

### 5.2. API and contracts

Additions only; `api.yaml` 0.15.0; `internal.yaml` unchanged; no new problem code or field reason. Staff session, platform admin, `no-store`.

- `GET /admin/cities/{cityId}/units` (as before: paged, hidden districts included, without deleted departments, same order and cursor). `AdminUnit` gets three required fields: `overdueThresholdPercent` (integer 1 to 99), `districtName` (`LocalizedText`), `districtActive` (boolean, `false` for a hidden district).
- `PUT /admin/units/{id}/overdue-threshold`, body `ChangeOverdueThreshold` `{seenPercent, percent}`, both required integers from 1 to 99, no other field. 200: the `AdminUnit` as it is now.

| Status, `code` | Case of the `PUT` | `errors` |
|---|---|---|
| 400 `VALIDATION_FAILED` | ID, body shape, unknown field, value | `seenPercent`, `percent`: `REQUIRED` (absent), `INVALID` (null, not a number, not whole, outside 1 to 99) |
| 401 `UNAUTHENTICATED`; 403 `FORBIDDEN`, `CSRF_REJECTED` | as other admin writes | |
| 404 `NOT_FOUND` | unknown unit; its department deleted; its city not published | |
| 409 `VERSION_CONFLICT` | the value differs from `seenPercent` | |
| 502 `UPSTREAM_UNAVAILABLE`; 503 `SERVICE_UNAVAILABLE` | as other admin routes | |

**Pacts:** `admin-panel` to `api-gateway` and `api-gateway` to `catalog-service`: the extended read, the `PUT` with 200 and with 409.

### 5.3. Audit

One row of `catalog_audit_log` for each saved change, in the same transaction: `entity_type` `DEPARTMENT` (the CHECK stays), `entity_id` the department, `action` `threshold_changed`, staff ID, city, time, `old_value` and `new_value` `{districtId, unitId, percent}`. Refused and unchanged requests write nothing.

### 5.4. Compatibility, upgrade, backup, rollback

- `pnpm db:migrate` adds the column. Order: `catalog-service`, `api-gateway`, panel.
- The Routes page uses `AdminUnit` too; its behaviour does not change.
- An older backup gets 20 for every unit, because a restore runs the migrations afterwards. A newer backup is refused by older code, as today. `tools/backup` does not change: the catalog database is saved whole.
- Older code on the new database keeps working: it names its columns when it inserts units. Set values stay.

### 5.5. Notes for the build (risks)

| Risk | What to do |
|---|---|
| `CAT/test/integration/upgrade-rows.spec.ts` replays later migrations by hand (`withoutReasonAdmin`); `ADD COLUMN` would meet an existing column | Add `DROP COLUMN overdue_threshold_percent` to the helper, type-check it, report it as not run |
| Drizzle skips a migration whose `when` in `drizzle/meta/_journal.json` is not above the last applied one; a new database would not show it | A unit test that the times rise strictly and that `0005` only adds (AC-01) |
| Six tabs must stand on one line from 1024 px; the Ukrainian labels are long | The story of `city-tabs.stories.tsx` decides. If they do not fit, adjust spacing, not the approved texts; if that is not enough, ask the human |
| Fixed counts and labels in the API suite | `gateway-bypass.spec.ts`: 17 admin operations and the new path; `permissions/matrix.ts`; in `permissions.spec.ts` the pattern `routing-rules\|units` would label the new cells as stage1-admin-routes, so match the new path first |
| Typed fixtures of `AdminUnit` | `apps/admin-panel/src/story-kit.tsx`, the gateway's `catalog-stub.ts`, the panel's pact, `CAT` provider states |
| Help checks | `packages/ui/src/help/articles.spec.ts` (article list of the platform admin, related articles of first steps, its bold names), `scripts/help.spec.mjs` (new test for the sentences of 4.5) |
| Approved texts | An entry for 4.4 in `packages/i18n/src/complaint-texts.spec.ts` |
| Pictures (`test:look`) | Every city page changes by design; new pictures belong to 11h |

### 5.6. Documents that the build updates, after approval

`REQUIREMENTS.md` (9.1); `ARCHITECTURE.md` (9.2, the two fields of `unit`, the new operation in the table of the admin panel, "overdue thresholds" in the paragraph about what only a platform admin changes, with "a change of a threshold is recorded with its department", and that a change names the value that was seen); `README.md` upgrade note; `SLICES.md` status at acceptance. `PROJECT-SPECIFICATION.md` by `ba-spec-update` afterwards.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin; CSRF protected | AC-03 |
| Integrity | No stored value outside 1 to 99; no silent overwrite | AC-04, AC-05 |
| Audit (ADM-10) | One record for each saved change | AC-07 |
| Accessibility and languages (NFR-01 to NFR-03) | `uk` and `en`; 360 px without sideways scrolling; keyboard; no axe A or AA violation; tabs on one line at 1024 px | AC-NFR-01 |

No performance target of its own: the read is the existing units read with three more columns, and there is no new `GET`.

## 7. Open items

Neither changes a decision. Each needs a yes or no with the approval.

| ID | Item | Proposal |
|---|---|---|
| O-1 | The new tab and article replace parts of locked criteria: `stage1-look-admin` (five tabs and five city pages) and `stage1-help-admin` AC-01 and AC-06 (exact list of articles, related articles of first steps) | Yes: approving these criteria replaces those lists with six tabs and the new article. The old files stay as they are |
| O-2 | The reports differ on the grouping of the page (by district, or by department) | By department, as in 4.3: the states of the task ("no departments, no districts") and the way the routes page is built fit it |

**Proven only in part** (the owner allows no integration test, no browser journey, no CI). No criterion depends on these:

| Point | What is shown | What is not verified |
|---|---|---|
| 20 for units that existed before the migration | New units get 20 through the same column default | The upgrade of a database with units |
| Survival of backup, restore and an older backup | Nothing | All of it; `tools/backup` is unchanged and was only read |
| Two exactly simultaneous saves, or a save during a department deletion | The stale value is refused one after another (AC-05); an API test may send two at once | That the city lock holds under a real overlap |
| Audit | What the use case hands to the store (AC-07) | The stored row and its transaction |
| Database CHECK and rollback to older code | The API refuses the values | Both, read only |

## 8. As built

Built on 2026-12-31 as specified. What is worth knowing:

- The list of units and the answer of a change share their columns (`admin-unit.ts`), so both always say the same.
- The six tabs stand on one line at 1024 px without any change of spacing.
- The story of the sign-in from a link is `ThresholdsAfterSignIn` in `city-tabs.stories.tsx`, not `SignInFromLink` of the test plan: it needs the real routes, and the help-link check of the planned file cannot hold on the sign-in page.
- Two exact counts changed that the test plan did not list, both because of the new article: the help list of a platform admin in `frame-pages.stories.tsx` (10 to 11) and the help files in `markdown.spec.ts` (24 to 26).

Known issues: if the button that opened the dialog disappears behind it, the focus falls to the document after "Cancel". The help article says that a change is refused when somebody changed the value after the dialog was opened; it is also refused for a change made earlier, after the list was read.

Not proven: integration tests were neither run nor added; their helpers were only type-checked. An upgrade of an existing installation was not tried. See `traceability.md`.

## 9. New texts of the requirements and the architecture (D-04)

To be applied by the build after approval; this specification edits neither file.

### 9.1. `REQUIREMENTS.md`

> - **ANL-04.** The overdue threshold is set in the admin panel for each unit, that is, a department in a district. It is a whole percentage from 1 to 99, initially 20% (A10).

> - **ADM-08.** Portal settings, set for each city: resolution deadline, reopening window, overdue thresholds of the city's units, file and complaint limits, rejection reasons, email templates. The resolution deadline is 1 to 365 days and the reopening window 1 to 90 days, in whole days. A resident can be allowed 1 to 100 complaints a day. A complaint, and the evidence of a closing, can be allowed 1 to 20 photos and 1 to 5 videos; a photo can be allowed 1 to 50 MB and a video 1 to 256 MB, in whole MB. The overdue threshold is set as in ANL-04 (stage 2). Rejection reasons can be added, renamed, disabled and enabled; at least one stays enabled.

### 9.2. `ARCHITECTURE.md`, table of services

> | `catalog-service` | Categories, departments, units and their overdue thresholds, routes, settings; from stage 3 also help articles (DOC-06) |

> | `analytics-service` | Metrics, state of the overdue alerts, export |

## 10. Moved to 11e

- Figures of a single unit (overdue among active) and `threshold_state`.
- Comparing the share with the threshold, on counts and not on the rounded percentage, with the boundary data 19.9%, 20% and 20.1%.
- Adding the value to `GET /internal/cities/{id}/structure`, with its consumer and pact. Limits that 11e inherits: a change arrives after up to 5 minutes; the last known value is kept without an age limit; after a restart nothing is known, and 20 must not be assumed.
- The repair of the statistics database (`stage2-facts-backup` 4.4): not needed for the value, which is in the catalog; needed once `notified_at` is stored, or a second email can be sent.
- To decide there: what a changed threshold does to an existing alert; units of hidden districts and deleted departments; units with very few active complaints.
