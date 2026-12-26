# Test plan: stage1-admin-reasons (slice 8b-2)

Base: commit `176750b`. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, `docs/app-core/TESTING.md`, the code and the existing tests. Nothing was run for this plan; statements about the code come from reading it. Section 9 lists wording to settle before the approval; the plan assumes the proposed wording.

Short names: CAT = `services/catalog-service`, CS = `services/complaint-service`, NS = `services/notification-service`, GW = `services/api-gateway`, AP = `apps/admin-panel`, CIT = `CAT/test/integration`, API = `tests/api/src`.

## 1. Layer map

The layer in the table is the main one of the criterion (used in the counts); parts in other layers are named in the file column. "Integration" covers a service with its real database and, for the panel, the Storybook component tests.

New files: **rules** = `CAT/src/domain/rejection-reason.spec.ts`; **reads** = `CIT/admin-reason-reads.spec.ts`; **change** = `CIT/admin-reason-change.spec.ts`; **races** = `CIT/admin-reason-races.spec.ts`; **api** = `API/admin-reasons.spec.ts`; **stories** = `AP/src/reasons.stories.tsx`.

| AC-ID | Behaviour | Layer | Why this layer | Planned location | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Only the platform admin; no code, no new public field | api | The matrix proves who is refused on the running chain | `API/permissions/matrix.ts`; reads (unpublished city, direct calls); `AP/src/session.spec.ts`; stories | `ui` |
| AC-02 | Page, links, states | integration | Component states and the real route table | stories; reads (order, disabled ones, pages); `AP/src/api.spec.ts` | `ui` |
| AC-03 | An added reason reaches both emails and every view | api | The code crosses catalog, complaint and notification services; only the running chain shows a lost email | api; rules | `ui` |
| AC-04 | Text and duplicate rules | integration | 400 and 409 with `errors`, "nothing changes", uniqueness in the database | change; rules; stories | `ui` |
| AC-05 | Rename: new name later, old copy kept | api | Catalog name to the stored copy of a complaint | api | `ui` |
| AC-06 | Disable, refused rejection, enable | api | A disabling must stop `CS` at once | api; stories | `ui` |
| AC-07 | One reason stays enabled | integration | The rule lives in the city lock | change; races; rules; stories | `ui` |
| AC-08 | Stale, unchanged and simultaneous saves; messages | integration | Locks in the database; version and message are panel state | change; races; stories | `ui` |
| AC-09 | Upgrade, synchronisation, old inserts, code check | integration | Migration and database | `CIT/upgrade-rows.spec.ts`; `CIT/initial-data.spec.ts` | `automated` |
| AC-10 | Audit record | integration | Nothing is on a screen | change; `CIT/upgrade-rows.spec.ts` | `automated` |
| AC-NFR-01 | Texts, 360 px, keyboard, axe, help | integration | Component behaviour and files | stories; `packages/i18n/src/complaint-texts.spec.ts`; `scripts/help.spec.mjs` | `ui` (help and axe by the automated tests) |

### 1.1. Test titles

`A01` below stands for `stage1-admin-reasons AC-01`, and so on; titles in the files use the full form with the requirement IDs.

| File | Titles |
|---|---|
| rules | `A03 NOT-03: the code of an added reason fits the database check and complaint.rejected.v1` (also: two codes differ; the `added-<uuid>` form and a code with `-` fail `parseEvent`; the four initial codes pass); `A04 D-06: a name is cleaned, 2 to 80 code points, unique for each language, disabled ones included`; `A07 D-02: the last enabled reason cannot be disabled`; `A08: a change that changes nothing is not a change` |
| reads | `A01 ADM-08: the admin sees every reason in order, with no code, and the public list gains no field`; `A01: nobody but a signed platform admin, at catalog-service too`; `A01: a switched-off city has no admin operations and keeps its public list`; `A02: cursor and limit give every reason once, in order` |
| change | `A04: each wrong name is refused at its field and stores nothing`; `A04: exact limits and extra spaces are stored cleaned; city B is separate`; `A07: disabling the last enabled reason is refused, also beside a new name`; `A07: a city with none enabled can rename, enable and add`; `A08: stale, unchanged and unknown changes write nothing`; `A10 ADM-10: one record for each saved change, none for a refused one`; `A10: without the record nothing changes` |
| races | `A07: of two disablings of the last two reasons one succeeds`; `A08: of two additions of one name one succeeds`; `A08: of two changes with one version one succeeds`; `A04: two additions of different names both stand last, in different places` |
| api | `A03 LIF-07 NOT-03 HIS-07: a rejection with an added reason reaches the author and a follower`; `A05 A06 HIS-06: a renamed reason is used from then on, a disabled one is refused, earlier complaints keep their copy` |
| `CIT/upgrade-rows.spec.ts` | `A09 spec 5.4: reasons of the previous version stay, get IDs, and its inserts still work`; `A10: records of the previous version stay, and reasons can be recorded` |
| `CIT/initial-data.spec.ts` | `A09 DF-01: the synchronisation keeps a renamed, a disabled and an added reason` |
| stories | `Shown`, `Loading`, `Empty`, `Failed`, `UnknownCity`, `UnpublishedOnSave`, `NoAccess`, `AfterSignIn`, `Links`, `Added`, `FieldErrors`, `ExactLimits`, `Renamed`, `SavedUnchanged`, `DisableCancelled`, `Disabled`, `LastEnabled`, `Enabled`, `EnableFailed`, `ChangedMeanwhile`, `AlreadyGone`, `LostAnswer`, `ReadAgainUnderDialog`, `MessageGoesOnNextAttempt`, `FocusWhenButtonGone`, `KeyboardOnly`, `LongNames`, `Saving` |

### 1.2. What each part must show

- **AC-01.** `PUT` calls of refused callers carry a valid change, so "nothing changes" can fail. The public answer has exactly `code` and `name`. The admin items have exactly `id`, `name`, `enabled`, `version`.
- **AC-03.** In a city of its own: add a reason, read its code from the public list (it matches `^[A-Z0-9_]{1,64}$`), reject a shown and followed complaint with it, and find the author's email with `Причина: <name uk>` and the follower's (locale `en`) with `Reason: <name en>`, both without the comment; own page, followed view and staff card show the name. The follower's email proves that `NS` accepted the event.
- **AC-05 and AC-06.** C1 rejected with "Duplicate"; rename; C2 rejected with the same code carries the new name; C1 keeps the old one on own page and staff card. Disable "Spam": the public list drops it, a rejection with `SPAM` gets 400 for `reason` and the complaint is unchanged; enable; the same request succeeds. No `expect.poll` between a `PUT` and the next call.
- **AC-09.** (a) The database is made as before (drop `id`, `version`, the code check, restore the audit check, remove the journal rows after 1798293600000); two cities, one reason disabled by hand. After the migration every row equals the old one plus a distinct `id` and `version` 1; `GET` public list and `submission-rules` equal the earlier answers; a second run changes nothing. (b) With the reasons of one published city removed by SQL, run the insert exactly as `giveInitialData` writes it today (copied into the test as text, not imported); the four rows get IDs and one is renamed through the admin API. (c) Insert of `added-1` is refused. (d) Rename, disable, add, synchronise twice: `snapshot` unchanged.
- **AC-08, panel.** `ReadAgainUnderDialog`: with text typed in the dialog the fake changes name and version, the story sends the window events `offline` and `online`, asserts that the read count rose, then saves: the call carries the old `version` and the typed text is still there.

## 2. Placement rules and support code

- Rules and the code form are unit tests; database, locks and audit are integration; page states are stories; cross-service effects and access are API. A check is not repeated at a second layer. No case is added to `CS`, `NS` or the service portal.
- **Contract.** `AP/test/contract/consumer.spec.ts` (list, add, change; 400, 409 `REUSED`, 409 `enabled`, 409 `VERSION_CONFLICT`, 404) and `GW/test/contract/catalog.consumer.spec.ts`; states in both provider specs. No state leaves a city without an enabled reason.
- **CIT helpers** (`admin-support.ts`): `reasons`, `seeReason(name)`, `postReason`, `putReason`, `addedReason`. `Harness.snapshot` already covers `rejection_reason` and `catalog_audit_log`.
- **Races:** `closeGate` on `catalog_audit_log` and `waitingOr(h, 2, …)`, as `admin-settings-races.spec.ts`; no sleeps.
- **Stories:** `fakeReasons` in `AP/src/story-kit.tsx`, which keeps what it is told; `answerAs` also answers the list. `LongNames`: 80 characters without a space, checked by the existing runner at 360 and 1280 px in both languages.
- **API file:** in `CHANGE_CATALOG` (project `catalog-sync`), `ownCity()`, wait for `unitCount` 10, own executor, portal admin and residents, `close()` at the end. **No reason of City A or B is changed**: added reasons cannot be deleted, and other suites reject with `SPAM` and `DUPLICATE` in City A. Names carry a run marker.

### 2.1. Proof that the arrangement was used

| Claim | Proof in the same test |
|---|---|
| Stores nothing | The refused call would change something; `snapshot` before and after; where possible the same wish then succeeds with the fault removed |
| 409 last enabled | Three reasons are read as disabled first; after enabling another one the same request succeeds |
| Record cannot be written | A trigger makes it fail (503), and the same request succeeds after the trigger is dropped |
| Race | `untilWaiting` sees both requests before the gate opens |
| Old inserts work | The rows are absent before the insert and four have IDs after it |
| Old name kept | The new name is read from the public list first |
| Read again under a dialog | The read count rose before "Save" |

## 3. Existing tests and scripts

No assertion is removed or loosened.

### 3.1. Would break, or would stop proving what they say

| File | Change |
|---|---|
| `CIT/upgrade-rows.spec.ts`, all three tests | Each replays later migrations: first drop `rejection_reason.id`, `version` and the code check, or `0004` fails on a column that exists. Plus the two new tests |
| `API/gateway-bypass.spec.ts` | Add both admin paths to `ADMIN_PATHS` (else the identity-service test calls them there); `toHaveLength(13)` becomes 16; the title names this slice |
| `API/permissions/matrix.ts` | `GET /admin/cities/{cityId}/rejection-reasons` (200), `POST` there and `PUT /admin/rejection-reasons/{id}` with `{}` (400), `PLATFORM_ONLY`. Without them `completeness.spec.ts` fails |
| `API/permissions/permissions.spec.ts` | `criterion()` needs a `rejection-reasons` line before the general `/admin/` one, labelled `stage1-admin-reasons AC-01` |
| `tests/api/playwright.config.ts` | `admin-reasons.spec.ts` in `CHANGE_CATALOG`; no new project |
| `AP/src/settings.stories.tsx` | The only story that asserts the whole link list and its `aria-current` array: six entries with "All cities". `departments.stories.tsx` and `routing.stories.tsx` check single links and stay |
| `AP/src/story-kit.tsx` | As in section 2 |
| `AP/src/session.spec.ts` | The new address and `…/rejection-reasons/x`; without the `paths.ts` change sign-in sends it to `/` |
| `packages/i18n/src/complaint-texts.spec.ts` | New entry for 4.3 (Ukrainian column first); `reasons: {}` in the 8a-1 entry (see W-7) |
| `scripts/help.spec.mjs` | New test: `rejection-reasons.md` in both languages, role, three headings and the points of 5.8 |
| `GW/test/contract/catalog-stub.ts` | `itemAt` would answer the new admin paths with a category: a branch of its own and the new states |
| `GW/test/contract/catalog.consumer.spec.ts`, `AP/test/contract/consumer.spec.ts`, `CAT/test/contract/provider.spec.ts` | New interactions and states |

### 3.2. Expected unchanged, rerun as guards

CIT `rejection-reasons`, `submission-rules`, `initial-data` (existing cases), `sync`, `database-outage`, `public-reads`, `admin-*-audit`; CS `domain/transitions`, `application/change-event.spec.ts`, integration `staff/reject` and `staff/card`; NS `complaint-emails`, `dead-letter`, template specs; `apps/service-portal` `action-form.spec.ts`, stories and pact; API `catalog`, `complaint-emails`, `staff-actions`; `GW/src/app.spec.ts`; `AP` category stories (`ConfirmDialog` gets parameters and they must not change); `tests/e2e/src/followed-rejected.spec.ts` and `admin-categories.spec.ts`; `packages/contracts` `events.spec.ts` and `public-answers.spec.ts`.

## 4. E2E budget

**Zero new journeys, no extension.** Stories render the route table of `main.tsx`, so link, address, sign-in return and "No access" are proved there; the panel's gateway prefix is used by the existing panel journey; the API tests prove the effect on staff, residents and emails. No Playwright planner or generator work.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract` (also without `pacts/`), `pnpm test:integration` (the script keeps the database-heavy services apart), `pnpm test:api`, `pnpm test:e2e`, `pnpm test:storybook`, `pnpm build`. The broad run is due: contracts, gateway, permission matrix, migration, a shared dialog.

During development: the named files, CAT unit, `@msrp/contracts`, `@msrp/i18n`; all of `CIT` after the migration or helper changes.

## 6. Deliberate breaks

Once, after the tests are green: make the change, see the test fail for that reason, revert, check `git diff`, record it in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | The code is `added-<uuid>` (database check removed too) | rules; api (no follower email) |
| 2 | `0004` without the code check | AC-09 `added-1` |
| 3 | `id` without a database default | AC-09 old insert; `initial-data` |
| 4 | `0004` with a journal time not after 1798293600000 | upgrade test |
| 5 | "Last enabled" read before the city lock | race of two disablings |
| 6 | "Last enabled" counted over one page, or not at all | change `A07` |
| 7 | Duplicate check skips disabled reasons | change `A04` |
| 8 | `version` not compared, or compared after "same values" | change `A08` |
| 9 | Record written after the commit | `A10` without the record |
| 10 | No role check on the three operations | reads `A01`; matrix |
| 11 | The admin answer is also used for the public list | reads `A01`; matrix or `catalog` |
| 12 | The panel reads the first page only | `AP/src/api.spec.ts` |
| 13 | The version is taken from the latest read at "Save" | `ReadAgainUnderDialog` |
| 14 | The earlier success message stays | `MessageGoesOnNextAttempt` |
| 15 | `toPanelPath` not extended | `session.spec.ts` |
| 16 | `submission-rules` also gives disabled reasons | `CIT/submission-rules.spec.ts`; api `A05 A06` |
| 17 | No focus move when the used button has gone | `FocusWhenButtonGone` |

## 7. Acceptance and specialist passes

Each tester gets a disposable copy of its own (own databases, broker space, buckets, ports, `SEED_SECOND_CITY=true`, own PL) with a **control page**: API calls as a chosen person, read tables, stop and start a service, change rows of `rejection_reason` (AC-07 only), and **reset to a fresh seed**, run before each criterion, because reasons cannot be deleted. One browser profile per person. Testers run no test suites.

| Tester | Criteria | Charters (`risk.md` 6) |
|---|---|---|
| `tester-a` (black box, sees no code) | AC-01, AC-02, AC-04, AC-07, AC-08, AC-NFR-01 (screens only) | 3 (two admins, unsaved input), 4 (long and odd names on a phone), 5 (a new admin's expectations) |
| `tester-b` | AC-03, AC-05, AC-06 | 1 (added and renamed reasons, both languages), 2 (open form while the admin changes reasons) |

AC-09 and AC-10 are not tried by hand. Help files are checked by `scripts/help.spec.mjs` and read by the orchestrator.

### 7.1. What goes into the brief

`tester-a` reads nothing outside its allowed folders, so its brief holds: the addresses of panel, portal, citizen web, gateway, email stub and control page; the accounts; the city IDs and the four initial reasons in both languages; the criteria it covers; the table of texts of 4.3 with the reused texts written out; the headers for hand-made calls; and the arrangements below. It gets no source path.

| Criterion | Arrangement |
|---|---|
| AC-01 | Control page calls as each actor, once without `x-msrp-csrf`; tables `rejection_reason` and `catalog_audit_log` read before and after. The unpublished city is not tried by hand |
| AC-02 | Disable "Duplicate" first. Stop `catalog-service`, open the page, start it, "Try again" |
| AC-03 | R2 uses `en`. PA-A shows the text of C, R2 follows it. Email stub for both addresses |
| AC-04 | Page first, then the same calls by the control page; compare rows after the refused ones. City B for the last line |
| AC-05 | PA-A shows C1 so that R2 can follow. Stop `notification-service` before the first rejection, start it after C2 |
| AC-06 | C0 rejected with "Spam" before; form of C open in a second profile; do not reload it before sending. The API call by the control page with the current version of C |
| AC-07 | One `OPEN` complaint and an executor to show that "Spam" still works, after the refusal. The control page disables all four for the last part |
| AC-08 | Two profiles, both PL. Open "Edit" in B, rename in A, then in B turn the network off and on (browser tools) and confirm in the network log that the list was read again before "Save". Stop `catalog-service` only after the dialog of the last step is open |
| AC-NFR-01 | 360 px in `uk` and `en`; keyboard only; one 80-character name without a space; a conflict by a save in another profile |

### 7.2. Specialist passes (`risk.md` 4)

- **Accessibility, narrow:** the reasons page, its dialogs and the new link: inputs labelled with their language; errors tied to fields and focus on the first; "last enabled", conflict and success announced; focus back after the dialog and after add, disable, enable; status not by colour alone; each card button names its reason; keyboard only; 360 px in `uk` and `en` with five city links and 80-character names. No service-portal audit; 8a and 8b-1 backlog items only if worse here.
- **Security and performance:** none, unless the diff touches `access.ts`, gateway session or CSRF code, `identity-service`, `CS` or `NS`, or renders a name as HTML.

## 8. Test data and environment

PostgreSQL, RabbitMQ, Redis, MinIO, Mailpit and the existing test variables. No new setting, role or stub; one migration (`0004`). Unique `@example.test` addresses. Tests delete only what is in their own disposable database; the API file switches its city off with `close()`. No run against a shared environment.

## 9. Gaps and SPEC-ISSUEs

All 11 criteria can be tested. The wordings W-1 to W-11 below were put into the criteria and the specification before the approval (2026-12-26).

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| W-1 | AC-04, last line | "The same names are accepted in City B" cannot hold: City B has the same four initial reasons, so "СПАМ" and "duplicate" are duplicates there too | "The names of 2 and of 80 characters added in City A are accepted in City B as well." |
| W-2 | AC-04 | "A name typed with extra spaces is stored trimmed" has no successful attempt: the only padded name is refused | Add to When: "and adds `  Приватна   ділянка  ` / `  Private   plot  `"; to Then: "they are stored as `Приватна ділянка` / `Private plot`" |
| W-3 | AC-05 | "C2 … on the same places": R2 does not follow C2, so there is no followed view | "C2 is rejected with "Повтор" / "Repeated report" on R1's page, on the staff card and its history, and in R1's email" |
| W-4 | AC-06 | "C0 still shows "Spam"" does not say where | "C0 still shows "Spam" on its author's page and on the staff card" |
| W-5 | AC-02 (spec 4.2) | No criterion requires the new link on the other four pages of a city | Add to Then: "each of the five pages of the city shows the five links in this order, with itself marked as current" |
| W-6 | spec 4.2, AC-08 | The panel does not read lists again on return to the window (`AP/src/session.ts`, `refetchOnWindowFocus: false`). AC-08 as written passes although the dialog's version would be replaced by a later reading | AC-08: "… B with the edit dialog of "Spam" open. When A renames it, B's page reads the list again after the connection returns, and then B saves "Junk" …". Spec 4.2: "for example after the connection returns" |
| W-7 | spec 4.3 (AC-NFR-01 "equals 4.3") | The cells "existing" and "existing texts; …" are not texts. The approved-texts test reads the table and would fail on them, or the reused texts would stay unchecked | One row for each reused key with both texts written out, as in the 8b-1 specification |
| W-8 | AC-NFR-01 | A tester cannot judge the axe result of stories and cannot open the help files | "By automated tests: the stories of the page have no axe A or AA violation, and `rejection-reasons.md` exists …" as a sentence of its own, apart from what PL does |
| W-9 | AC-01, last sentence | "A city that is not published" also means one that never was, where the public list answers 404 | "for a city switched off after it was published …" |
| W-10 | AC-09 | "one of them disabled by hand": a reason or a city? "answer as before" has no point of comparison | "with one reason of one city disabled by hand"; "after the migration the public list and `submission-rules` answer as before it" |
| W-11 | Test conditions | Expected messages are English, but the language of PL is not stated | "PL uses the panel in `en` unless a criterion says otherwise." |

Not automated: the order of deployment and a rollback (spec 5.4); a screen reader; the help beyond headings and agreed points; a rejection under way at the moment of a disabling (the 5 seconds of 4.4); a web address in a name becoming a link in a mail client (OI-3); an email sent after a rename, as an end-to-end case (tried by `tester-b`; by reading, `CS` `application/email-reads.ts` takes the reason from the stored copy on the complaint).

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 0 | AC-01, AC-03, AC-04, AC-07 |
| integration | 7 (AC-02, AC-04, AC-07, AC-08, AC-09, AC-10, AC-NFR-01) | AC-01, AC-06 |
| contract | 0 | pacts of section 2 |
| api | 4 (AC-01, AC-03, AC-05, AC-06) | |
| e2e | 0 | none |
| acceptance-only | 0 | |
| **Total** | **11** | |

Acceptance check: `ui` 9 (`tester-a` 6, `tester-b` 3), `automated` 2 (AC-09, AC-10). Parts that are `automated` inside `ui` criteria: unpublished city (AC-01), code form and event check (AC-03), simultaneous calls (AC-07, AC-08), axe and help (AC-NFR-01). E2E budget: 0.
