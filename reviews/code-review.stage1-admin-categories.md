# Code review: stage1-admin-categories, round 1

**Verdict: PASS** (blockers 0, majors 0, minors 6)

Scope: working tree and untracked files against `bec1d2e`, without `reviews/` and generated types. Locked criteria: `guard.mjs verify` exit 0, intact.

## Blockers

None.

## Majors

None.

## What was checked against the high risks

| Risk | Result |
|---|---|
| R-1, deletion on an old answer | `category-admin.ts` `delete`: the final transaction locks the city and requires the same version and `DISABLED`. Every saved change raises the version. `disabled_at` is set, kept and cleared as in spec 5.3; an empty one counts as too early |
| R-2, the 10 seconds | Both writes that choose a category (submission `save`, `holdForStaff`) set `transaction_timeout` from the 4.8 s budget; the category is read without a cache during the request. `disabled_at` is taken after the city lock, within the 3 s limit. Only 200 with a boolean counts as an answer |
| R-3, synchronisation | `FOR UPDATE` on the city conflicts with the key-share lock of a new district. No lock-order cycle found. No HTTP call inside an admin transaction |
| R-4, routes | Category, routes and record in one transaction; a foreign or disabled department is refused |
| R-5, access | The catalog needs the gateway credential, an assertion for `catalog-service`, `STAFF` and the role. A route without a rule is refused. The new credential of `complaint-service` opens one read, and `credentialFor` names every kind |
| R-6, audit | A trigger refuses `UPDATE`, `DELETE`, `TRUNCATE`; the record is written in the same transaction |
| R-7, origin | Only the origin of `ADMIN_PANEL_URL` is added; an empty or non-http address stops the start |
| Migrations, upgrade tests | Additions only, journal times increase. The changed upgrade tests keep their assertions; the one for the deadline now checks both indexes |
| Panel | Return address limited to `/` and `/cities/<uuid>`; no 2FA setup call; signing out or in, also in another tab, clears admin data; focus goes to the heading when the button is gone |

## AC to test

"Can fail" is by reading the assertions and, where named, by the deliberate breaks in the run log. I did not repeat the breaks.

Short names: CIT = `services/catalog-service/test/integration`, CAT = `services/catalog-service/src/domain`, IT = `services/complaint-service/test/integration`, AP = `apps/admin-panel/src`, API = `tests/api/src`.

| AC | Planned layer | Test found | Can fail |
|---|---|---|---|
| AC-01 (P1) | integration | `scripts/env-file.spec.mjs:129`, `services/api-gateway/src/origins.spec.ts:6`, `AP/session.spec.ts:50-160`, `AP/sign-in.stories.tsx:204`, `CIT/upgrade-rows.spec.ts:6`, `tests/e2e/src/admin-categories.spec.ts:8` | yes |
| AC-02 (P1) | api | `API/permissions/matrix.ts:215`, `API/gateway-bypass.spec.ts:131` and `:149`, `CIT/admin-access.spec.ts:53`, `IT/service/category-read.spec.ts:83`, `AP/sign-in.stories.tsx:116` | yes, breaks 5 and 10 |
| AC-03 | integration | `CIT/admin-reads.spec.ts:20-54`, `AP/categories.stories.tsx:48` and `:96`, `AP/cities.stories.tsx:45` | yes |
| AC-04 | integration | `CIT/admin-add.spec.ts:23`, `CIT/admin-sync-race.spec.ts:35` and `:57`, `API/admin-categories.spec.ts:84` | yes, break 1 |
| AC-05 | unit | `CAT/category-texts.spec.ts:4-40`, `CIT/admin-input.spec.ts:44-111`, `AP/category-form.stories.tsx:160-172` | yes |
| AC-06 | integration | `CAT/routes.spec.ts:21`, `CIT/admin-change.spec.ts:22`, `AP/category-form.stories.tsx:74` | yes, break 6 |
| AC-07 (P1) | api | `API/admin-categories.spec.ts:84` (API-14), `AP/last-enabled.spec.ts:10`, `CIT/admin-change.spec.ts:56`, `AP/categories.stories.tsx:115` and `:134` | yes; see minor 6 |
| AC-08 | integration | `CAT/deletion.spec.ts:14`, `CIT/admin-delete.spec.ts:20-68`, `IT/service/category-read.spec.ts:50-73`, `API/admin-categories.spec.ts:136`, `AP/categories.stories.tsx:195` | yes, break 3 |
| AC-09 (P1) | integration | `CIT/admin-delete-unclear.spec.ts:36-86`, `IT/faults/category-save-bound.spec.ts:90` and `:101`, `scripts/deletion-timing.spec.mjs:18` | yes, breaks 2, 4, 9 |
| AC-10 | integration | `CIT/admin-concurrency.spec.ts:17-66`, `AP/categories.stories.tsx:217` | yes |
| AC-11 | integration | `CIT/admin-audit.spec.ts:19`, `:87`, `:111` | yes, breaks 7 and 8 |
| AC-NFR-01 | integration | all panel stories with the runner (uk/en, 360/1280, axe), `packages/i18n/src/complaint-texts.spec.ts:56`, `scripts/help.spec.mjs:34` | yes |

Test integrity: no assertion removed or loosened, no skip, no added retry. One E2E journey, within the budget.

## Minors (do not affect the verdict)

1. **`apps/admin-panel/src/categories.tsx:128-137`, two enablings at once.** `enabling` holds one ID. Press "Enable" on A, then on B before A is answered: A's button is active again. A second press on A sends the old version and shows "The category has changed in the meantime. Nothing of yours was saved", although A was enabled. Confidence high (reading). Suggestion: keep a set of IDs.
2. **`apps/admin-panel/src/categories.tsx:116`, failed refresh after a saved change.** If reading the list again fails, `invalidateQueries` does not reject and the old rows stay under "Category disabled: ...". The row still says "Enabled", and its next change gets 409. Confidence high (reading). Suggestion: show the list error in this case.
3. **`apps/admin-panel/src/categories.tsx:95-103`, comment and code differ.** The comment says that the focus is checked after the message and after the new list, but the effect depends on `last` only. Behaviour is right: in the built stories the heading had the focus in 18 of 18 runs, half with a slowed processor. Suggestion: correct the comment.
4. **`apps/admin-panel/src/screens/confirm-dialog.tsx:19`, 503 always says "Nothing was deleted".** The catalog also answers 503 when its own database fails. If the connection is lost during the commit, the category may be gone. A repeat then says "This category no longer exists." Confidence medium. Rare; accept or note.
5. **`services/api-gateway/src/catalog-admin.controller.ts:45`, shape before session.** A guest with an ID that is not a UUID gets 400, while spec 5.2 puts the session first. Nothing is disclosed, and the media and complaint controllers do the same. Confidence high.
6. **`tests/api/src/admin-categories.spec.ts:120`, W1 is taken but not resolved after the disabling.** AC-07 says that it can be resolved. A new check of `category.enabled` in `StaffActions.close` would not be noticed by this test. The code has no such check today, and I did not search every existing closing test. Suggestion: `resolved(executor, w1)` after "take".

## Checks that I ran (all tests passed)

- `catalog-service`: `test/integration/admin-*` 70 tests in 10 files; `upgrade-rows` 1; unit 73.
- `complaint-service`: `category-read` 5, the three `upgrade-rows` files 1 each, `category-save-bound` 4.
- `api-gateway` unit 175; `admin-panel` unit 29 and `tsc` (exit 0); `i18n` 8; scripts `deletion-timing`, `env-file`, `help` 17.
- Focus probe over the existing Storybook build (built after the last change of the panel): stories `disabled`, `enabled`, `deleted`, `changed`, `gone`, 30 page loads, no page error.

## Not run, not reviewed

- Not run: API and E2E suites, contract tests, the full Storybook runner with axe, lint, builds, the full regression. For these only the code was read.
- Not checked: two versions of the services side by side, clock difference between instances, a database that stalls inside a commit (the stated limit of spec 5.4), a screen reader.
- `pnpm-lock.yaml` was only skimmed. Generated types were left out as asked.
