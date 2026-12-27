# Code review: stage1-restore (slice 9b-1), round 1

Date: 2026-12-27. Base: `4ad9622` on `main`, uncommitted working tree including untracked files. `reviews/acceptance-state/` ignored.

**Verdict: CHANGES REQUESTED.** Blockers 0, majors 2, minors 7.

## Majors

### M1. The "empty and stopped" check can be out of date when the databases are closed and replaced

- **Where:** `tools/backup/src/restore.ts:130-149` (check at 130-131, question at 136, list at 140, closing at 149); `tools/backup/src/adapters/target-server.ts:170-183` and `231-240`; `tools/backup/src/domain/target.ts:79`.
- **Defect:** `requireStopped()` and `requireEmpty()` run once, before the question. The question waits without a limit, then the deletion list is read in a check container (seconds, or minutes when the image is downloaded). Nothing looks at the target again before the marker is written, the six databases are closed and, at the end, `DROP DATABASE IF EXISTS <real name>` runs. `closeAll()` already reads the number of relations through `facts()` and ignores it.
- **Scenario 1:** the restore waits at "Type the name". In another terminal somebody runs `pnpm db:migrate`, or `pnpm env:start` and then stops it. The operator returns and types the name. The six databases are now not empty and are dropped, with exit 0. New objects in the buckets stay among the restored ones.
- **Scenario 2:** the services were started meanwhile and still run. `closeAll()` first closes all six databases, waits 5 seconds, then fails with "somebody is connected ... Run the same command again". The operator stops the services and repeats. There is a marker now, and `findForeign` takes every closed database as the tool's own (`target.ts:79`) without looking inside. The data in them is dropped.
- **Contract:** AC-02 (P1), D-02 and spec 4.2: a restore writes only into an empty, stopped system, and no option changes this.
- **Confidence:** high about the mechanism (read in the code, not executed: no containers were allowed). The situation needs a second action during the wait, so it is not frequent. It is a major because the result is a silent loss of data.
- **Suggested change:** after `readDeletedAccounts` and right before `writeMarker`, run `requireStopped()` and `requireEmpty(marker)` again and use the object list of the second call. A refusal there is still "nothing was changed", exit 2. Add an integration test: hold the run at the question (as `restore-interrupt.spec.ts` "an interruption at the question" does), create a table in one database, type the name, expect exit 2, the table still there and no marker. A second case with an open connection.

### M2. AC-NFR-01 names an interrupted run, and no test looks for leaks in one

- **Where:** `tools/backup/test/restore-leak.spec.ts`, `restore-leak-identity.spec.ts`; the interrupted branch is `tools/backup/src/main.ts:58-64`.
- **Defect:** the criterion (P1) says "including a refusal, an interrupted run, a `pg_restore` failure ...", and `test-plan.md` 2.3 puts "interrupted run" into `restore-leak.spec.ts`. The leak files cover success, `verify`, refusal, the `pg_restore` failure, the identity failure and the broken address. No signal is sent in them. `restore-interrupt.spec.ts` sends signals but searches for no canary, key or password.
- **What the tests would miss:** adding the cause to the interrupted message in `failureOf` (for example `Interrupted: ${step} (${String(error.reason)})`), or a temporary file that is removed only on the normal path. The interruption tests use `toContain` and stay green; the leak tests never reach that branch.
- **Confidence:** high that the test is missing. By reading, I found **no actual leak** in this branch: today it prints only the step.
- **Suggested change:** in `restore-leak.spec.ts`, start a restore with the `stall` rule on `--dbname=msrp_restore_complaint`, send `SIGTERM`, wait for the end and expect `leaksOf(target, running)` to be empty. Then repeat the restore, so that the server is clean for the next test.

## Minors (do not affect the verdict)

1. **The deletion list comes from one set only (question for the human, not a code error).** `deletion-list.ts:20`, `BACKUP.md:118`. The code follows D-11 and 9a D-5. But `BACKUP.md` tells the operator to run `backup:create` first "whatever is wrong with" the old system. If `identity` has lost rows, or the system was set up anew, that newest set is readable and has a short or empty list. Restoring an older set then brings back accounts whose deletion a set in between still knows, and `verify` uses the same short list and says `Verified`. The highest complaint number (P-4) has the same weakness. Suggestion: take the union of the lists of all readable sets, or at least print the count of the chosen list before the question and warn when an older set has more (`manifest.deletedAccounts.count` is there). Confidence: high.
2. **`BACKUP.md` section 10 does not say that new backups cannot pass the check after a lost 2FA key.** `BACKUP.md:226`, against step 8 at line 136. The old secrets do not open, so `backup:check` fails until every staff member with a secret has set 2FA up again, and an unchecked set cannot be restored. The spec knows this (section 7, note to 9a); the operator is not told. Confidence: high.
3. **Step 8 of section 5 does not say to set the 2FA key again.** `BACKUP.md:136`. Step 6 may have told the operator to `unset TOTP_ENCRYPTION_KEY`; `backup:check` then exits 2. Add "set both keys as in section 1". Confidence: high.
4. **A second copy on the same day overwrites the first.** `BACKUP.md:176-184`. The volume name has only the date, and `docker volume create` accepts an existing one, so `cp -a` writes over the data kept aside in the morning. `diff` then does not say `SAME`, but the first copy is already spoiled. Use date and time, or stop when the volume exists. Confidence: high.
5. **With a marker `IN_PLACE`, `--set Y` ends with 0 although X is in place.** `restore.ts:122`. The output names X, and spec 4.7 asks for "only opens", so this is allowed. For another set, a clear sentence that Y was not restored would help. Confidence: high.
6. **The server lock is not checked during the copying of files.** `target-server.ts:94`. If the connection that holds it is lost, the server frees the lock and the tool notices only at its next statement on that connection, after the files. A second restore from another folder could work on the same buckets meanwhile. The first run then fails and does not finish. Suggestion: one `SELECT 1` on that connection per file. Confidence: medium.
7. **After an unfinished restore, a closed database counts as ours without a look inside.** `target.ts:79`. Correct once M1 is fixed, because closing then follows directly on the check. Worth a sentence in the comment, since this rule turns M1 into a loss.

## Traceability

"Can fail" is my judgement from reading the tests. I did not run integration or system tests.

| AC | Planned layer | Test found | Can fail |
|---|---|---|---|
| AC-01 (P1) | system, integration, unit | `test/system/platform.spec.ts:170,175,199,309`; `test/restore.spec.ts:41,67,102,121`; `src/domain/content-types.spec.ts` | yes |
| AC-02 (P1) | integration, unit, system (c) | `test/restore-refused.spec.ts` (table (a) to (e), (f), (g), (h), (i)); `platform.spec.ts:158`; `src/domain/target.spec.ts` | yes for a state before the start; **no for a change during the question (M1)** |
| AC-03 (P1) | integration, unit, system (e) | `test/restore-bad-set.spec.ts:53,101,123,131,144,162,178`; `platform.spec.ts:375`; `src/domain/restore-keys.spec.ts` | yes |
| AC-04 (P1) | system, integration, unit | `test/system/losses.spec.ts:193,203,214,321`; `test/restore-deleted.spec.ts:79-159`; `services/identity-service/test/integration/restore.spec.ts:39,77,96`; `src/deletion-list.spec.ts` | yes |
| AC-05 (P1) | system, integration | `platform.spec.ts:218,238,252,286`; identity `restore.spec.ts:110,138,183` | yes; each asserts that the session, step or link had not expired |
| AC-06 (P2) | system, integration, unit | `losses.spec.ts:228,251,267,280`; `test/restore-events.spec.ts`; `src/domain/event-window.spec.ts` | yes |
| AC-07 (P2) | system, integration, unit | `losses.spec.ts:284`; `restore-events.spec.ts` (exact 24 h with a fixed clock) | yes |
| AC-08 (P2) | system, integration, unit | `platform.spec.ts:309,354`; `restore-events.spec.ts` (110501); no double jump: `restore-interrupt.spec.ts` (`expectRepeat` compares sequences) | yes |
| AC-09 (P2) | integration | `test/restore-interrupt.spec.ts` (a) to (d), another set, foreign object | yes |
| AC-10 (P3) | acceptance only | `BACKUP.md` sections 5 to 12; the sentences of spec 5.7 are in the three documents | by a person; steps not run as written are named in section 12 |
| AC-NFR-01 (P1) | integration, unit | `test/restore-leak.spec.ts`, `restore-leak-identity.spec.ts`, `src/domain/messages.spec.ts`, `settings.spec.ts` | yes, but **the interrupted run is missing (M2)** |
| AC-NFR-02 (P3) | integration | `test/restore-size.spec.ts` | yes |

No weakened assertion, skip or added retry was found. E2E budget 0 is kept.

## Looked at without a finding

- Order of the kill points in `putInPlace` and `openAll`; the repeat after each.
- Erasing is shared with `DELETE` of the account, runs in one transaction and is harmless when repeated; unknown IDs are saved and published.
- Sessions, second steps and links; event and email windows; the number jump.
- Child processes get a small environment without keys; `pg_restore` runs without address or password; server logging is off on the tool's own connections.
- The restore does not remove `checked.enc` of a damaged set.
- `ci.yml`, `turbo.json`, root scripts, moved dependencies.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-restore` | criteria intact, exit 0 |
| `pnpm --filter backup test:unit` | 14 files, 119 tests passed, exit 0 |
| `pnpm --filter backup typecheck` | exit 0 |
| `pnpm --filter identity-service typecheck` | exit 0 |

**Not run:** lint, integration, system, contract and API tests, any `backup:` command, any container. Their results in `reviews/pipeline.stage1-restore.md` are the developer's. M1 is proven by reading only.

**NOT REVIEWED:** the support code of the system tests (`client.ts`, `scenario.ts`, `services.ts`, `stack-system.ts`, `story.ts`, `system.ts`, `system-env.ts`, `targets.ts`) and the diffs of `stack.ts` and `containers.ts` were not opened. The judgement on the system tests rests on the two spec files.

## Result

**CHANGES REQUESTED**: 0 blockers, 2 majors (M1, M2), 7 minors. Minor 1 needs a word from the human, because it questions an approved decision.

---

# Round 2

Date: 2026-12-27. Scope: M1, M2 and the lines their fixes changed (`restore.ts`, `restore-refused.spec.ts`, `restore-leak.spec.ts`, `BACKUP.md` section 6).

**Verdict: PASS.** Open blockers 0, open majors 0, new minors 1.

| Finding | Status |
|---|---|
| M1 | **FIXED** |
| M2 | **FIXED** |
| Round 1, minor 4 | **FIXED** |

## M1: FIXED

- `tools/backup/src/restore.ts:143-146` runs `requireStopped()` and `requireEmpty(marker)` again after the typed name and the deletion list, and before `writeMarker`, `closeAll` and any removal. The object list of this second look is the one removed at line 155.
- The second look is outside the `try` that wraps errors in `Unfinished`, so a refusal keeps exit 2 and does not say "The restore is not finished".
- The marker read at line 121 cannot go stale through another restore: the server lock is held from before it until the end.
- Scenario 2 of round 1 is closed as well: with a service connected, the run now refuses before it writes a marker or closes a database.
- **Tests:** `tools/backup/test/restore-refused.spec.ts:250-286`, three cases (table with a row, object, open connection). Each makes its change only after the question is printed, then expects the exact refusal, exit 2 and an unchanged state of databases, rows, objects and backup folder. Without lines 145-146 the first two would go on to restore, and the third would end with 1 from `closeAll`, so all three can fail.
- **What remains:** the moment between the second look and `closeAll()`. It has no wait for a person or a container in it, and it is what the suggested change left. Not a finding.

## M2: FIXED

- `tools/backup/test/restore-leak.spec.ts:72-83` stalls `pg_restore` of `complaint`, sends `SIGTERM`, expects the interrupted message and exit 1, then expects no needle in the output, arguments, environments, server log and backup folder, and an empty temporary folder. The interrupted branch is reached.
- It fails if an interrupted run prints or passes on a canary, key or password, or leaves a temporary file.

## Round 1, minor 4: FIXED

`docs/app-core/BACKUP.md:176` has the hour and minute in the name; the three uses at 178-181 take the same variable.

## New minor (backlog, does not affect the verdict)

1. **The new leak test leaves its unfinished restore on the shared server.** `restore-leak.spec.ts:72-83`. The repeat that round 1 suggested is not there, so the later test "a row that the server refuses" starts with a marker of another set and takes the "unfinished restore" path when the whole file runs, but the clean path when it runs alone. By reading, it passes both ways. Suggestion: end the new test with `target.restore(set)` and expect 0. Confidence: high.

## Traceability, changed rows

| AC | Test | Can fail |
|---|---|---|
| AC-02 (P1) | as in round 1, and `restore-refused.spec.ts:268` for a change during the question | yes |
| AC-NFR-01 (P1) | as in round 1, and `restore-leak.spec.ts:72` for an interrupted run | yes |

No assertion was weakened and no skip or retry was added in the changed tests.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-restore` | criteria intact, exit 0 |
| `pnpm --filter backup typecheck` | exit 0 |
| `pnpm --filter backup test:unit` | 14 files, 119 tests passed, exit 0 |

**Not run:** the integration tests that prove both fixes, system tests, lint. The unit tests do not reach the changed lines. That the three M1 cases failed before the fix and pass after it, and that the leak test passes, is the developer's statement in `reviews/pipeline.stage1-restore.md`. By that log, `restore-leak` ran before the fix of M1 and not after it; it and the system tests belong in the full run before acceptance.

## Result

**PASS**: 0 open blockers, 0 open majors. 1 new minor for the backlog.

# Round 3

Date: 2026-12-27. Narrow review of the fixes after acceptance round 1: B-01, N-1, N-3 and the guide, with their direct effects.

**Verdict: PASS** (0 blockers, 0 majors, 4 minors for the backlog)

| Finding | Status |
|---|---|
| B-01 | **FIXED** |
| N-1 | **FIXED** |
| N-3 | **FIXED** for the media bucket; see minor 3 |
| Guide (`BACKUP.md` 5, 6, 7) | **Agrees with the code**, by reading; see minors 1 and 2 for sections 4 and 11 |

## B-01: FIXED

- `tools/backup/src/deletion-list.ts:27-46` takes every finished set whose manifest opens and whose `identity` dump has the saved size and checksum. The others are named, both by `restore` and by `verify`. With no readable set the command fails; it never goes on with an empty list.
- `mergeLists` (line 64) keeps an account that any list names, with the earliest time. No code path takes a deletion back, so a live account is erased only when a readable backup says that this ID was deleted.
- A dump that does not load throws at lines 100-103. `restore.ts:139` calls this before the second look, the marker and any closing of databases, so nothing is written.
- One database at a time: `drop` at line 109 runs before the next set, and the container is removed in `finally`.
- `verify.ts:32-35` uses the same functions, so the proof after the start looks for the same accounts.
- **Test:** the last test of `restore-deleted.spec.ts` makes a newest backup with an empty `citizen`. With the newest list only, the restore would report 0 on the list and `verify` would find nobody linked. It can fail.

## N-1: FIXED

- `tools/backup/bin.mjs:4-9` copies the environment, removes the names that end in KEY, SECRET, PASSWORD, TOKEN or URL, and only then calls `register()`. Every secret name in `.env.example` and both keys of a person match.
- The tool misses no setting: `main` gets the full copy as `host.env`, and `Settings` reads only that and the env file. The remaining use of `process.env` in the tool is `childEnv` (`docker.ts:20`), which passes only PATH, HOME, TMPDIR, LANG and `DOCKER_*`; the pattern removes none that the tool documents.
- No caller of the removed `src/cli.ts` of this tool is left.
- **Test:** `start.spec.ts` replaces the compiler by a program that records its environment, with an empty cache. It fails if a canary arrives, if the compiler is never started (no record), or if the tool itself does not get `BACKUP_KEY`.

## N-3: FIXED

`target-storage.ts:67-70` deletes the policy of a private bucket before the first file is written (`restore.ts:284`). The new test asks without a signature for a real evidence file and expects 403; without the fix it would be 200.

## Minors (backlog, do not affect the verdict)

1. **The operator is not told what to do when an intact dump does not load.** `docs/app-core/BACKUP.md` section 11 has no row for `identity does not restore: ... Backup <name>`. Scenario: a damaged index lets two equal rows into `identity`; `backup:create`, which section 5 step 2 asks for, succeeds; the dump then fails on its unique key, and every restore, also of a good older set, ends with this message. The stop itself is what spec 4.4 step 1 says. Suggestion: a row that says to copy the whole folder, then take the named set out of `sets/` of the copy and use the copy as `BACKUP_DIR`, and that deletions that only this set holds are then lost. Confidence: high for the missing text, medium for how often it happens.
2. **One sentence of the guide still describes the old rule.** `docs/app-core/BACKUP.md:111`: "from the list in the newest backup". It contradicts section 5. The comment at `services/identity-service/src/application/restore.ts:14` has the same old wording. Confidence: high.
3. **The upload bucket keeps a public policy.** `tools/backup/src/restore.ts:284-285` calls `makeBucket` for media and tiles only. An empty `MEDIA_UPLOAD_BUCKET` that was public before stays public, and later original uploads can be read by whoever knows or lists their names. `media-service` creates the bucket but sets no policy. It needs a wrongly set bucket before the restore; a fresh `infra:up` has none. Suggestion: treat the upload bucket like the media bucket. Confidence: high by reading, not run.
4. **No test for an intact dump that does not load.** `tools/backup/src/deletion-list.ts:100-103`. If `readList` returned `[]` there instead of throwing, deleted accounts would come back without a word and no existing test would fail. Minor, because the code is right and AC-04 does not name this case; its own cases have tests that can fail. Suggestion: a set whose sealed `identity` dump has a valid checksum but does not load, then expect exit 1, the name of the set and an unchanged target. Confidence: high.

## Complaint numbers (P-4)

I see no reason against the highest number of all readable sets: a higher start only leaves a gap, while a newest set of a damaged system can hold a lower number and lead to numbers given twice.

## Traceability, changed rows

| AC | Planned layer | Test | Can fail |
|---|---|---|---|
| AC-04 (P1) | integration | `restore-deleted.spec.ts`, last test; `deletion-list.spec.ts` for the choice of sets, the merge and the output line | yes; gap in minor 4 |
| AC-NFR-01 (P1) | integration | `start.spec.ts` | yes |
| AC-01, D-15 | integration | `restore.spec.ts`, "a media bucket that anybody could read before" | yes |

I found no skip, retry or weakened assertion in the tests of these fixes. The files are untracked, so there was no diff against round 2 to compare.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-restore` | criteria intact, exit 0 |
| `pnpm --filter backup test:unit` | 14 files, 124 tests passed, exit 0 |
| `pnpm --filter backup typecheck` | exit 0 |

**Not run:** `start.spec.ts`, the integration and system tests, lint, and the commands of the guide. That they pass, and that the new tests failed before the fixes, is the developer's statement in `reviews/pipeline.stage1-restore.md`. Going back to the old data (section 6) was only read.

## Result

**PASS**: 0 open blockers, 0 open majors. 4 new minors for the backlog.
