# Code review: stage1-backup (slice 9a), round 1

Target: uncommitted working tree on top of `6c00496`: `tools/backup`, root scripts, lockfile entry, `turbo.json`, `ci.yml`, compose digest, the export of `identity-service`, the re-export in the complaint fixture, `BACKUP.md`, two lines of `ARCHITECTURE.md`.

**Verdict: CHANGES REQUESTED.** Blockers 0, majors 2, minors 9.

## Major

### M-1 A restore that fails in a large dump is reported as `EPIPE`, without a `FAIL` line, and the old `checked.enc` stays

- **Where:** `tools/backup/src/adapters/docker.ts:125` (with `:129-131`), `src/adapters/check-container.ts:104`, `src/check.ts:143`.
- **Defect:** when `pg_restore` ends early while a chunk waits in the pipe, `once(stdin, 'drain')` rejects with the `EPIPE` of the stream before `child.finished` settles. `dockerInput` throws that error, not the `ChildError`. `restore` therefore does not classify it, and `restoreAndProve` does not turn it into a failed proof.
- **Scenario:** the restored data does not fit into `BACKUP_CHECK_MEMORY_MB` during the `geo` or `complaint` dump. The operator reads `Failed: restoring geo (EPIPE)`. The documented text (`BACKUP.md:116`, "there is no space left ... raise BACKUP_CHECK_MEMORY_MB") does not appear, and there is no `FAIL Databases` line. A `checked.enc` from an earlier pass is not removed, against spec 4.5 step 5, so `prune` still counts the set as passed. The exit code is 1 and the container is removed.
- **Evidence:** I ran `dockerInput` against a stand-in `docker` that reads 3 MB, prints "No space left on device" and exits 1. A 1,000-byte input gave `ChildError` 5 of 5 times. A 40 MB input gave a plain `Error` with code `EPIPE` 5 of 5 times. What `restore` and `check` do with it is from reading the code. The restore-error test (`leak.spec.ts:85`) uses a tiny dump and cannot see this.
- **Confidence:** high.
- **Suggestion:** treat a rejected `drain` as "the child has ended" and let `await child.finished` decide. Add a test with an input larger than the pipe. Also decide whether any failure after the container has started should remove `checked.enc`.

### M-2 The Evidence proof fails a healthy backup when an unfinished submission has a ready photo

- **Where:** `tools/backup/src/prove.ts:142-151`.
- **Defect:** spec 4.5 limits the second half of the proof to "every other `READY` file **of an existing complaint**". The query reads every `READY` row of `complaint_media` without looking for its complaint.
- **Scenario:** `complaint-service` writes `complaint_media` rows before the complaint exists (`postgres-submission-store.ts`, `begin`). `applyFile` sets them to `READY` when the photo is processed, whether or not the complaint exists. If the submission is never saved, the rows stay until recovery has released the files twice (`recovery.ts`; 120 s apart by default, longer while `media-service` is out). In that time `media` has the file unattached, or attached to the resident's second attempt. A snapshot taken then gives `FAIL Evidence: complaint <id>: file <id> is not attached to it`, where that complaint does not exist. The set can never pass, and the operator is told that a good backup is bad (AC-02).
- **Confidence:** high on the divergence from the spec and on the row states (read in the code, not run). The window is a few minutes after each abandoned submission, so it will be rare.
- **Suggestion:** join `complaint` in the query. Add a case with a `READY` row whose complaint does not exist.

## Minor (do not affect the verdict)

1. **`create.ts:116-118`, `:256-261`: undo after the rename.** If the last `flushFolder('sets')` in `finishSet` (`backup-folder.ts:168`) fails, the set already has its final name, but `undo` deletes the files this run stored. The result is a set that looks finished and is not. It needs an I/O error at that one call, and `check` would refuse the set. Suggestion: do not undo once the rename is done.
2. **`create.ts:267-268`: `git` gets the whole environment,** including `BACKUP_KEY`. `docker` children get a filtered one (`docker.ts:20`). `git status` can start helpers such as an fsmonitor daemon, which would keep it. Suggestion: pass the same filtered environment.
3. **`lock.ts:42`: a reused process ID blocks the folder.** After a power cut, `.lock` can name a process ID that now belongs to another program. Every command then exits 2 with "Another backup command is running". Reproduced with a lock that holds ID 1. `BACKUP.md:115` says that the next command removes an old lock itself, and gives no way out. Suggestion: store the start time too, or document the manual step.
4. **`lock.ts:32`: the lock needs hard links.** exFAT and FAT have none, and external disks often use them, while `BACKUP.md:86` proposes an external disk. I expect a clean failure with only an error code. Not run; medium confidence. Suggestion: name the supported formats, or use an exclusive create.
5. **`check-container.ts:32-42`: a copied folder has the same folder ID.** `BACKUP.md:88` tells the operator to copy the whole folder. A check in the copy, run at the same time as a check in the original, removes the other's live container, because each folder has its own lock.
6. **`main.ts:57`: "Nothing was finished" is wrong for `prune`.** After Ctrl+C some sets may already be removed. `BACKUP.md:117` repeats it.
7. **`backup-folder.ts:107-125`: the first run does not flush the backup folder itself** (marker, `files`, `sets`). After a power cut the entries may be missing although `create` had finished. Spec 4.3 says that everything is flushed.
8. **Proofs without a failing test.** No test makes Rows or Migrations fail. Replacing `if (want !== have)` in `prove.ts:55` with `if (false)`, or removing the comparison in `prove.ts:79`, breaks no test I read. The same holds for removing the `staff_audit_log` entry from `APPEND_ONLY` (`databases.ts:33`). I rate this minor because AC-03 names only Evidence, Append-only and 2FA key. It is the cheapest protection against a check that passes wrongly: seal a manifest with another count and expect `FAIL Rows`.
9. **`connections.spec.ts:32`: "never more than seven" is not measured.** It counts only while a dump is held, and expects six. Running the six dumps in parallel could pass it. Suggestion: add a run with exactly seven free connections that must succeed.

## Judgement on the points you asked about

- **PostgreSQL as process 1:** the handling is complete for the cases the tool can cause. The wrapper waits for both of its processes, so neither is orphaned when the input closes, when the tool is killed, or when `pg_dump` ends at once. `psql` and `pg_restore` are started directly by `docker exec`, not by a shell that could orphan them. What remains is somebody killing the wrapper `sh` itself inside the container.
- **Cryptography:** no defect found. Each file has its own salt, derived key and nonce; the header and role are authenticated; the tag length is fixed; the stored checksum is compared before decryption.
- **Prune:** no path found that removes a file listed by a readable kept set, follows a link, or deletes a foreign file. An unreadable kept manifest stops file removal.
- **Source server:** only `SELECT`, `pg_export_snapshot` and `pg_dump`. Snapshots close before the files are copied.
- **Secrets:** none found in arguments, container settings or messages. See minor 2 for the environment of `git`.
- **`BACKUP.md`:** correct against the code except lines 86, 115, 116 and 117 (M-1, minors 3, 4 and 6).

## AC to test

All tests are at the planned layer. "Can fail" is my reading of the assertions; I did not run the integration tests.

| AC | Layer | Test | Can it fail? |
|---|---|---|---|
| AC-01 (P1) | integration | `create.spec.ts:20, 57, 80, 101, 113, 125` | yes |
| AC-02 (P1) | integration | `check.spec.ts:53, 87, 94, 106`; `compose.spec.ts` | yes; M-2 is not covered |
| AC-03 (P1) | integration + unit | `check-fails.spec.ts:14, 28, 42, 58`; `messages.spec.ts` | yes for a, b, c; see minor 8 |
| AC-04 (P1) | unit + integration | `crypto.spec.ts`, `manifest.spec.ts`, `refused.spec.ts:83, 100, 109` | yes |
| AC-05 (P2) | unit + integration | `settings.spec.ts` (both), `safety.spec.ts:33` | yes |
| AC-06 (P2) | unit + integration | `folder.spec.ts` (both) | yes |
| AC-07 (P2) | integration | `interrupt.spec.ts:37, 55, 73, 113`; `check.spec.ts:113, 127` | yes |
| AC-08 (P2) | integration | `changes.spec.ts:19, 49, 65` | yes |
| AC-09 (P1) | unit + integration | `retention.spec.ts`, `prune.spec.ts:47, 70, 82, 95, 119` | yes |
| AC-10 (P3) | acceptance only | `BACKUP.md` | open: the table of recovery tests (line 123) has no run yet, as the pipeline log says |
| AC-NFR-01 (P1) | unit + integration | `messages.spec.ts`, `leak.spec.ts:31, 73, 85` | yes; large restore error not covered (M-1) |
| AC-NFR-02 (P2) | integration | `size.spec.ts:17`, `connections.spec.ts:32, 55` | memory and time yes; the limit of seven only partly (minor 9) |

No weakened assertion, skip or retry found. No E2E test, as planned.

## Checks

Run:

- `node .claude/hooks/guard.mjs verify stage1-backup`: criteria intact, exit 0.
- `pnpm --filter backup test:unit`: 96 passed, exit 0.
- `pnpm --filter backup typecheck`: exit 0.
- Two small local scripts, without Docker: the `EPIPE` case and the lock with a live foreign process ID.
- The real `.env` was parsed by `Settings` to see that the source settings are accepted. No value was printed.

Not checked:

- The integration tests, the `backup:*` commands, and anything with real Docker, PostgreSQL or storage.
- The deliberate breaks, and that the digest is multi-platform. Both are reported in the pipeline log.
- Ctrl+C through `pnpm`: the tests send signals to the Node process directly.
- exFAT or network disks. A trial with a disk image was blocked by the pipeline guard, and I did not work around it.
- The CI job on Linux; lint; the lockfile beyond the presence of the `tools/backup` entry.
- Duration and memory with the Kyiv map.

**CHANGES REQUESTED**: blockers 0, majors 2 (M-1, M-2), minors 9.

---

# Round 2

Scope: M-1, M-2, the connection fix, and the lines these changed, including the test support and `BACKUP.md` section 6.

**Verdict: PASS.** Blockers 0, majors 0, new minors 2.

## Open findings

| Finding | State | Why |
|---|---|---|
| M-1 | **FIXED** | `docker.ts:127-129`: a rejected `drain` is swallowed, the loop stops on the destroyed input, and `child.finished` decides. An abort still wins (`:134`), and an error of the source still stops the child. I ran `docker-input.spec.ts`: passed. The 40 MB case is the one that gave `EPIPE` 5 of 5 times in round 1. `ChildError` then becomes `FAIL Databases`, and `checked.enc` is removed (`check.ts:62-63`, read) |
| M-2 | **FIXED** | `prove.ts:148`: only rows of existing complaints, as spec 4.5 says. The check of closed complaints is unchanged, so missing evidence still fails. A complaint lost in the restore is still caught by Rows. The new test (`changes.spec.ts`, last) puts a `READY` row with an unknown complaint on an unattached file. The old query reported exactly that row, so the test can fail |

## The connection fix (`source-databases.ts:178-211`)

**Safe: yes** (by reading; not run).

- **Errors:** when `pg_dump` fails or the reader stops early, `yield*` leaves the generator and the wait is skipped. The `ChildError` reaches `create.ts` as before.
- **Abort:** the pause and the queries both end with an error, and `main.ts:58` prints `Interrupted` for any error after an abort.
- **Snapshot:** both statements are allowed in a read-only transaction and do not change the snapshot. `pg_stat_clear_snapshot()` is needed, because the activity view is otherwise cached for the whole transaction.
- **Limit:** at most about 2 s per database, also when somebody else is dumping it.
- **Cost:** if the connection of an already dumped database is lost, the run now fails at once. That is a clean failure.

**Explanation: possible, not established.** See N-1.

## New minors (do not affect the verdict)

- **N-1 The sample of 8 has a second explanation that was not excluded.** In the kept samples (`perf/conn` in the scratchpad) the 8 is the *first* non-zero sample, followed by 6 and then 7s. That also fits the counting before any dump: `facts` runs `count(*)` on large tables, and PostgreSQL may use two parallel workers by default. They appear in `pg_stat_activity` under the `application_name` of their leader, so 6 + 2 = 8. They are not client connections and do not use `max_connections`, so AC-NFR-02 would not have been broken. Against it: the later close samples never showed 8. A changed query plan after the first vacuum could explain that. I did not see the sampling query and could not test this. Confidence: medium that it is possible, low on which one it was. Suggestion: keep the fix, which is right for the overlap it describes. Call the cause unconfirmed in the pipeline log. Count only `backend_type = 'client backend'` in further measurements.
- **N-2 Failed test runs leave the tool running.** Four `create` processes of the test support, started between 14:45 and 14:55, still run without a parent (IDs 32886, 33983, 36241, 75000). I looked at two: each waits for a `docker` call that the test holds and never released. When an assertion fails before `release`, nothing stops the child; `connections.spec.ts:32` has this form. This is not a defect of the tool. Suggestion: end every started child when the `World` closes, and stop these four.

## Tests and documents

- **Seven free connections** (`connections.spec.ts`): a sound guard for the whole run. As stated, it does not prove the wait.
- **190 MB test** (`check-fails.spec.ts`): it checks the message, the exit code, the removed record and the removed container. That it passes without the fix is recorded honestly; `docker-input.spec.ts` is the proof of M-1.
- **`data-d.ts`, `large-data.ts`:** kept connections are used only after `keepConnections`; other cases behave as before. No assertion was weakened, and there is no skip or retry.
- **`BACKUP.md` section 6 (AC-10):** the numbers agree with `large-data.ts` (5,002 complaints, 1,001 closed, 3,013 files, 21 staff). The duration and result are taken from the pipeline log.
- **AC to test:** changes against round 1: AC-02 now covers M-2, AC-03 and AC-NFR-01 cover the large failed restore, AC-NFR-02 has the guard, and AC-10 has its record.

## Checks

Run: `guard.mjs verify stage1-backup` (criteria intact, exit 0); `pnpm --filter backup test:unit` (96 passed, exit 0); `pnpm --filter backup typecheck` (exit 0); `npx vitest run test/docker-input.spec.ts` (2 passed, exit 0).

Not checked: the other integration tests, including the new ones for M-2, 190 MB and seven connections; that the tests fail without the fixes (reported by the orchestrator); the wait against a real server; lint; CI on Linux; the recovery test itself. The nine minors of round 1 were not looked at again.

**PASS**: blockers 0, majors 0, minors 9 from round 1 and 2 new.

---

# Round 3

Scope: the fixes of the acceptance defects D-1 and D-2, their tests, and the new paragraph in `BACKUP.md` section 3.

**Verdict: PASS.** Blockers 0, majors 0, new minors 6.

## Findings

| Finding | State | Why |
|---|---|---|
| D-1 (blocker) | **FIXED** | `backup-folder.ts:149-160`, `prune.ts:46-54`: every link, and every folder that is neither a set name nor a `.partial` name, adds a `null` manifest. `filesToRemove` then returns nothing. The entry is named and the exit code is 1. The new tests (`prune.spec.ts`, last) compare the whole list of stored files, so they can fail |
| D-2 (major) | **FIXED** | `check-container.ts:8-14, 45-51`: the container carries the folder ID and a hash of the real path, and Docker requires both filters to match. AC-07 still holds by reading: the next check of the same folder computes the same two labels. The new test releases the original check after the check of the copy and expects it to pass, so it can fail |

## The changed link test: justified

Spec 4.6 says that no stored file goes when the manifest of a remaining set cannot be read, and that this exits 1. A link or an unknown folder in `sets/` can be such a set. The locked AC-09 puts only `notes.txt` into the backup folder itself, not into `sets/`, so its exit 0 is not touched. The old exit 0 was a choice of the test, not a requirement. The test still checks that links are not followed and that foreign things stay in `sets/`. One proof was lost: see R-1.

## Other paths that could delete a needed file

| Path | Result |
|---|---|
| Other upper or lower case (`...t...z`, `.PARTIAL`), Finder copies (`... 2`), impossible dates | Safe: neither a set nor `.partial`, so unknown. Name rules run |
| A set inside another folder in `sets/` | Safe: the outer folder is unknown |
| Valid but wrong name, not expired | Safe: the manifest is bound to the name, so it is refused and no file goes |
| Valid but wrong name, expired | The set itself is removed when a newer good set exists. This follows spec 4.6 (expired sets go even when unreadable). Not new |
| Renamed to `<set>.partial` | Files can go, and the next `create` removes the set. By design: that name means "unfinished" (spec 4.3) |
| Moved out of `sets/` without a link, or packed into an archive file | Files can go. The tool cannot know; `BACKUP.md` warns |
| Another backup command at the same time | Safe: the lock |
| A person renames a set back while `prune` runs | Small window, see R-2 |

## New minors (do not affect the verdict)

- **R-1 `prune.spec.ts`, link test: foreign files in `files/` are no longer proven safe.** The link and `song.mp3` in `files/` are now tested only in a run that removes no stored file at all. Removing `it.isFile() && isStoredName(it.name)` in `backup-folder.ts:164` would delete them in a normal `prune`, and no test I found would fail. The code is right today. Minor because AC-09 itself names only `notes.txt` in the backup folder, which is still covered. Confidence: high. Suggestion: put both into `files/` in the first AC-09 test, where files are really removed.
- **R-2 `prune.ts:16` and `:46`: the sets and the unknown folders are listed at different times.** Between them `prune` may read every stored file of a set, which can take minutes. If a person gives a renamed set its old name back in that time, it is in neither list, and its stored files are removed. Unlikely, but the loss is permanent. Confidence: high on the logic, not run. Suggestion: list the sets again just before removing files, and treat every set that is not in `kept` as unknown.
- **R-3 `prune.ts:48-51`: the advice is wrong for a link.** A link with a correct set name gets "If it is a renamed backup, give it its old name back. If not, move it out of there". An operator who moved the set and left the link did not rename it, so the second sentence applies. After removing the link, the next `prune` deletes the stored files of that set. Suggestion: "If it is a backup that was renamed or moved, put it back under its old name. Remove it only if it is not a backup."
- **R-4 `check-container.ts:11-14`: a leftover is not found after the folder was moved.** After `SIGKILL`, a folder that is renamed, or a disk that is mounted under another path, no longer matches. The container with the restored data stays in memory until somebody removes it or Docker restarts. The same holds for `/System/Volumes/Data/...`, which `realpath` keeps as a different path (run); another upper or lower case gives the same path (run). AC-07 is about the same folder and holds. Suggestion: one line in `BACKUP.md` section 5 on finding such containers by the label `msrp.backup.folder`.
- **R-5 Spec 4.6 does not mention the new rule.** It still says only "Anything else in the folder stays". Suggestion: add that an unknown folder or link in `sets/` counts as an unreadable set.
- **R-6 `BACKUP.md` section 3 does not say that `prune` then exits with 1,** as section 1 does for a changed key. Otherwise the paragraph agrees with the code.

Backlog 20 (a set folder with a changed name) is closed by D-1. Backlog 5 is closed by D-2.

## AC to test (changes only)

| AC | Layer | Test | Can it fail? |
|---|---|---|---|
| AC-07 (P2) | integration | `check.spec.ts`: leftover after `SIGKILL`; last test: copied folder | yes |
| AC-09 (P1) | integration | `prune.spec.ts`: last test, two cases; link test | yes; foreign files in `files/` see R-1 |

No skip or retry was added. No class of defect recurred, so there is no SKILL-IMPROVEMENT.

## Checks

Run: `guard.mjs verify stage1-backup` (criteria intact, exit 0); `pnpm --filter backup test:unit` (96 passed, exit 0); `pnpm --filter backup typecheck` (exit 0); a read-only script for the name rules, `filesToRemove` and `realpath` with other spellings (exit 0).

Not checked: the integration tests, including the new ones, and that they fail without the fixes (reported by the orchestrator); the two labels against real Docker; the race of R-2 in a real run; lint; CI on Linux. The tester reports were not read (independence rule), so D-1 and D-2 are taken from the task description. Earlier minors were not looked at again, except backlog 5 and 20.

**PASS**: blockers 0, majors 0, new minors 6.
