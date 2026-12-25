# Code review: stage1-complaints, part A, round 1

**Verdict: CHANGES REQUESTED.** 1 blocker, 0 major, 5 minor.

Target: working tree against HEAD, part A (service). Missing screens are not findings. Locked criteria: `guard.mjs verify stage1-complaints` exits 0.

## Findings

### B-1 (blocker, confidence high, reproduced): a late release takes the files away from a saved complaint

- **Where:** `services/complaint-service/src/application/recovery.ts:21-26`; `services/complaint-service/src/application/submissions.ts:261-272`; the claim that allows it, `services/complaint-service/src/infrastructure/postgres-submission-store.ts:68-90`.
- **Criteria:** CMP-09, AC-18, AC-21, AC-24; spec 4.5; `risk.md` S2 (files of a saved complaint released).
- **Defect:** the release call goes out while the attempt still has its key and complaint ID. The key is removed only after a successful answer (`retire`). When the call times out after 1.5 s, `free` ends the lease and the attempt stays `RUNNING` with its key. A repeat then resumes the **same complaint ID**. A timed-out release may still arrive, exactly as the design already assumes for a timed-out attach. `media-service` finds the file attached to that complaint ID and frees it.
- **Scenario 1, recovery:**
  1. Attach succeeds and its answer is lost (502).
  2. After 120 s recovery sends the release, which hangs for more than 1.5 s.
  3. The resident repeats with the same key: 201, file attached.
  4. The first release reaches `media-service`: the file is unattached and expires in 24 h.
- **Scenario 2, no recovery needed:** a repeat of an unfinished attempt is refused (for example category disabled, 422) and its release hangs. The resident repeats once the reason is gone: 201. The late release then frees the file.
- **Result:** the complaint stays saved and shows the file as `READY`, but the file is deleted a day later. Nothing repairs it, since recovery never looks at saved records.
- **Evidence:** a temporary test outside the repository, on the existing harness and fault proxy, holding `/internal/media/releases`. Both scenarios answered 201 with the file attached; after the held release was let go, `complaint_id` was null and `expires_at` was set.
- **Why the suite is green:** the only late call tested is attach (`late-attach.spec.ts`). In AC-24 (`unfinished.spec.ts`) the proxy refuses the release, so it never arrives late.
- **Suggested change:** give the attempt up before the first release call. Clear `author_id`, `idempotency_key` and `request_hash` in the same statement that takes the lease (`renew` before a release, and `claimAbandoned`), as the `REPLACED` claim already does, and leave the state `RUNNING` until the release succeeds. A repeat then gets a new complaint ID, which a late release cannot touch. Until the old files are free, such a repeat may get 404 `FILE_UNAVAILABLE`; decide whether that should be a retryable answer. Add both scenarios as fault tests.

### m-1 (minor, confidence high): the wrong file can be named after a repeat in another order

- **Where:** `submissions.ts:123-133` and `:187-197`. **Criteria:** AC-06, AC-14.
- A resumed attempt attaches in the order of its stored rows, and the returned position is used as an index into the new request. The order of files is not part of "same content", so the two can differ.
- **Scenario:** attempt `[A, B]` is unfinished and nothing was attached; it is repeated as `[B, A]`, and B expires between the check and the attach. `media-service` reports position 1 (B), and the answer names `mediaIds[1]`, which is A. This needs the second file query not to show the problem itself, so it is rare.
- **Suggested change:** translate the position through `attempt.mediaIds[position]` to the index in `content.mediaIds`.

### m-2 (minor, confidence medium, by reading only): the answer can come later than 5 s

- **Where:** `submissions.ts:213-216`, `postgres-submission-store.ts:144-147`, `infrastructure/database.ts:9`. **Criteria:** AC-22, spec 4.3.
- `limitMs` is computed before a connection is taken and limits each statement, not the transaction. Saving that starts at 3.9 s can wait up to 2 s for a connection and then run about ten statements of up to 0.9 s each.
- **Scenario:** a busy pool or a slow database. The gateway answers 502 while the complaint is saved. A repeat returns it, so nothing is lost; the time promise is broken.
- **Suggested change:** compute the remaining time after the connection is taken and before each statement, or set `transaction_timeout`.

### m-3 (minor, confidence high): one assertion cannot prove what it seems to

- **Where:** `services/complaint-service/test/integration/faults/crash-after-attach.spec.ts`, last test. **Criterion:** AC-NFR-01.
- `toContain('files not released yet'.slice(0, 5))` only looks for `files`, which the normal line `files released` also satisfies. The checks for secrets below it are sound.
- **Suggested change:** expect `files released`, the line this run really writes.

### m-4 (minor, confidence high): part of AC-26 has no test

- **Where:** `test/integration/service/daily-limit.spec.ts`. **Criterion:** AC-26 (P1).
- "Repeats and subscriptions do not count" is never exercised near the limit. Refused attempts are covered by AC-27 (four refusals, then accepted at 12). The code is right today, because it counts `complaint` rows.
- **Suggested change:** repeat one key and join another complaint before the tenth submission.

### m-5 (minor, confidence high): "identity stopped" is proved at another layer than planned

- **Where:** `services/api-gateway/test/integration/dependency-down.spec.ts:95`. **Criterion:** AC-44 (P1).
- The plan puts this case here, but the new test stops `complaint-service`, not identity. The behaviour is proved indirectly by `services/api-gateway/src/app.spec.ts`, test AC-29: public complaint routes make exactly one call, to `complaint-service`.
- **Suggested change:** add history and public page with identity stopped, or record the split in the plan.

## Criteria (part A) to tests

Paths: `S/` = `services/complaint-service/test/integration/service/`, `F/` = `.../faults/`, `API/` = `tests/api/src/`, `CAT/`, `MED/`, `ID/` = integration tests of catalog, media, identity. "Can fail" is a judgement from reading; only B-1 was tried by running.

| AC | Planned layer | Test found | Can it fail? |
|---|---|---|---|
| AC-01 | api | `API/complaints.spec.ts`; `S/submit-input` | Yes |
| AC-02 | integration | `S/submit-input`; `src/domain/submit.spec.ts` | Yes |
| AC-03 | api | `API/complaints-input.spec.ts`; `S/submit-input` | Yes |
| AC-04, AC-38 | integration | `S/processing-files` | Yes |
| AC-05, AC-06, AC-07 | api | `API/complaints-files.spec.ts`; `S/submit-refusals` | Yes |
| AC-08 | integration | `S/submit-refusals`; `CAT/submission-rules` | Yes |
| AC-09 | integration | `S/submit-refusals` | Yes |
| AC-10 | integration | `S/routing`; `CAT/submission-rules` | Yes |
| AC-11 | integration | `S/routing` | Yes |
| AC-12 | integration | `S/dependencies-down`; `CAT/submission-rules` | Yes |
| AC-13 | integration | `S/broker-outage` | Yes |
| AC-14 | integration | `S/repeats`; `API/complaints.spec.ts` | Yes |
| AC-15 | integration | `S/repeats` | Yes |
| AC-16, AC-25 | integration | `S/concurrency` | Yes, gated |
| AC-17 | integration | `F/crash-before-attach` | Yes |
| AC-18 | integration | `F/crash-after-attach` | Yes, but misses B-1 |
| AC-19 | integration | `F/late-attach` | Yes |
| AC-20 | integration | `S/save-failure` | Yes |
| AC-21 | api, integration | `API/complaint-lost-answer.spec.ts`; `F/lost-commit` | Yes |
| AC-22 | integration | `F/time-budget` | Yes for slow services; slow database not covered (m-2) |
| AC-23 | integration | `F/unfinished` | Yes |
| AC-24 | integration | `F/unfinished` | Yes for a refused call; a late one is not covered (B-1) |
| AC-26 | integration | `S/daily-limit`; `API/complaints.spec.ts` | Partly (m-4) |
| AC-27 | integration | `S/daily-limit` | Yes, gated |
| AC-28 | integration | `S/daily-limit`; `src/domain/local-day.spec.ts` | Yes |
| AC-29 | api | `API/complaints-public.spec.ts` | Yes |
| AC-30, AC-31 | integration | `S/visibility` | Yes |
| AC-32 | integration | `S/history`; `API/complaints-public.spec.ts` | Yes |
| AC-33 | integration | `S/history` | Yes |
| AC-34, AC-41 | integration | `S/snapshots` | Yes |
| AC-35, AC-37 | integration | `S/own` | Yes |
| AC-36 | api | `API/permissions/`; `API/complaint-access.spec.ts`; `S/access` | Yes, exact success statuses |
| AC-39 | integration | `S/similar` | Yes |
| AC-40 | integration | `S/subscriptions`; `API/complaints-public.spec.ts` | Yes |
| AC-42 | integration | `CAT/limits`; `API/complaints-public.spec.ts`; `API/catalog-sync.spec.ts` | Yes |
| AC-43 | integration | `MED/list`; permission matrix | Yes |
| AC-44 | integration | `S/reads-degraded`; gateway `app.spec.ts` | Yes; identity case elsewhere (m-5) |
| AC-45 | integration | `F/event-race` | Yes, gated |
| AC-46 | integration | `S/media-events` | Yes |
| AC-47 | integration | `ID/complaint-queue`; `MED/complaint-queue`; `S/first-start` | Yes |
| AC-48 | api | `API/complaint-events.spec.ts` | Yes |
| AC-49, AC-51 | integration | `S/account-events` | Yes |
| AC-50 | api | `API/complaint-deletion.spec.ts`; `S/account-events` | Yes |
| AC-52 | integration, api | `F/deletion-race`; `API/complaint-deletion.spec.ts` | Yes, both orders gated |
| AC-53 | integration | `F/deletion-offline`; `ID/complaint-queue` | Yes |
| AC-54 | integration | `S/log-rules` | Yes |
| AC-55 | api | `API/gateway-bypass.spec.ts`; `S/access`; `CAT/submission-rules` | Yes |
| AC-56, AC-57 | acceptance-only | Splits: `scripts/env-file.spec.mjs`, `tests/api/stack/env.spec.ts` | Acceptance still to do |
| AC-NFR-01 | api | `API/log-scan.spec.ts`; `F/crash-after-attach` | Yes, except m-3 |
| AC-NFR-02 | api | `API/complaints-public.spec.ts`; `packages/contracts/src/public-answers.spec.ts` | Yes |
| AC-NFR-03, AC-NFR-04 | acceptance-only | `complaint-reads.mjs`, `complaint-submit.mjs` do not exist yet | Needed before acceptance |

## Checked without a finding

- **Account deletion:** one lock per resident covers begin, save, subscribe and erase; the erased check is inside each writing transaction. Log and events carry no resident ID.
- **Permissions:** the service checks credential, audience, account type and confirmed email itself; a route without a declared access is refused.
- **Public answers:** built from named fields only; links are requested only for visible files.
- **Existing tests:** no weakened assertion or new skip found. `/objects/{id}/complaints` and `GET /media` left the "not public" lists because they are now specified routes, and both lists got a replacement.
- **Pyramid:** no UI end-to-end test was added in part A.

## Checks

- **Run:** `guard.mjs verify` (exit 0); one temporary test file with 2 tests, both failing as described in B-1.
- **Not run:** the project's suites, lint, types and build. The reported green gate was not verified here.
- **Reviewed only in part:** `api.yaml` and generated types, pact consumer specs, `docs/PROJECT-SPECIFICATION.md`, `.env.example`, `pnpm-lock.yaml`.

**CHANGES REQUESTED, blockers: 1.** After the fix, re-review B-1 with its two tests.

---

# Round 2

**Verdict: PASS.** 0 blockers, 0 major, 3 minor (none blocks part A).

Scope: the fixes for B-1 and m-1 to m-5, and their effect on submission, recovery and account deletion. `packages/i18n`, `packages/ui` and `apps/citizen-web` were not looked at.

| Finding | State | Why |
|---|---|---|
| B-1 | **Fixed** | `giveUp` and `claimAbandoned` remove the key in the statement that takes or renews the lease, before any release call. `REPLACED` already did. No path sends a release for an attempt that a repeat can still resume. `late-release.spec.ts` covers recovery, a refused repeat and a refused first request; with the old code its early repeat would get 201 instead of 404, so it can fail |
| m-1 | **Fixed, no test** | The position now goes through the attempt's own file order. Correct by reading |
| m-2 | **Mostly fixed** | One `transaction_timeout` covers the whole save. When it ends the connection, the rollback fails and the pool drops that connection. The new test needs a limit for the whole transaction: neither of its two waits is long enough alone. Rest: R2-2 |
| m-3 | **Fixed** | Expects `files released` |
| m-4 | **Fixed** | A subscription and a repeat come before the refused eleventh submission |
| m-5 | **Fixed** | Identity stopped: both public routes answer 200, the own list 502 |

Account deletion is unaffected: it clears the same three columns, and `giveUp` finds the record by its lease, not by its author.

## Remaining minor findings

- **R2-1 (confidence high, by reading): a simultaneous duplicate of a refused request can get a misleading answer.** `submissions.ts`, `release`. The key is now free while the release is still running. A second identical request that was waiting then starts a new attempt, sees the files still attached to the old ID and answers 404 `FILE_UNAVAILABLE`, although the first got, for example, 429. Nothing is lost and spec 4.5 allows it. **For part B:** the text for this code tells the resident to upload the file again, although it becomes usable again by itself, normally at once and otherwise after recovery. Consider that when the form handles this code.
- **R2-2 (confidence medium, by reading): the wait for a database connection is still outside the time limit.** `infrastructure/database.ts`, `connectionTimeoutMillis: 2_000`. With all connections busy, a save that starts at 3.9 s can wait 2 s more, and `free` can wait again. The answer is then later than 5 s; no data is at risk.
- **R2-3 (confidence high): the fix of m-1 has no test of its own.** A unit test of `Submissions` with stand-ins would do: attempt `[A, B]`, request `[B, A]`, refusal at position 1, expected `mediaIds[0]`.

## Checks run in this round

| Check | Result |
|---|---|
| `guard.mjs verify stage1-complaints` | Exit 0 |
| complaint-service, all of `test/integration/faults` | Exit 0; 10 files, 31 tests passed |
| complaint-service, `daily-limit.spec.ts` | Exit 0; 3 tests passed |
| api-gateway, `dependency-down.spec.ts` | 10 tests passed |

Not run: the other suites, lint, types, build. The full gate has to run again after these changes. AC-56, AC-57, AC-NFR-03 and AC-NFR-04 are still open for acceptance.

**PASS, blockers: 0.**

---

# Part B, round 1

**Verdict: CHANGES REQUESTED.** 0 blockers, 3 major, 4 minor. The majors have to be fixed before the testers start.

Scope: `apps/citizen-web`, `packages/ui`, `packages/i18n`, the gateway contract stubs, E2E-6 and `photoBytes`, against spec 4.10 and 4.11 and AC-58 to AC-74, AC-NFR-05, AC-NFR-06.

## Findings

### PB-1 (major, confidence high): a file removed from the form comes back under "Your earlier files"
`apps/citizen-web/src/report-dialog.tsx:187` (`used`), `:225` (`onRemoveFile`); `packages/ui/src/complaints/draft-files.ts`, `remove`.

- **Scenario:** a resident has an earlier photo, presses Add, then Remove in the list of the form. The file is deleted on the server, but the cached answer of `GET /media` still contains it. Its ID is no longer in `used`, so it is offered again with "Add". Adding it and sending gives 404 "The file ... is no longer available". The same happens to a new upload if the list was read again after the upload (return to the browser tab, or signing in again).
- **Breaks:** AC-68 ("removal frees it from the list"), DF-11.
- **Evidence:** by reading. Only `onRemoveEarlier` updates the cached list. No test can see it: the app stories always answer `listMedia` with an empty list, and the component story uses a fixed list.
- **Suggestion:** also take the ID out of the cached list in `onRemoveFile`. Add an app story: earlier file, Add, Remove, the block is gone.

### PB-2 (major, confidence high): a session that ends before an upload leaves the resident stuck, without a way to sign in
`packages/ui/src/complaints/draft-files.ts:198` (`failureOf`); `apps/citizen-web/src/report-dialog.tsx:204` (401 is handled only for `POST /complaints`).

- **Scenario:** the session ends while the text is typed, then a photo is chosen. `POST /media/uploads` answers 401 and the row says "Upload failed". "Try again" fails the same way. Send is refused on screen ("Remove hole.jpg ..."), and after removing it "Add at least one photo or video". The complaint is never posted, so the 401 that would show the sign-in link never comes. The modal covers the header. Closing the form loses the text.
- **Breaks:** spec 4.10 "A lost session (401) keeps the draft in memory and offers sign-in"; AC-67 for every order except "all files first".
- **Evidence:** reproduced for the state: a 401 gives `UPLOAD_FAILED`, `isFull: false`, and `findProblems` then blocks sending. The API client of the site has no `onSessionEnded`.
- **Suggestion:** treat 401 from any call of the form as the end of the session (`setMe(null)`), and show the "session ended" message with the sign-in link whenever the form is open without a session. After signing in, "Try again" works. Add a story with `createUpload` answering 401.

### PB-3 (major, confidence high): the late answer of a discarded form deletes the next draft
`apps/citizen-web/src/report-dialog.tsx:193-200` (`send`).

- **Scenario:** Send for O1 is slow (up to 5 s, or 10 s and more with the automatic repeats). The resident presses Close, chooses Discard, opens the form of O2 and types. The answer for O1 arrives: `drafts.clear()` ends whatever draft is current, which is that of O2, and `navigate` moves the page to O1. The text of O2 is lost without the question. `submitPatiently` also goes on sending after Discard.
- **Breaks:** CMP-04, AC-66 ("Discard" leaves; typed text is never lost without a question).
- **Evidence:** the loss of the second draft is reproduced with the real `drafts`. That the answer still navigates after the form is gone is by reading.
- **Suggestion:** after the answer, clear and navigate only if this draft is still the current one; otherwise only refresh the lists. Stop the repeats when the draft has ended. Decide what Close does during sending.

### PB-4 (minor, confidence medium): the draft can belong to another object than the form
`apps/citizen-web/src/report-dialog.tsx:89`. `OpenReport` has the resident as its key, but not the object, and takes the draft once with `useState`. A history jump over several entries (long press on Back) from the form of O2 to that of O1, with O1 in the cache, keeps the component: O1's title is shown over the draft and key of O2. Suggestion: put `object.id` into the key.

### PB-5 (minor, confidence medium): the form disappears when a refresh shows that the object is hidden
`apps/citizen-web/src/map-page.tsx:132`. Object data older than 5 minutes is read again when the resident returns to the tab. If O1 was hidden meanwhile, `status` is not `ACTIVE` and the object window replaces the form: no message of 4.11, no question, and the text can no longer be reached. AC-65 expects the "Object gone" text with text and files kept. The story `ObjectGone` uses a stand-in for the map page and cannot see this. Suggestion: keep an open form with a touched draft.

### PB-6 (minor, confidence medium): links to files expire while they are on the screen
`apps/citizen-web/src/complaint-pages.tsx` (`FRESH`), `object-complaints.tsx` (`Evidence`). Links live 600 s. The pages do not read again on focus and videos have `preload="none"`, so opening a photo or starting a video after 10 minutes fails without a message. `Evidence` also uses the general 5 minutes of cache, so its links can be half used when shown. Suggestion: read again shortly before `expiresAt`, or when loading a file fails.

### PB-7 (minor, confidence high): the code that joins screens and data has few tests
The stories of the public page and of the object window use screens with ready-made values. `ComplaintPage`, `Evidence`, `Mine` and `usePaged` run only in E2E-6, which covers the own list and own page. A wrong query key or a missing `objectId` in `ComplaintPage` or `Evidence` would pass everything. This is also why PB-1 and PB-5 were not caught. Suggestion: a few app stories over a fake port, as `report.stories.tsx` does.

## AC to test

| AC | Planned | Test | Can it fail? |
|---|---|---|---|
| AC-58, AC-59 | storybook | `object-complaints.stories.tsx` | Yes for the components; data wiring: PB-7 |
| AC-60 | e2e | `submit-complaint.spec.ts`; `Success` | Yes |
| AC-61 | storybook | `complaint-form.stories.tsx`: `Empty`, `FieldErrors` | Yes |
| AC-62 | storybook | `complaint-files.stories.tsx`; `file-check.spec.ts` | Yes |
| AC-63 | storybook | `Uploading`, `ProcessingIsSent`, `TryAgain`; `draft-files.spec.ts` | Yes |
| AC-64 | storybook | `DoubleClick`, `LostAnswer`, `AlreadySent`; `submit-patiently.spec.ts` | Yes; not after Discard (PB-3) |
| AC-65 | storybook | `report.stories.tsx`, five refusals; `form-problem.spec.ts` | Yes; not PB-5 |
| AC-66 | storybook | `UnsavedKept`, `Discarded*`, `UntouchedCloses`; real Back in E2E | Yes; not PB-3 |
| AC-67 | storybook | `SessionEnded`; `report-draft.spec.ts` | Only for a 401 at Send (PB-2) |
| AC-68 | storybook | `EarlierFiles` | **Partly:** removal is checked only as a call (PB-1) |
| AC-69 | storybook | `Similar` | Yes |
| AC-70 | storybook | `my-complaints.stories.tsx` | Yes |
| AC-71 | storybook | `complaint-page.stories.tsx` | Yes for the screen; wiring: PB-7 |
| AC-72 | storybook | `DeleteDialog`, both languages | Yes |
| AC-73 | storybook | `complaint-texts.spec.ts`; `dates.spec.ts` | Yes |
| AC-74 | storybook | `story-list.spec.ts` | Yes |
| AC-NFR-05 | acceptance-only | Keys, focus and announcements in `play` | Screen reader still to do |
| AC-NFR-06 | storybook | `LongText`, `FileStates`; width check of the runner | Yes; zoom still to do |

## Checked without a finding

- **Idempotency key:** one per draft, the same after a lost answer, new after sending or discarding.
- **Drafts between residents:** another resident gets a new draft and the old one is emptied; signing out and deleting the account clear it.
- **Cached data:** every key with data of a resident contains the resident's ID.
- **Public view:** built from the closed public type; number and author are not in it.
- **Error mapping:** agrees with the fields and reasons in `submissions.ts` and `problems.ts` of complaint-service.
- **Test integrity:** no weakened assertion or new skip in the part B files read. One E2E file was added, inside the budget (E2E-6).

## Checks

| Check | Result |
|---|---|
| `guard.mjs verify stage1-complaints` | Exit 0 |
| `@msrp/ui` unit | 76 passed |
| `citizen-web` unit | 70 passed |
| `citizen-web` type check | Exit 0 |
| `pnpm test:storybook` | Exit 0; 239 passed |
| Temporary test outside the repository | 2 tests, both failed as described in PB-2 and PB-3 |

**Not run:** API, E2E, integration and contract suites, lint, build. **Not verified:** screen reader, 200% zoom, the browser's reload warning, uploads to real storage. PB-1, PB-4, PB-5 and PB-6 were found by reading and not reproduced in a browser.

**CHANGES REQUESTED, blockers: 0, major: 3.**
