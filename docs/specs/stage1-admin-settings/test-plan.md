# Test plan: stage1-admin-settings (slice 8b-1)

Base: commit `b86b514`. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, `docs/app-core/TESTING.md`, the code and the existing tests. Nothing was run for this plan; statements about the code come from reading it.

Q-2 to Q-5 (D-02 to D-05) were confirmed by the human with the approval of 2026-12-26. Ranges, sentences and requirement wording below follow the proposals; `spec.md` 3.1 lists what another answer changes.

Short names: CAT = `services/catalog-service`, CS = `services/complaint-service`, MS = `services/media-service`, GW = `services/api-gateway`, AP = `apps/admin-panel`, CIT = `CAT/test/integration`, API = `tests/api/src`.

## 1. Layer map

The layer after the ID is the one of the criterion (used in the counts); a letter marks a part that needs its own layer. "Integration" covers a service with its real database and, for the panel, the Storybook component tests.

Three new CAT files (`Harness.create` once per test, so related cases share one test where they can): **reads** = `CIT/admin-settings-reads.spec.ts`, **change** = `CIT/admin-settings-change.spec.ts`, **races** = `CIT/admin-settings-races.spec.ts`. One new API file: `API/admin-settings.spec.ts`. New stories: `AP/src/settings.stories.tsx`.

| AC-ID, layer | Parts: behaviour, layer, file and arrangement | Why this layer | Acceptance check |
|---|---|---|---|
| AC-01, api | a: both operations, six actors; API `permissions/matrix.ts`; PL reads and saves in the own city and the public path is 404 for PL, in `admin-settings.spec.ts`. b: each refused caller, no-credential and wrong-assertion callers at CAT, unknown and **unpublished** city; every `PUT` wants `resolutionHours` 720, so "nothing changes" can fail; change. c: CSRF and direct calls; API `cookies-csrf.spec.ts` (from the matrix), `gateway-bypass.spec.ts`. d: a requested settings page survives sign-in; unit, `AP/src/session.spec.ts`. e: "No access" on that page; Storybook on the real route table | The matrix proves who is refused; a snapshot with a real change wanted proves that nothing is written | `ui`; CSRF `automated` |
| AC-02, integration | a: three groups in order with their sentences (accessible description of the group), units, hints, links with "Settings" current, loading, unknown and unpublished city, failed read and "Try again"; Storybook. b: `GET` returns the seven stored values, also 36, 1500000, 500 and above 256 MB without a cut, `no-store`, 503 without a row; reads. c: **the page keeps an odd value**: stored values to fields and back to `wanted` (empty means the stored value, 0 and 500 stay); unit, `AP/src/settings-form.spec.ts`; one story with the two "Odd value" hints where only the window is changed and the spy gets `wanted` with 36 h and 1500000 bytes. d: the save succeeds, the other six rows keep value and row version (`snapshot` has `xmin`), the record names the window only; change | Page states are component behaviour; "never rewritten" needs the database (R-3) | `ui` |
| AC-03, integration | a: both sets of values saved and read back in stored units, `updated_by` and `updated_at` from the harness clock, city B unchanged, third save changes no row and writes no record; then `limits`, `file-limits` and `submission-rules` give the new numbers **in the next request**; change. b: days and MB in the fields, "Saved" with the city name, values read again (read count up), "Save" pending and a second press sends nothing; Storybook | Storage and the three readers of one service; conversion of units is page behaviour | `ui` |
| AC-04, integration | a: every value of the criterion at both bounds and one step outside, not a whole day or MB; a changed field is checked, an unchanged one is not; no cross-field rule; unit, `CAT/src/domain/city-settings.spec.ts`, **against literal numbers**, not the constant of `contracts`. b: every call of the criterion with status and `errors`, the extra field, two wrong fields together, order of checks; each call with the valid change beside it; change. c: page check (`366`, `7,5`, `7.5`, `-1`, `abc`, empty, spaces, leading zeros); unit, `settings-form.spec.ts`. d: texts at the fields, focus on the first wrong one, typed values kept, nothing sent; the same for a server 400; Storybook | Boundaries are pure rules; `errors` and "stores nothing" need HTTP and the database (R-1) | `ui`; hand-made bodies `automated` |
| AC-05, api | N0 before the change, then N, W1 transferred, W2 reopened, each at once after the `PUT`; API `admin-settings.spec.ts`, own city, one test with AC-06 | The value goes from catalog to complaint-service; only the running chain shows that. Which complaint gets a deadline is already proved in CS | `ui` |
| AC-06, api | a: C1 closed before the change keeps 168 h, C2 closed after it has 720 h; same test as AC-05. b: **C0 without a stored end** follows the present window in both directions: existing CS `moderation/reopen-window.spec.ts` AC-22, rerun, not copied | a as above; b is complaint-service alone | `ui` |
| AC-07, api | Daily limit 2 refused, 3 accepted; photos and videos 2: submission and closing with 3 photos refused, with fewer accepted, S keeps 3; `limits` gives the new counts to a new form; same file, one test. Refusal details (nothing saved, files usable) are already proved in CS `daily-limit` and `submit-refusals` | Effect across three services | `ui` |
| AC-08, api | Upload permitted before the change; 1 MB and 2 MB: the three requests of resident and executor; earlier file completed, `READY`, submitted; 20 MB then permits 15,000,000 bytes; same file, one test | Catalog value to media-service; the cap and boundary logic is already in MS `upload-limits.spec.ts` | `ui` |
| AC-09, integration | a: stale `seen` 409, also when `wanted` equals the stored values; two changes at once, one 200, one 409; race of 2.4. b: **the page keeps the `seen` of the filling**: a background read returns other values, typed text stays, "Save" sends the old `seen`; 409 message, current values fill the form, focus on the heading, second save sends the new `seen`; Storybook | Locks live in the database; `seen` is panel state (R-3) | `ui`; simultaneous calls `automated` |
| AC-10, integration | a: one row with actor, city, `SETTINGS`, `changed`, clock time, the two changed keys only; none for unchanged, refused, stale; change. b: a trigger makes the record fail: 503, no setting differs; the same request succeeds after the trigger is dropped. c: `0003` on a database of the previous version with category and department records: they stay, one settings save writes a record, `UPDATE`, `DELETE`, `TRUNCATE` of it are refused; `CIT/upgrade-rows.spec.ts` | Nothing is on a screen (R-8) | `automated` |
| AC-NFR-01, integration | a: stories of every state of 4.4, `uk` and `en`, 360 and 1280 px (test runner: axe, overflow, wrong language), keyboard only, names, hints and errors as descriptions, messages in a live region, focus after save, 409, wrong value and general failure; **position checks at 360 x 640** (2.3). b: texts of 4.4 exactly; unit, `packages/i18n/src/complaint-texts.spec.ts`. c: `settings.md` in both languages, roles, ten points of 5.7 by headings and numbers; `scripts/help.spec.mjs` | Component behaviour and files | `ui` |
| AC-NFR-02, acceptance-only | One run on a disposable stack with real processing tools (7.3) | A capacity of the machine and the tools at two sizes; minutes of work and about 300 MB of files, too heavy for a suite | `ui`, by the performance `nfr-tester`, not `tester-a` |

Spec rules without a criterion go into the named files: a repeated submission after a lowered limit (existing CS `repeats.spec.ts`), a switched-off city (change, 404 and rows unchanged), 502 and 503 (shared forwarding and database tests, no new case).

## 2. Support code and proof rules

### 2.1 Contract
Pacts: `GET` and `PUT` in `AP/test/contract/consumer.spec.ts` (400 `wanted.maxPhotos`, 409 `VERSION_CONFLICT`, 404) and `GW/test/contract/catalog.consumer.spec.ts`; provider states in both provider specs and `catalog-stub.ts`.

### 2.2 Helpers
- `CIT/admin-support.ts`: `settings`, `putSettings`, and `saved(over)` (a change with the current values as `seen`). `Harness.snapshot` already covers `setting` and `catalog_audit_log`; `limits`, `fileLimits` and the `submission-rules` call exist.
- `AP/src/story-kit.tsx`: a fake settings API that keeps what it is told; `answerAs` also answers the read.
- API: `ownCity()`, `unitCount`, `member`, `photoInCity`, `submitted`, `resolved`, `reopened`, `done`, `stored`. `requestUpload` of `fixtures/media.ts` sends city A for a resident: add an optional city ID, default unchanged.

### 2.3 Window size for position checks
No story sets a window size today, and the test runner changes widths only after `play`. Add to `packages/ui/.storybook/test-runner.ts` a `preVisit` that applies a story parameter (360 x 640) through `getStoryContext`; stories without it are unaffected. The `play` first asserts `innerWidth` 360 and `innerHeight` 640, so a runner that ignores the parameter fails. Used for: failed save (focused button in the window), saved and 409 (heading focus and message in the window), wrong value in the last field.

### 2.4 Race
`closeGate` on `catalog_audit_log` and `waitingOr(h, 2, …)`, no sleeps: the first change is held after its record, the second waits for the city row. Both send the same `seen` and different `wanted`. Expected: 200 and 409, one record, only the values of the first. Again with the same `wanted`: 200 and 409.

### 2.5 Proof that the arrangement was used
| Claim | Proof in the same test |
|---|---|
| Stores nothing | The refused call carries a valid change; `snapshot` before and after; at the end that valid change alone is sent and is stored |
| 409 | The first save is read back as stored; after the 409 the same wish with the current `seen` succeeds, so only `seen` was wrong. Story: the read count rose and the fake really returned other values before "Save" |
| Record cannot be written | The trigger is shown to fire (503), and the same request succeeds without it |
| Applies at once (API) | The old value is shown to apply first (N0 gets 336 h, the third complaint is refused at 2, 1,048,577 bytes are permitted before the change); the `PUT` answers 200 with the new values; the next call is made without `expect.poll` |
| Odd value kept | The read shows 36 and 1500000 before the save |
| Second press sends nothing | The first press is pending (answer held) and the call count is 1 |

### 2.6 Focus when the control is gone
The page has no dialog. "Save" or "Try again" can still disappear under the focus: (1) the save succeeds and the read after it fails; (2) a save finds the city unpublished; (3) "Try again" succeeds. Story for each, with the focus on the heading of what is then shown. `spec.md` 4.4 and AC-NFR-01 say this since W-1 was settled.

### 2.7 API file
`admin-settings.spec.ts` goes into `CHANGE_CATALOG` (project `catalog-sync`), with `ownCity()`; wait for `unitCount` 10. **No setting of city A or B is changed.** `beforeEach` saves the initial values, so a failed test leaves no limit for the next. Three tests: AC-05 with AC-06 (and the short PL part of AC-01), AC-07, AC-08. Separate residents per test; the complaint clock is not moved.

## 3. Existing tests and scripts

No assertion is removed or loosened.

### 3.1 Would break, or would stop proving what they say

| File | Change |
|---|---|
| `API/permissions/matrix.ts` | `GET /admin/cities/{cityId}/settings` (200) and `PUT` with `{}` (400), `PLATFORM_ONLY`. Without them `completeness.spec.ts` fails. `{}` writes nothing in city A |
| `API/permissions/permissions.spec.ts` | `criterion()` would label the new refusals `stage1-admin-categories AC-02`: add a `settings` line before the general `/admin/` one |
| `API/gateway-bypass.spec.ts` | Add the path to `ADMIN_PATHS` (else the identity-service test calls it there); `toHaveLength(11)` becomes 13 |
| `tests/api/playwright.config.ts` | New file in `CHANGE_CATALOG` |
| `GW/test/contract/catalog-stub.ts` | `itemAt` would answer a settings path with a category, wrapped in a list for `GET`: a branch of its own for both methods, and the new states |
| `GW/test/contract/catalog.consumer.spec.ts`, `AP/test/contract/consumer.spec.ts`, `CAT/test/contract/provider.spec.ts` | As 2.1 |
| `AP/src/session.spec.ts` | The settings address; without it the `CITY` pattern of `paths.ts` sends it to `/` |
| `AP/src/story-kit.tsx` | As 2.2 |
| `packages/i18n/src/complaint-texts.spec.ts` | New entry for 4.4: `admin.settings` and the reused keys of the table, Ukrainian column first; `admin.settings` left out of the 8a-1 entry |
| `scripts/help.spec.mjs` | New test (AC-NFR-01c) |
| `packages/ui/.storybook/test-runner.ts` | 2.3 |

### 3.2 Audit constraint
`CIT/upgrade-rows.spec.ts` rebuilds `catalog_audit_log_entity_type_check` for older versions and removes journal rows by time, so `0003` is replayed by both existing tests: they should pass unchanged, and a `0003` that cannot be replayed after `0002` fails them. No existing assertion expects `SETTINGS` to be refused.

### 3.3 Expected unchanged, rerun only
CIT `limits`, `file-limits`, `submission-rules`, `initial-data`, `sync` (values never overwritten), `public-reads`, `admin-*-audit`; API `catalog.spec.ts` (public 404 and limits of the seeded cities); CS `daily-limit`, `repeats`, `routing`, `moderation/reopen-window`; CS `domain/submit` and `transitions`; MS `upload-limits`, `domain/limits`; `GW/src/app.spec.ts` (reads `CATALOG_ADMIN_ROUTES` and OpenAPI); category, department and routing stories (they check single links, so a fourth does not break them; the runner checks them at 360 px with four links); `tests/e2e/src/admin-categories.spec.ts`.

## 4. E2E budget

**Zero new journeys, no extension.** `WholePanel` renders the route table that `main.tsx` uses, so link, address, sign-in return and "No access" are proved by stories; the gateway prefix is already used by the existing panel journey, and the API tests prove the effect on residents and staff. No Playwright planner or generator work.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract` (also without `pacts/`), `pnpm test:integration` (the script keeps the database-heavy services apart; do not join the runs), `pnpm test:api`, `pnpm test:e2e`, `pnpm test:storybook`, `pnpm build`. The broad run is due: contracts, gateway, permission matrix, migration, test runner.

During development: the named files, CAT unit, `@msrp/contracts`, `@msrp/i18n`; all of `CIT` if the migration, admin helpers or harness change.

## 6. Deliberate breaks

Once, after the tests are green: make the change, see the test fail for that reason, revert, check `git diff`, record it in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | One upper bound off by one step (photo 51 MB) | `city-settings.spec.ts` |
| 2 | Every field is range-checked, also an unchanged one | save beside an odd value (change) |
| 3 | All seven rows are written on each save | `xmin` of the other rows (AC-02d) |
| 4 | Valid fields are saved although another is wrong | AC-04 cases with the valid change |
| 5 | `seen` not compared | stale cases; two changes |
| 6 | Rows read before the city lock | two changes at once |
| 7 | "Same values" checked before `seen` | wanted equals current with a stale `seen` |
| 8 | Record written after the commit | AC-10b |
| 9 | `0003` not in the journal | AC-10a, upgrade test |
| 10 | No role check on the new operations | access case of change; matrix |
| 11 | An empty or odd field is sent as 0 or rounded | `settings-form.spec.ts`; AC-02 story |
| 12 | `7,5` parsed as 7 | `settings-form.spec.ts`; AC-04 story |
| 13 | `seen` taken from the latest read at "Save" | AC-09b story |
| 14 | No focus move after save and 409 | AC-09b and AC-NFR-01 stories |
| 15 | Failed save scrolls the button out of the window | 360 x 640 story |
| 16 | `toPanelPath` not extended | `session.spec.ts` |
| 17 | `catalog-service` answers the readers from a cache | AC-03a next-request reads; API AC-05 |

## 7. Acceptance and specialist passes

Each tester gets a disposable copy of its own (own databases, broker space, buckets, ports, `SEED_SECOND_CITY=true`, own PL), **with a reset to a fresh seed**, run before each criterion, so no tester shares a city and none has to restore values. A control page: API calls as a chosen person (also uploads: request, send, complete), change rows of `setting`, change `closed_at` and `reopen_until` of one complaint, read tables, stop and start a service. Standard processing limits (`MEDIA_*_TIMEOUT_SECONDS` unset). One browser profile per person. Testers run no test suites.

| Tester | Criteria | Charters (`risk.md` 6) |
|---|---|---|
| `tester-a` | AC-01, AC-02, AC-03, AC-04, AC-09, AC-NFR-01 | 3 (two admins, unsaved input), 4 (typing on a phone) |
| `tester-b` | AC-05, AC-06, AC-07, AC-08 | 2 (lowered limits under open forms), 5 (shorter then restored times), 1 (forms at 20 photos and 5 videos; small files) |
| performance `nfr-tester` | AC-NFR-02 | none |

AC-10 is not tried by hand.

### 7.1 Arrangements

| Criterion | How |
|---|---|
| AC-01 | Calls as each actor, once without `x-msrp-csrf`; read `setting` and `catalog_audit_log` before and after |
| AC-02 | Stop `catalog-service`, open the page, start it, "Try again". Change the three rows by the control page only after the first part |
| AC-03 | Read the values by API call after each save and reload; read city B |
| AC-04 | Calls by the control page with `seen` copied from a fresh `GET`; compare rows after all of them; then the page part |
| AC-05 | Create W1 and W2, close W2 with a photo, then set 30 days. Read `due_at`, `submitted_at` and the reopening time from the tables |
| AC-06 | Close C1; make C0 by the control page (10 days ago, no end); first try; set 30; close C2; second try |
| AC-07 | S is by R2, not R1 (R1 must have exactly 2 today). Upload the three evidence photos before lowering. Open a new form for the last line |
| AC-08 | Request and send the 3,000,000-byte upload first, change the sizes, then `complete`, all within 15 minutes. Files of exact sizes are made in the tester's work folder (padded JPEG and MP4), not in the repository |
| AC-09 | Two profiles, both PL. In B use a second tab and come back: two windows side by side may not trigger a re-read. Confirm in the network log that B read again before "Save" |
| AC-NFR-01 | 360 px in `uk` and `en`; 360 x 640 for the failed save: stop `catalog-service`, save. Conflict by a save in another profile |

### 7.2 Specialist passes (`risk.md` 4)
- **Accessibility, narrow:** the settings page and its link; labels with unit and range; errors tied to fields; group sentences read with their group; conflict and success announced; keyboard; 360 px in `uk` and `en` with four links. Not other pages or open remarks of 8a unless repeated worse.
- **Performance, narrow:** 7.3.
- **Security:** none, unless the diff touches `access.ts`, gateway session or CSRF code, `identity-service`, CS or MS.

### 7.3 AC-NFR-02
- **Where:** the performance pass only, on a disposable copy of its own, after the other work on that machine has stopped. Values set through the page. No file is added to a suite, `package.json` or CI, so the normal suites are not slower.
- **Files:** made with the media tools container into the session scratchpad, **outside the repository**, never committed. Real encoded content, not padded: a JPEG of 90 to 100 megapixels with noise, and 4K HDR video of 290 to 300 s at the bit rate that gives the size (R-2). Record the commands, sizes and dimensions in the report, so that the files can be made again.
- **How long:** one run. The processing limits bound each large file (photo 60 s; video: scan 120 s, conversion 20 minutes). The earlier media report measured 186 s for the conversion of a 100 MB 4K video on the developer machine; 256 MB is not measured here. Time to make the files is not known. Take the figures from the separate measurement that the orchestrator is running.
- **Relation to that measurement:** it decides early whether the maxima of Q-2 can stay (OI-3). It does not replace AC-NFR-02, which also needs the values set through the page that does not exist yet.
- **Record:** scan and conversion time against the limits, peak memory, work folder; the 25-file complaint on the author's own page (W-2).

## 8. Test data and environment

PostgreSQL, RabbitMQ, Redis, MinIO, Mailpit, ClamAV, the media tools image and the existing test variables. No new setting, role or stub; one migration (`0003`). Unique `@example.test` addresses. Tests delete only what is in their own disposable database; the API file switches its city off with `close()`.

## 9. Gaps and SPEC-ISSUEs

All 12 criteria can be tested. None needs a change of behaviour to be testable. Wording to settle before the approval:

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| W-1 (settled before the approval) | spec 4.4 (AC-NFR-01) | No focus target when "Save" or "Try again" disappears: failed read after a successful save, unknown city found by a save, successful "Try again" | "In these cases the focus moves to the screen heading; after a failed read the error with 'Try again' is shown." Without an answer the stories of 2.6 assume this |
| W-2 (settled before the approval) | AC-NFR-02 | "its page shows them": a public page does not show files before moderation | "… and the author's page of the complaint shows them" |
| W-3 (settled before the approval) | AC-NFR-02 | Sizes and megapixels can be reached by padding, which would not test the capacity | "… files with real picture and video content, without padding" |

Not automated: the capacity of AC-NFR-02; the order of deployment and a rollback (spec 5.3); a screen reader; the help beyond headings and agreed numbers; a request under way at the moment of a save (the 5 seconds of 4.3); queued uploads that outlast their 15 minutes and the daily capacity of conversion (R-5, R-6, OI-4).

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 0 | AC-01d, AC-02c, AC-04a and c, NFR-01b and c |
| integration | 6 (AC-02, AC-03, AC-04, AC-09, AC-10, AC-NFR-01) | AC-01b, AC-06b (existing) |
| contract | 0 | pacts of 2.1 |
| api | 5 (AC-01, AC-05, AC-06, AC-07, AC-08) | |
| e2e | 0 | none |
| acceptance-only | 1 (AC-NFR-02) | |
| **Total** | **12** | |

Acceptance check: `ui` 11 (10 by `tester-a` and `tester-b`, AC-NFR-02 by the performance pass), `automated` 1 (AC-10). Parts that are `automated` inside `ui` criteria: CSRF (AC-01), hand-made bodies (AC-04), simultaneous calls (AC-09). E2E budget: 0.
