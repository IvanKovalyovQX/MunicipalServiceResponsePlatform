# BA technical review: stage1-admin-categories (slice 8a-1)

Date: 2026-12-26 · HEAD `bec1d2e` plus the working tree · Verdict: **MINOR QUESTIONS**

**In short.** The slice can be built within the present architecture. The catalog tables already hold what a category needs, and complaints keep their own copy of its name. Missing are the whole write side of `catalog-service`, staff identity in it, a way to ask whether a category has complaints, and the application. The main decision is how deletion works, because a complaint can be submitted while a category is being deleted (Q-1). The slice changes three services if `api-gateway` counts, so the "at most 2 services" limit needs a ruling (Q-4).

Short names: `CAT` = `services/catalog-service`, `CS` = `services/complaint-service`, `GW` = `services/api-gateway`, `SP` = `apps/service-portal`.

Everything here comes from reading. No service, test, query plan or timing was run.

## 1. Inputs reviewed

- `docs/app-core/`: REQUIREMENTS (sections 2, 7.3, 9, LIF), ARCHITECTURE (data, API, events), TESTING, SLICES, app.md. `docs/PROJECT-SPECIFICATION.md`, sections 1, 3, 5 to 11 by search.
- `CAT`: all of `src` except health and the geo client, the migration. `CS`: access, submission, staff actions, reopening, catalog client, indexes. `GW`: routes, session, CSRF, upstream.
- `SP`: sign-in, session, API client, transfer form. `apps/citizen-web`: report form and draft. Exports of `packages/ui` and `packages/i18n`.
- `packages/contracts`, `.env.example`, `scripts/`, `turbo.json`, CI, `tests/api` stack, matrix and catalog tests, `tests/e2e` configuration.

## 2. Requirement to implementation map

| Requirement | Exists (evidence) | Missing | Status |
|---|---|---|---|
| ADM-06, add | Table `category` with `department_id`, names, examples, position, status; `routing_rule` (`CAT/drizzle/0000_catalog.sql`) | Any write path, API, screen | NOT IMPLEMENTED |
| ADM-06, edit | The synchronisation never overwrites a category (`giveInitialData` runs once per city) | Write path, `version` column, a rule for routes when the main department changes (Q-2) | NOT IMPLEMENTED |
| ADM-06, delete | `initial_data_at` stops a deleted initial category from coming back | Deletion with its routes; check for complaints | NOT IMPLEMENTED |
| ADM-06, main department | Column and foreign key | A list of departments: they have no API | PARTIALLY IMPLEMENTED |
| ADM-07, only disable | Status `ENABLED` / `DISABLED` | A way to change it; `CAT` cannot know about complaints | NOT IMPLEMENTED |
| ADM-07, new complaints refused | `submitComplaint` and `transition` refuse with `CATEGORY_DISABLED`; both forms hide disabled categories | API-14 end to end, after a real change | IMPLEMENTED, never used with a real change |
| ADM-07, old complaints preserved | `complaint.category_name` is a copy, `category_id` has no foreign key; closing, rejecting and reopening use only settings from the rules | Proof by API-14 | IMPLEMENTED |
| Admin panel | Nothing in `apps/` | The application | NOT IMPLEMENTED |
| Platform admin signs in | `/staff/auth/*` with 2FA, usable by any allowed origin | Screens in the new application (Q-3) | PARTIALLY IMPLEMENTED |
| Choose a city | Public `GET /cities` (published cities only) | Screen | PARTIALLY IMPLEMENTED |

## 3. Feasibility and boundaries

**Write side of `CAT`.**
- The write pool has one connection, and a synchronisation run holds it while it waits for `geo-service`. Admin writes need their own small pool.
- `CAT` checks only caller tokens. It needs `ASSERTION_PUBLIC_KEY`, a check of the assertion for the audience `catalog-service`, and the role `PLATFORM_ADMIN`, as in `CS/src/api/access.ts`. `identity-service` needs no change: it signs for the audience that the gateway names.
- `GW`'s `CatalogController` is public, `GET` only and passes no identity. Admin routes need a separate explicit route list with `SessionGate` and `passOn`.

**Synchronisation and new districts.**
- A new district gets a route from every category of the city, added and disabled ones included (`giveInitialRoutes`). This already meets ADM-06.
- There is a race. A category added while a run is adding a district is invisible to that run, and the district is invisible to the category. The route is then missing for good, because initial routes are given once per district. The admin transaction should lock the `city` row with `FOR UPDATE`: inserting a district takes a key-share lock on the same row, so the two wait for each other. `FOR NO KEY UPDATE` would not be enough. An integration test must prove it.
- A new category needs routes to all units of its department, inactive ones too. A hidden district that returns gets no initial routes again.

**Reads elsewhere.** No service caches categories. Both web applications use the default or zero stale time, so a change is seen when a form or list is opened again. An open form keeps its old list until then.

| Place | Disabled category | Deleted category |
|---|---|---|
| Resident form, open draft | 422 `CATEGORY_DISABLED`, list is read again | 400 on `categoryId`. The message is right, but `report-dialog.tsx` does not read the list again, so the old choice stays |
| Transfer form | Same category may stay, another disabled one is refused | The list is read again and the choice is cleared with "no longer available" |
| Portal filter | Still listed | Gone; no complaint can have it if Q-1 is followed |
| Closing, rejecting, reopening | Work | Work |
| Stored names, history, emails | Copy of the time of submission or last transfer | Same |

## 4. Conflicts

| # | Severity | Finding | Evidence |
|---|---|---|---|
| C-1 | HIGH | **Deletion races with submission and transfer.** `CS` reads the rules first and saves up to 4.8 s later. A category deleted in between gets a complaint after the check said there was none | `CS/src/application/submissions.ts`, `staff-actions.ts`, `time-budget.ts` |
| C-2 | HIGH | **`CAT` must ask `CS`, which already calls `CAT`.** This is a new runtime direction, with a new credential and a new internal read. If `CS` is down, deletion must be refused, never allowed | `CS/src/api/access.ts`; invariant 5 |
| C-3 | MEDIUM | **The contract test order becomes a cycle.** `catalog-service#test:contract` depends on `complaint-service#test:contract`. The new pact needs the opposite order as well, and `pacts/` is not in git. The consumer and provider halves of one of them must become separate tasks | `turbo.json`, `.gitignore` |
| C-4 | MEDIUM | **Existing installations would refuse every action of the panel.** `ALLOWED_ORIGINS` is one list, and `ensure-env` never changes an existing line. Port 5175 would be missing and each write, sign-in included, would answer 403 `CSRF_REJECTED` | `scripts/env-file.mjs`, `GW/src/csrf.guard.ts` |
| C-5 | MEDIUM | **An accepted test expects 404 for writes to `/admin/categories`**, the address that ARCHITECTURE names. `POST` there would break AC-07 of `stage1-catalog` | `tests/api/src/catalog.spec.ts:107` |
| C-6 | MEDIUM | **Sign-in code of the portal is not shared.** Forms, recovery screens and validation are in `packages/ui`. The 2FA screens, session handling and expiry warning are inside `SP` and tied to its page frame and menu | `SP/src/session.ts`, `screens/two-factor-screens.tsx` |
| C-7 | LOW | **No index finds complaints by category.** The check would scan the table when there are none, which is exactly the case where deletion is allowed | `CS/drizzle/*.sql` |
| C-8 | LOW | **Help articles.** app.md asks for them with each change; SLICES rule 6 moves them to 8c | `app.md`, `SLICES.md` |

## 5. Spec and implementation drift

| Document | Says | Code | Rely on |
|---|---|---|---|
| PROJECT-SPECIFICATION, sections 1, 3.1, 3.6 | Moderation and reopening are not built; "nothing reopens" | Both exist (`CS/src/application/reopening.ts`, `moderation.ts`), and SLICES marks 6b done | Code; the document is stale |
| PROJECT-SPECIFICATION, 3.1 and 5; stage1-catalog AC-07 | Nothing can change the catalog | True today, false after this slice | Update after acceptance |
| ARCHITECTURE, admin API | `/admin/categories` | Not built | See DF-01 |
| ARCHITECTURE, events | `catalog.changed.v1` for analytics, not published | No schema, no outbox and no broker connection in `CAT` | Code |

`docs/PROJECT-SPECIFICATION.md` exists, although `.claude/CLAUDE.md` says it does not yet.

## 6. Regression risks

1. **API tests share one catalog.** `catalog.spec.ts` expects exactly five enabled categories in city A. The new tests need their own city or must run in the later `catalog-sync` project.
2. **Synchronisation.** Admin writes lock the city row. A long admin transaction would delay a run, so no HTTP call may happen inside it.
3. **Start-up.** `CAT` and `CS` refuse to start without their variables. New ones must be in `.env.example`, the test stack and the test harnesses.
4. **Route changes** affect where new complaints go. Waiting complaints keep their unit.
5. **Public answers.** `Category` is a closed schema used by both applications. Admin fields (department, version) need a separate schema.
6. **Local sign-in is shared.** Cookies ignore the port, so on localhost the portal and the panel share one session. Signing out in one ends the other, and the panel must handle a sudden 401. On separate hosts the sessions are separate.

**Affected files**

| Area | Files |
|---|---|
| Contracts | `openapi/api.yaml`, `openapi/internal.yaml`, generated types |
| `CAT` | `api/access.ts`, new admin controller, new application and domain files, new writer, `pools.ts`, `settings.ts`, `app.ts`, `main.ts`, migration 0001, tests |
| `CS` | `api/access.ts`, `api/internal.controller.ts`, a small read, `settings.ts`, `start.ts`, migration 0004 (index), provider test |
| `GW` | New admin controller, `app.ts`, `main.ts`, consumer and provider tests |
| Application | `apps/admin-panel/*`, texts in `packages/i18n` |
| Tooling | `.env.example`, `scripts/env-file.spec.mjs`, `turbo.json`, `pnpm-lock.yaml`, root README |
| Tests | `tests/api`: `stack/env.ts`, `stack/services.ts`, `permissions/matrix.ts`, `gateway-bypass.spec.ts`, new API-14 |

`identity-service`, `citizen-web` and `service-portal` need no product change. Storybook and `pnpm dev` find the new application by themselves.

**Migration and rollback.** Both migrations only add: `version`, `disabled_at` and an audit table in `CAT`, an index in `CS`. Old code works with the new tables, because the new columns have defaults. After a rollback the added categories and routes stay and keep working, but nobody can change them.

## 7. Questions and defaults

### Decisions for the human

**Q-1. How does the admin delete a category?**
- **A (recommended).** Only a disabled category can be deleted. The server also requires that it was disabled at least 10 seconds ago, then asks `complaint-service`. By then every submission that saw it enabled has been saved or refused, so ADM-07 holds without exception. Cost: two steps to remove a mistake.
- B. Delete in one step after the check. Simpler, but a complaint sent in the same few seconds can end up in a deleted category. It would still be readable and could be closed.
- C. `catalog-service` counts complaints from events. No direct call, but it needs a broker connection, and a late event allows a wrong deletion.

**Q-2. What happens to routes when the main department of a category changes?**
- **A (recommended).** Routes that lead to units of the old main department move to the new one. Other routes stay. New complaints go to the new department at once; existing complaints keep their unit.
- B. Routes do not change until 8a-3. The admin sees a new department while complaints still go to the old one.
- C. The main department cannot be changed in this slice. This leaves part of ADM-06 open.

**Q-3. How much of sign-in does the panel get?**
- **A (recommended).** Its own small sign-in: password, app code or recovery code, sign-out and the expiry warning. First 2FA setup and password recovery stay in the staff portal, and the panel says so. Some code is repeated.
- B. Everything, copied from the portal. Complete, but much more repeated code and more criteria.
- C. Move the portal's sign-in into `packages/ui`. No repetition, but it refactors an accepted step, which SLICES rule 2 forbids.

**Q-4. Does `api-gateway` count towards "at most 2 services"?**
- **A (recommended).** No: it only gets a route list. The slice then has `catalog-service`, `complaint-service` and one application.
- B. Yes. Then split as in section 8.

### Defaults (used unless the human objects)

| # | Default |
|---|---|
| DF-01 | API: `GET` and `POST /admin/cities/{cityId}/categories`, `GET /admin/cities/{cityId}/departments` (read only), `PUT` and `DELETE /admin/categories/{id}`. The test in C-5 then stays unchanged. Disabling and enabling are part of `PUT` |
| DF-02 | Only `PLATFORM_ADMIN`: others get 403, guests and residents 401. Another role that signs in to the panel sees "no access" and can sign out |
| DF-03 | Every change sends `version`; a stale one gets 409 `VERSION_CONFLICT` and the screen offers the current data |
| DF-04 | Deleting a category with complaints gets 409 `CONFLICT` and the advice to keep it disabled. A complaint counts by its present category, whatever its status. If `complaint-service` does not answer: 503, nothing is deleted |
| DF-05 | Name in `uk` and `en`: required, 1 to 100 characters. Examples in both: required, 1 to 300. A name is unique within the city and language, which also stops a double click from adding two |
| DF-06 | A new category is enabled and goes to the end of the list. No reordering. Its ID and code are random, so a deleted one is never revived |
| DF-07 | A disabled category can be enabled again. All of them may be disabled; the resident form already has a text for that |
| DF-08 | A new name applies to new complaints and transfers. Old complaints keep theirs |
| DF-09 | Only published cities can be chosen |
| DF-10 | An append-only `catalog_audit_log` is written in the same transaction, with actor, old and new values. The screen comes with ADM-10 in stage 3 |
| DF-11 | `catalog.changed.v1` is not published: it has no consumer before stage 2 |
| DF-12 | Port 5175. A new variable `ADMIN_PANEL_URL` is added to the allowed origins by the gateway, which solves C-4 |
| DF-13 | A new credential `COMPLAINT_CATALOG_TOKEN`, different from the other two of `complaint-service` |
| DF-14 | The body limit (16 KB) stays. No rate limit for admin writes, as for other staff actions |
| DF-15 | Help articles go to 8c (C-8). API-14 is an API test; a browser test only if the test plan asks for one |
| DF-16 | The old choice in an open resident form (section 3) goes to the backlog: with Q-1 A it needs a form that stayed open since before the disabling |

## 8. Size and split

The slice fits, but only just: I expect 11 or 12 criteria with Q-3 A and Q-4 A. Likely groups are access, sign-in, city and list, add with routes, edit, change of department, disable (API-14), enable, delete, refusal to delete, simultaneous changes, and a new district.

If it grows, split here:
1. **8a-1a:** the application, sign-in, choice of a city, read-only list. Services: `catalog-service` and the gateway.
2. **8a-1b:** add, edit, disable, delete, audit. Services: `catalog-service` and `complaint-service`, plus the route list in the gateway.

## 9. Not inspected

`media-service`, `geo-service` and `notification-service` beyond a search for categories; the inside of the sign-in logic in `identity-service`; styles; load of the new read; hosting of a third application (the repository has no deployment configuration).

## 10. Verdict

**MINOR QUESTIONS.** Q-1 and Q-2 change behaviour and must be answered before the criteria are written. Q-3 and Q-4 set the size. No blocking conflict was found.
