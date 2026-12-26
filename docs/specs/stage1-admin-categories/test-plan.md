# Test plan: stage1-admin-categories (slice 8a-1)

Base: commit `bec1d2e`. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, `docs/app-core/TESTING.md`, the code and the existing tests. Nothing was run for this plan; statements about the code come from reading it.

Short names: CAT = `services/catalog-service`, CS = `services/complaint-service`, GW = `services/api-gateway`, AP = `apps/admin-panel`, CIT = `CAT/test/integration`, IT = `CS/test/integration`, API = `tests/api/src`.

## 1. Layer map

The layer after the ID is the one of the criterion (used in the counts); a letter marks a part that needs its own layer. "Integration" covers a service with its real database and, for the panel, the Storybook component tests.

| AC-ID, layer | Parts: behaviour, layer, file and arrangement | Why this layer | Acceptance check |
|---|---|---|---|
| AC-01, integration | a: an old `.env` gets the three variables and keeps `ALLOWED_ORIGINS`; unit, `scripts/env-file.spec.mjs`. b: the gateway adds the origin of `ADMIN_PANEL_URL`, no empty origin without it; unit, `GW/src/origins.spec.ts` (new). c: path asked for (panel paths only), `next: SETUP` calls no setup route, notice after an ended session, `/admin/` counts as use; unit, `AP/src/session.spec.ts`. d: password, code, recovery code, wrong password, no-2FA screen, warning, expired text; Storybook, `AP/src/sign-in.stories.tsx` with `play`. e: **E2E journey** (section 4) | Server rules of sign-in do not change and are tested. New are the panel and its wiring | `ui` |
| AC-02, api | a: five routes, six actors; API `permissions/matrix.ts`. b: each refused role with a valid body changes no row; `x-msrp-csrf` missing; wrong service token or assertion (other audience, resident, expired) sent to CAT; integration, `CIT/admin-access.spec.ts`. c: internal read directly and through GW; API `gateway-bypass.spec.ts`; new token opens only this read, gateway and notification tokens do not open it; IT `service/category-read.spec.ts`. d: "No access" screen; Storybook | The matrix proves who is refused; only a test with valid bodies and a snapshot proves "nothing changes" (matrix bodies are `{}`) | `ui`; CSRF and internal address `automated` |
| AC-03, integration | a: list states of 4.3 (loading, empty, error with "Try again", unknown city, disabled row), cities list states; Storybook, `AP/src/categories.stories.tsx`, `cities.stories.tsx`. b: order, `enabled: false` included, pages, department name; unknown and unpublished city 404, city not read 503; `CIT/admin-reads.spec.ts` | States are component behaviour; order and refusals are queries | `ui` |
| AC-04, integration | a: add puts it last, `version` 1, a route for every unit of the department, also in an inactive district; a district published later gets one; **race with the synchronisation, both orders (2.2)**; `CIT/admin-add.spec.ts`, `admin-sync-race.spec.ts`. b: added through GW, offered publicly, complaint routed; in the API-14 test | Routes are database state; the race needs two connections | `ui`; `routing_rule` is read |
| AC-05, unit | a: normalising (spaces, tabs, line breaks, control characters), length in code points 1, 2, 80, 81, 200, 201, duplicate per language ignoring case and spaces, disabled ones count, own category excluded; `CAT/src/domain/category-texts.spec.ts`. b: status, `errors` and reason for each wrong attempt, nothing changes, foreign or disabled department refused, the same name in another city accepted; `CIT/admin-input.spec.ts`. c: message at the field, input kept; Storybook, `category-form.stories.tsx` (no `maxLength`, or 81 cannot be typed) | Pure rules; the mapping needs the app | `ui` |
| AC-06, integration | a: moved routes per district, inactive ones too, a rule to a third department stays, none created or removed; `CAT/src/domain/routes.spec.ts`. b: the same stored, with `version` and record; `CIT/admin-change.spec.ts`. c: hint and department warning; Storybook. Old complaints keep name and unit, reopening keeps the unit: already proved in CS (`staff/transfer.spec.ts`, `moderation/reopen-units.spec.ts`), rerun | Rule pure, effect in the database | `ui` |
| AC-07, api | a: **API-14** `ADM-07 API-14`, API `admin-categories.spec.ts` (new), own city (2.3): admin adds, resident submits W1 and W2, one closed; disable; new submission and transfer 422 `CATEGORY_DISABLED`; W1 taken, W2 reopened, names and units unchanged; enable; accepted in the same unit. b: when the last-category warning shows; unit, `AP/src/last-enabled.spec.ts`; Storybook for the dialog. c: enable restores state and clears `disabled_at`; `CIT/admin-change.spec.ts`. Resident form refusal: `citizen-web/src/report.stories.tsx` exists | TESTING.md requires API-14; it spans both services | `ui` |
| AC-08, integration | a: `deletionRefusal` with 9,999 ms refused, 10,000 allowed, no `disabled_at` refused, order of 4.6; unit, `CAT/src/domain/deletion.spec.ts`. b: **the criterion's test clock**: DELETE through the app at +9.999 s and +10.000 s; enabled 409 `status`; complaints 409; category and routes gone; next sync does not bring an initial one back; disable, enable, disable restarts the 10 s; `CIT/admin-delete.spec.ts`. c: real chain, CAT to CS with the real credential, 409 `complaints` and 204 after `expect.poll`; API `admin-categories.spec.ts`. d: CS counts every status and moderation state, not a transferred one; IT `service/category-read.spec.ts`. e: three refusal texts; Storybook | The time is exact only with a clock; the wiring only in the stack | `ui`; 9.999 s `automated` |
| AC-09, integration | (a)(b): stand-in for CS answers after 1.5 s, closed port, 404, 401, 500, not JSON, `{}`, `{"hasComplaints":"false"}`: 503, snapshot equal, error logged with `categoryId`; disabling still works; then `false`: 204; `CIT/admin-delete-unclear.spec.ts`. (d): stand-in holds its answer; enable, and in a second case enable then disable: 409 `VERSION_CONFLICT`, category and routes stay; two deletions: 204 and 404; same file. (c): 2.4, IT `faults/category-save-bound.spec.ts` and `scripts/deletion-timing.spec.mjs` | Needs a controlled answer of CS and a held save; one stack can arrange neither cheaply | (a)(b) `ui`; (c)(d) `automated` |
| AC-10, integration | a: stale `version` for PUT, disable and DELETE, also with equal content; deleted: 404; two POSTs held on the city lock: 201 and 409; `CIT/admin-concurrency.spec.ts`. b: dialog closes, message, list read again; unit/Storybook, `categories.stories.tsx` | Locks and versions live in the database | `ui`; two POSTs `automated` |
| AC-11, integration | a: the six rows with actor, city, ID, `Clock` time, old and new values; no row for unchanged, refused and repeated requests. b: trigger makes the insert fail for add, department change and delete: no row of category or routes differs. c: `UPDATE`, `DELETE`, `TRUNCATE` refused; `CIT/admin-audit.spec.ts` | Nothing is on a screen | `automated` |
| AC-NFR-01, integration | a: stories of every state at 360 and 1280 px in both languages with axe (the runner does this); `play` for keyboard, focus into and out of each dialog, live messages, row button names. b: texts of 4.4 equal exactly; unit, `packages/i18n/src/admin.spec.ts`. c: `categories.md` exists in both languages with `roles: [PLATFORM_ADMIN]`; `scripts/help.spec.mjs` | Component behaviour | `ui` |

API-14 (row AC-07) also carries AC-04b and AC-08c. Do not repeat their rules elsewhere.

Spec rules without a criterion of their own go into the named files: no `disabled_at` (AC-08a), disabled department (AC-05b), save without change (AC-11a), stale with equal content (AC-10a), pages of the admin lists (AC-03b), `Cache-Control: no-store` (AC-02b).

## 2. Support code

### 2.1 Unit and contract
- AP: `package.json` with `test:unit` and `test:contract`; a port (as in the portal stories) so that stories run without a server.
- GW: move the origin list out of `main.ts` into a function that can be tested.
- Pacts: `AP/test/contract` to `api-gateway` (five routes, sign-in calls used, 400, 409 and 503 shapes); `GW/test/contract/catalog.consumer.spec.ts` (the five admin interactions); `CAT/test/contract/complaint.consumer.spec.ts` (new). Provider states in both provider specs and `catalog-stub.ts`.
- `turbo.json` and CAT scripts as spec 5.2.

### 2.2 CAT integration (`CIT/admin-support.ts`, new; `harness.ts` stays small)
- Harness gives the app an admin pool, a test key that signs staff assertions, a `Clock` that a test can set, and `complaint-stand-in.ts` (modelled on `geo-stand-in.ts`, with `beforeAnswer`).
- Add `catalog_audit_log` to `TABLES`, so `snapshot()` also proves "no record".
- **Gate:** the test connection takes `pg_advisory_lock`; a trigger takes the same lock; `pg_stat_activity` shows who waits. Release at once: admin statements stop after 2 s, the transaction after 3 s. No fixed pauses.
- **The race must gate the last write of each transaction**, or a wrong lock passes. Admin first: gate on the insert into `catalog_audit_log` (category and routes written, not committed), start a run with a new district: it must wait; release; the district has a route of the category. Run first: gate after the run's insert into `routing_rule` for the new district, start the addition: it must wait; release; the same result. Repeat the first order with a department change.
- **Connections:** new `CAT/vitest.config.ts` with `fileParallelism: false` for `test/integration` (as `notification-service`), harness SQL pool `max: 3`. CAT runs in the same turbo run as `identity-service`, `geo-service`, GW and `notification-service` on one server with 100 connections (backlog B-2); the admin pool makes this worse.
- Upgrade: new `CIT/upgrade-rows.spec.ts`: rows of `0000`, migrate to `0001`, `version` 1, `disabled_at` null, data unchanged, second run changes nothing.

### 2.3 API
- `tests/api/src/fixtures/own-city.ts` (new): city, two districts, `map_release` and one building object per district in the geo database, then wait for units. `catalog-sync.spec.ts` stays as it is. Staff of that city by `activeStaff`, the photo by `photoInCity`. City disabled afterwards.
- `admin-categories.spec.ts` in the `catalog-sync` project. **Never change a category, department or route of city A or B**: `catalog.spec.ts` AC-04 and AC-07 expect the seeded rows, and `placeOf` in `fixtures/staff-work.ts` takes the first category of a unit. Never move the complaint clock (port 4017). The 10 s are waited with `expect.poll` on the DELETE.
- The new specs create their own run marker in the names and delete nothing but their own category.

### 2.4 AC-09(c): the save bound
- IT `faults/category-save-bound.spec.ts`, for submission and for transfer. **Held 3 s** after the check (catalog stand-in answered, `h.hold` or a trigger gate): 201/200 and the internal read says `true`. **Held too long**: two gates one after the other, about 2.7 s each (complaint row or insert, then `complaint_log` insert): refused, no row, read says `false`. Two gates are needed because one statement is also stopped by `statement_timeout` (5 s), which would hide a missing transaction limit.
- `CIT/admin-delete.spec.ts` supplies the other half: `true` after 10 s gives 409, `false` gives 204.
- `scripts/deletion-timing.spec.mjs`: reads `ANSWER_MS` (`CS/src/application/time-budget.ts`), the admin `transaction_timeout` and the 10 s constant from the sources and asserts `ANSWER_MS + 3 000 < 10 000`; it fails if a constant is not found. The services may not import each other, so a normal unit test cannot state the relation.
- The new query uses `complaint_category`: `EXPLAIN` with `enable_seqscan = off` in `category-read.spec.ts`.

## 3. Existing tests, stories, scripts and stacks

No assertion is removed or loosened.

### 3.1 Spec 5.7 against the code

| File | Change |
|---|---|
| `IT/service/staff/upgrade-rows.spec.ts` | Add `category` to the dropped indexes |
| `IT/service/moderation/upgrade-rows.spec.ts` | Also drop `complaint_category` |
| `IT/service/overdue/upgrade-rows.spec.ts` | **M-1, breaks with `0004`:** it deletes the newest record, which becomes `0004`, so `CREATE INDEX complaint_category` runs on an existing index and `0003` never reruns. Delete records with `created_at >= 1798210800000`, drop both indexes, assert both come back |
| `CS/src/settings.spec.ts` | `readTokens` returns three; all pairs must differ; the new one is required |
| `IT/harness.ts`, `child.ts` | New setting and variable. `catalogToken` already means `CATALOG_COMPLAINT_TOKEN`: give the new one another name |
| `CS/test/contract/provider.spec.ts` | Verify the new pact (spec 5.7 names only the CAT provider) |
| `CIT/harness.ts`, `CAT/test/contract/provider.spec.ts` | New app options, new states, new consumer interactions |
| `CAT/src/settings.spec.ts` | Add cases for the new required variables |
| GW `test/contract/provider.spec.ts`, `catalog-stub.ts` | Add consumer `admin-panel`; the catalog upstream also needs `send` |
| `turbo.json` | As spec 5.2 |
| `tests/api/playwright.config.ts` | `admin-categories.spec.ts` into `CHANGE_CATALOG` |
| `tests/api/stack/env.ts` | Port 5275, `ADMIN_PANEL_URL`, `COMPLAINT_CATALOG_TOKEN` |
| `API/permissions/matrix.ts` | Five operations, `PLATFORM_ONLY`, source comment names 4.1 |
| `API/log-scan.spec.ts` | Add the new token to `serviceSecrets` |
| `API/gateway-bypass.spec.ts` | See below |
| `scripts/env-file.spec.mjs` | New test (AC-01a) |

### 3.2 Missing in spec 5.7

| File | Why |
|---|---|
| `GW/src/app.spec.ts` | "served as documented" and "no route without being documented" know only GET catalog routes, and the catalog upstream has no `send`: add the admin routes and `send`. Without it the new operations fail |
| `API/gateway-bypass.spec.ts`, second test | It sends every matrix operation outside its path lists to `identity-service` and expects 401. The five admin paths need their own list, excluded there. Do **not** add them to `CATALOG_PATHS`: three other tests read that list as public GETs |
| `GW/test/integration/harness.ts` | Add the panel origin and `send` if a case needs the admin routes |
| `tests/api/stack/services.ts`, `tests/e2e` | Panel web server and journey (section 4); "nine journeys" in `tests/e2e/playwright.config.ts` becomes ten |

Unchanged and confirmed: `catalog.spec.ts`, `catalog-sync.spec.ts` (its five categories are of its own city), `cookies-csrf.spec.ts` (picks up the four writes from the matrix), `permissions.spec.ts`, `completeness.spec.ts` (fails until the matrix has the operations), `dependencies.spec.ts`, `dev-start.spec.mjs` (limit 30 is enough), `env.spec.ts`, `CAT/test/integration/*.spec.ts`, the Storybook configuration (it already takes `apps/*/src/**/*.stories.tsx`), the citizen and portal stories and pacts.

## 4. E2E budget

**One journey**, `tests/e2e/src/admin-categories.spec.ts`: the platform admin signs in at the panel, opens City B, adds a category, disables it, deletes it after the 10 seconds, signs out.

Why an API test is not enough: the panel is a new application. Stories run with fake ports, contract tests exercise the API client only, and API tests write their own `Origin`. Nothing else shows that the built panel starts, sends the shared cookie through its proxy and is allowed by the new origin (a wrong `ADMIN_PANEL_URL` stops every write). It leaves City B as seeded. It needs a recovery code of the root admin kept by `tests/e2e/src/root.setup.ts` (a TOTP code just used by the setup can be refused), and the panel in `webApps`. Only this journey goes to the Playwright planner or generator. No journey for errors, conflicts or other roles.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` (includes `scripts/*.spec.mjs`), `pnpm test:contract` (also from a checkout without `pacts/`), `pnpm test:integration`, `pnpm test:api`, `pnpm test:e2e`, `pnpm test:storybook`, `pnpm build`. The broad run is due: two migrations, contracts, gateway, permissions.

During development: the named files, `CAT` and `CS` unit, `@msrp/contracts`, `@msrp/i18n`; all `CAT/test/integration` when the writer, pools or harness change.

## 6. Deliberate breaks

Once, after the tests are green: make the change, run the test, see it fail for that reason, revert, check `git diff`, record it in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | Admin transaction locks the city `FOR NO KEY UPDATE` | `admin-sync-race.spec.ts` (both orders: route missing) |
| 2 | The deletion transaction does not require the same `version` and disabled | `admin-delete-unclear.spec.ts` (d) |
| 3 | `>` instead of `>=` 10,000 ms; separately, `disabled_at` not set again on a second disabling | `deletion.spec.ts`; `admin-delete.spec.ts` |
| 4 | Any answer without `hasComplaints: true` allows deletion | `admin-delete-unclear.spec.ts` (`{}`, `"false"`) |
| 5 | CAT does not check the role | `admin-access.spec.ts`; matrix (executor, controller, portal admin) |
| 6 | Department change updates the category but not the routes, or moves every rule | `admin-change.spec.ts`, `routes.spec.ts` |
| 7 | Audit trigger removed | `admin-audit.spec.ts` (c) |
| 8 | Audit record written after the commit | `admin-audit.spec.ts` (b) |
| 9 | Submission save without `transaction_timeout`; same for `limitTransaction` of staff actions | `category-save-bound.spec.ts` |
| 10 | The new CS read accepts the gateway token | `category-read.spec.ts`, `gateway-bypass.spec.ts` |

## 7. Acceptance and specialist passes

Two disposable local stacks, one per tester, each with own databases (`*_acc_a`, `*_acc_b`), broker space, buckets and ports, `SEED_SECOND_CITY=true`, and its own PL made by `staff:create-admin`. Own residents, staff and categories with a tester marker; fewer than 10 complaints per resident and day. One browser profile per person. Credentials from environment variables. Testers do not run test suites.

| Tester | Criteria | Charters (`risk.md` 6) |
|---|---|---|
| `tester-a` | AC-01, AC-03, AC-05, AC-10, AC-NFR-01 | 4 (one browser, accounts, expiry), 5 (long and look-alike names, both languages) |
| `tester-b` | AC-02, AC-04, AC-06, AC-07, AC-08, AC-09, AC-11 (read the table) | 1 (disable, enable, delete beside residents and executors), 2 (districts and department change), 3 (upgrade, `complaint-service` stopped) |

### 7.1 Arrangements

| Criterion | How |
|---|---|
| AC-01 upgrade | Second worktree at `bec1d2e` with its `.env`; `infra:up`, migrate, seed, start, stop. In the new tree on the same volumes: `infra:up`, `db:migrate`, start CS, CAT, GW, panel. Check that `ALLOWED_ORIGINS` is as before |
| AC-01 session | N: request access, approve, set the password from the email, never sign in. `STAFF_SESSION_WARNING_SECONDS=1790`, restart `identity-service`, leave the page alone 15 s. Sign out at `:5174` in the same profile, then "Edit" or reload |
| AC-02 | `curl` with each cookie; directly at port 3007 and through 3000, with and without `x-msrp-service-token` from `.env` (read into a variable, never printed) |
| AC-03 | Second city from the seed; stop `catalog-service`, open the list, start it, "Try again" |
| AC-04 | `UPDATE district SET status = 'HIDDEN'` in geo, wait a minute, add, set `ACTIVE`, wait. New district: `INSERT` as `catalog-sync.spec.ts` does, then read `routing_rule` after a minute |
| AC-08 | Disable, then "Delete" at once (both dialogs within 10 s); wait 15 s. G: new category, submit, staff transfer it away. After a restart of CAT or a minute, the deleted initial category is still gone |
| AC-09 | Stop `complaint-service`, delete; start it, delete again. (c) and (d) are not tried by hand |
| AC-10 | Two profiles, both PL, both dialogs open before the first save (P-7); two POSTs are not tried by hand |
| AC-11 | `SELECT` in the catalog database; one `UPDATE`, `DELETE`, `TRUNCATE` each must fail |

### 7.2 Specialist passes (`risk.md` 4)
- **Security, narrow:** the five routes and the internal read as guest, resident, each staff role, blocked and signed-out admin, foreign origin, missing header, directly at CAT and CS with every other service token; extra fields, foreign department, markup and control characters in names, also in the emails; no token in logs; a `DELETE` with a manipulated `version`.
- **Accessibility, new screens only:** keyboard only; focus into, inside and out of each dialog, also when the button that opened it is gone; announced errors, conflicts and results; state not by colour; expiry warning; 360 px and 200% zoom; `uk` and `en`.
- **Performance:** none; the index check of 2.4 is enough.

## 8. Test data and environment

PostgreSQL, RabbitMQ, Redis, MinIO, Mailpit; the existing test database variables. New variables as spec 5.5. Unique `@example.test` addresses, no real personal data. Each test deletes only what is in its own disposable database, or what it created.

## 9. Gaps and SPEC-ISSUEs

**Settled on 2026-12-26 before the lock:** P-1 to P-12 are applied to the criteria and the specification as proposed.

Not automated: two versions of the services side by side (spec 5.6, upgrade by hand); clock difference between several CAT instances; a database that stalls inside a commit (the limit of spec 5.4); the content of the help article (read by a tester); a screen reader.

AC-09(c) is proved in two halves joined by the timing test (2.4), not by one run through both services. A one-run test would need a trigger in the shared API database and about 10 s for each of four cases.

To settle before the lock:

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| P-1 | AC-01 | After "Sign out" no address was asked for, so by spec 4.2 the second sign-in lands on the city list, not on City A | "PL lands on the categories of City A the first time and on the list of cities after signing in with the recovery code" |
| P-2 | AC-02, test conditions | EX-W, CTRL-A, PA-A without 2FA see "Two-step verification is needed", not "No access" | Add to the conditions: "EX-W, EX-E, CTRL-A and PA-A have 2FA set up." |
| P-3 | AC-03, test conditions | `db:seed` makes one city; `uk` is already the default | Add: "The stack is seeded with `SEED_SECOND_CITY=true`." In AC-03: "switches to `en` and back to `uk`" |
| P-4 | Test conditions, AC-04 | A district has to be added to the geo database, which the conditions forbid | Add to the allowed actions: "insert a district into the geo database of a disposable environment" |
| P-5 | AC-07 | (1) No complaint "of another category" is given for the transfer. (2) The open form of R2 does not read the list again after the category is enabled; it still holds the choice but does not show it | (1) Add to Given: "an `OPEN` complaint V1 of another category in a unit of EX-W". (2) "after enabling, a newly opened form offers the category, and R2's sending again from the kept form adds the complaint in the unit 'Road service' of West" |
| P-6 | AC-09(d) | A person cannot enable within the 1.5 s of the call | "and, by automated tests, (c) ...; (d) ..." |
| P-7 | AC-10 | After B's first 409 the list is read again (spec 4.4), so B has no old view left for "Disable" | "B's save gets 409 ...; a third window C, open since before A's change, then tries 'Disable' and gets the same" |
| P-8 | AC-11, spec 5.3 | "the routes for the department change": all routes or only the moved ones | "`routes` holds all routes of the category, before and after" |
| P-9 | AC-NFR-01 | After a deletion, and after disabling, the button that opened the dialog no longer exists, so focus cannot go back to it | "gives it back, or, when that button is gone, puts it on the heading of the screen" |
| P-10 | Spec 4.4 | The `uk` text of "Delete: text" lacks the second sentence of the `en` one, and AC-NFR-01 compares exactly | "{{name}} буде видалено назавжди. Цю дію не можна скасувати." |
| P-11 | Spec 5.4 | "A test states this relation" cannot be a unit test of one service | "A script test reads both constants and states the relation" |
| P-12 | Spec 5.7 | Rows of 3.2 are missing | Add them |

**Size:** 12 criteria, at the limit. Every one can be tested; no cut is needed for testing. If a smaller slice is wanted, the only clean seam is deletion (AC-08, AC-09, the internal read, migration `0004`, the two rows of AC-11 and AC-10 that delete).

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 1 (AC-05) | AC-01a to c, AC-06a, AC-07b, AC-08a, NFR-01b and c |
| integration | 9 (AC-01, AC-03, AC-04, AC-06, AC-08 to AC-11, AC-NFR-01) | AC-02b, AC-05b |
| contract | 0 | pacts of 2.1 |
| api | 2 (AC-02, AC-07) | AC-04b, AC-08c |
| e2e | 0 | one journey, AC-01e |
| acceptance-only | 0 | upgrade of AC-01 |
| **Total** | **12** | |

Acceptance check: `ui` 11 (all but AC-11), `automated` 1 (AC-11). Parts that are `automated` inside `ui` criteria: CSRF and internal address (AC-02), 9.999 s (AC-08), (c) and (d) (AC-09), two POSTs (AC-10). E2E budget: 1.
