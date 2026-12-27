# Test plan: stage1-rollback (slice 9b-2)

Date: 2026-12-27. Tier: Standard. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `tools/backup/test/support`, the code at `0a346df` and `176750b` (read only). Nothing was run.

All nine corrections of section 8 are in the specification and the criteria since 2026-12-27.

No automated test is added (D-02). **E2E budget 0:** no Playwright spec is written or kept.

## 1. Criterion to proof

"Trial" is one run by the orchestrator with throwaway scripts in the scratch folder. "Tester" is one independent agent.

| AC-ID | Behaviour                                   | Proof                                                                                                 | Who                                                       | What the tester adds, without repeating the trial                                                                                                                                                                                            |
| ----- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | Older version works on the current database | trial by API; snapshot S1 = S2; process folders and commit; `backup:create` and `backup:check` output | orchestrator                                              | During the pause: process folders and `HEAD` of the platform folder; public reason list and C-O as a guest; reads the recorded statuses, emails and the eight proofs; runs the comparator again on S1 and S2                                 |
| AC-02 | Older portal and panel with newer data      | browser; the reload of the present sessions is in the trial                                           | tester (screens), orchestrator (sessions)                 | Performs it (section 3)                                                                                                                                                                                                                      |
| AC-03 | Way forward keeps everything                | trial by API; S3 = S4, S1 to S3, S3 to S5; containers and volumes before and after                    | orchestrator                                              | Afterwards, offline: runs the comparator again on the saved snapshots, reads the listed differences against spec 4.4, compares the two container and volume lists                                                                            |
| AC-04 | Instruction and record                      | reading                                                                                               | code review (commands against both versions), then tester | Follows the link from `BACKUP.md` section 5; finds the nine parts; checks each record cell against the trial outputs; checks that every step not run as written is named; `git status` shows nothing under `apps/`, `services/`, `packages/` |

Layer: all four are `acceptance-only` (no lower automated layer can hold two commits, and D-02 excludes one). Acceptance check: AC-02 and AC-04 by the tester; AC-01 and AC-03 by the trial record, which the tester checks as above.

Kept outputs, under `reviews/acceptance-state/stage1-rollback/`: step log with exit codes and times, process folders and commits, API statuses, email subjects, comparator reports, container and volume lists. No keys, cookies, passwords or `.env` there. Snapshots hold password hashes and sealed secrets: they stay in the scratch folder until acceptance ends, then are deleted.

## 2. The `--code` option

Automated checks only, no new test file. Run all `test:stack` commands from the working repository (SPEC-ISSUE 2).

| Check                                                                                                                                 | Expected                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `--code relative/path`; a missing folder; a folder without `services`; `--code` with no value. Use a stack folder that does not exist | Exit not 0, the message is about the code folder, not about a missing `.env`               |
| One refused value while the services run                                                                                              | Exit not 0; `pids` unchanged and all processes alive (refusal comes before `stopServices`) |
| A folder with `services` but nothing installed, services stopped                                                                      | Exit not 0 within the 60 s wait of `startServices`; `stop` leaves no process               |
| Start without `--code` (after the restore, before the residents)                                                                      | Every process has its working folder in the working repository; then `stop`                |
| Start with `--code <platform>`                                                                                                        | Every process has its working folder in the platform folder                                |

Process folder: `lsof -a -p <pid> -d cwd`.

## 3. AC-02 for the tester

**When.** The trial pauses in B5, after the API journeys and before B6. The older services still run, and the orchestrator has started `service-portal` and `admin-panel` from the platform folder. The orchestrator stops them when the tester has finished, then does B6 and B7, so the backup and S3 include what the tester changed.

**Present sessions (P-8), not the tester.** A new browser cannot hold the tabs of step 6. The orchestrator keeps the storage state of its two sign-ins of the current version, reloads both pages right after B4 (within 30 minutes of their last use, with no new sign-in), records that both show the signed-in person, and changes nothing.

**What the tester gets, in the prompt:** the two addresses; the executor and the platform admin with password and one unused recovery code each (`people.md`; the authenticator needs a generator that the browser does not have); the number of C-O; the number of one complaint that the executor has taken, made for the tester only. No keys and no stack folder.

**First:** see that C-O and the taken complaint are on the screen with the given numbers. If not, stop.

**Changes allowed, and no others:**

1. reject the prepared complaint with "Rollback trial" and a comment;
2. set "Reopening window, days" from 8 back to 7, save, reload.

These give new rows (sessions, log, outbox, delivery) and changed rows in the complaint, the city setting and the staff account (second-factor state). The record names them. If the tester does not get to change 2, the orchestrator does it and records that AC-02 failed or was not run, because AC-03 expects 168 hours.

**Also observed:** the dialog offers "Rollback trial" and "Duplicate (trial)", not "Spam"; C-O shows "Duplicate"; no reasons page; no Help; interface in English.

**Tool limit.** The `tester-a` agent has no shell and its hook does not let it read `docs/app-core`. It can do AC-02 only. For AC-04 and the offline checks use a tester with read and shell access, as the command-line tester of 9b-1 had, told not to read the diff or other reports; or give those to the code review. Do not change the hook.

## 4. The comparison can fail

Done once, after the restore and before the residents, on the disposable system, so that nothing later depends on it.

| Change                                                                          | Comparator must report                                                             |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Two snapshots with nothing changed                                              | no difference, exit 0                                                              |
| One column of one row updated (a table without a log trigger), then put back    | that table, key and column; exit not 0                                             |
| A probe object added to the media bucket, then compared the other way round     | one missing object                                                                 |
| The same probe written again with other bytes                                   | one changed object                                                                 |
| In a copy of the saved file: one `complaint_log` line altered, one line removed | a changed log row and a missing row, also in the "first is inside the second" mode |

After put-back and removal the next snapshot equals the first. Guard against an empty snapshot: the number of tables per database equals that of `information_schema`, both buckets have objects, and in S1 the rows of C-O, C-A and C-W are present. Take sequence values too (SPEC-ISSUE 6).

## 5. Order and time

Times are only those measured in the repository; "no figure" means none exists.

| #   | Work                                                                          | Measured                                                                                                                                            | Beside it                                            |
| --- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1   | `--code`; type check, lint, `safety.spec.ts`; refused values                  | no figure                                                                                                                                           | comparator and trial scripts; draft of `ROLLBACK.md` |
| 2   | Clone, worktree, two installs; `test:stack up --system`; safety checks of 4.1 | no figure                                                                                                                                           | draft of `ROLLBACK.md`                               |
| 3   | Restore, start, `verify`; start without and with `--code`; section 4          | restore 4 s and `Verified` 2 s after the start (`BACKUP.md` section 12, small platform); services ready 5.0 s (`nfr-performance.stage1-restore.md`) | reading only                                         |
| 4   | Residents, reason journeys, browser sign-in, email in flight, stop, S1        | no figure                                                                                                                                           | nothing                                              |
| 5   | B1 to B4, S2                                                                  | start: as in 3; install: no figure                                                                                                                  | nothing                                              |
| 6   | Session reload, API journeys                                                  | no figure                                                                                                                                           | nothing                                              |
| 7   | Tester: AC-02 and the live checks of AC-01                                    | no figure                                                                                                                                           | nothing else writes                                  |
| 8   | B6, B7, S3                                                                    | `create` 45 s, `check` 12 s on 1.7 GB of data (`BACKUP.md` section 12); this data is far smaller, no figure for it                                  | nothing                                              |
| 9   | F1 to F3, AC-03, S4, S5, `down`, second container list                        | start: as in 3                                                                                                                                      | nothing                                              |
| 10  | Record, code review, tester: AC-03 and AC-04                                  | no figure                                                                                                                                           | each other, no containers needed                     |

The trial is one disposable set-up; at most two may exist, and no suite with containers is run during steps 3 to 9. Between the last use of the staff cookie (step 4) and its use in step 6 there must be under 30 minutes: install the dependencies of `176750b` once in a throwaway clone before step 2 so that B2 reads from the store. The account that is deleted must have signed in within the last 10 minutes. One authenticator code works once: two sign-ins of one person need two 30-second steps.

## 6. Regression scope

Only `test:stack` changes: `stack-system.ts` is imported by `stack.ts` alone, and no suite imports either.

- `pnpm --filter backup typecheck`, `pnpm lint` (also checks the new documents).
- `pnpm --filter backup exec vitest run test/safety.spec.ts`: it reads every support file and refuses `--env-file`, `infra:up`, `infra:down` and `env:start` in them, also in a comment.
- The default start is proven by section 2.

Not needed: `test:integration`, `test:system:backup`, unit, contract, API, Storybook. A defect that needs a product fix brings its own tests (D-10).

## 7. Data, environment and gaps

Needs: Docker with the images of the 9b-1 system tests (`msrp-media-tools`, `msrp-clamav`, `msrp-tippecanoe` among them), ports 5173 to 5175 free, Chromium, invented data of the story plus new residents with language `uk` (the criteria expect Ukrainian reason names in emails). No flags, no external calls.

Gaps, to be named in the record:

- `pnpm dev`, the real containers and `~/msrp-backups` are not tried (spec 4.6).
- Steps back over 8a-1, 8a-2, 8b-1; restarting stopped containers; `--lost-2fa-key`.
- `citizen-web` and Ukrainian screens of the older applications.
- The present-session check is not independent (section 3).
- The exploratory charters of `risk.md` section 5 are not planned.

## 8. SPEC-ISSUE

All applied on 2026-12-27, before the approval. The line numbers are those of before.

| #   | Where                                      | Problem                                                                                                                                                                                                                                                           | Proposed                                                                                                                                                        |
| --- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `acceptance-criteria.md:14`, `:22`         | **Blocking.** 169 hours cannot be saved: only whole days are accepted (`city-settings.ts`, `isAllowed`; `SETTING_RANGES.reopenWindowHours.size` is 24), in both versions. The panel field is "Reopening window, days"                                             | AC-01: "from 168 to 192 hours (7 to 8 days)". AC-02: "from 8 back to 7 days, and 7 is still shown after a reload". `:29` stays                                  |
| 2   | `spec.md:67`, `:82`, `:87`, `:111`         | **Blocking.** `test:stack start --code` cannot run from the platform folder: at `0a346df` there is no `--code` yet, and at `176750b` there is no `tools/backup`                                                                                                   | Every `test:stack` command runs from the working repository, with `--code <scratch>/platform` for the platform folder                                           |
| 3   | `spec.md:65`, `:86`; `:132`, `:135`        | `git switch -` works only if the folder was on a branch before `checkout --detach`. "on a commit equal to `0a346df`" allows a detached clone, and then F1 and the operator's step fail (by git's rules, not run). The working branch may also move past `0a346df` | Trial: the clone is on a branch at `0a346df`. Instruction: note the branch name and the commit; on a detached checkout use `git switch --detach <noted commit>` |
| 4   | `spec.md:56` against `:67`, `:84`          | The terminal must export no name of `.env`, but `keys.sh` exports `TOTP_ENCRYPTION_KEY`, which is one                                                                                                                                                             | "except the keys of `keys.sh`, equal to `.env`, exported only in the shell of the backup commands"                                                              |
| 5   | `spec.md:68`                               | "at most three each" has no source: the limit is 10 complaints a day (`initial-data.ts`, `complaints_per_day`)                                                                                                                                                    | Drop the bracket, or "within the daily limit of 10"                                                                                                             |
| 6   | `spec.md:94`                               | The snapshot holds no sequence values, so a lost or lowered complaint number sequence passes                                                                                                                                                                      | Add "and the value of every sequence"; S1 = S2 and S3 = S4 equal, later ones not lower                                                                          |
| 7   | `acceptance-criteria.md:13`, `spec.md:103` | "otherwise 401" lets AC-01 pass without showing that a staff session survives the switch (D-08)                                                                                                                                                                   | "it is used within 30 minutes and answers 200; if not, that part is NOT RUN and is repeated"                                                                    |
| 8   | `acceptance-criteria.md:19`, `:20`         | An independent tester cannot reload tabs that the trial signed in                                                                                                                                                                                                 | "the reload of the present sessions is shown by the trial; the screens are seen by the tester"                                                                  |
| 9   | `spec.md:38`                               | P-1 does not say that a refusal comes before running services are stopped, or what an uninstalled folder does                                                                                                                                                     | Add: "refused before anything is stopped; a folder that cannot start ends with an error"                                                                        |

Checked and correct: 404 of the admin reasons route at `176750b` (it is not in `CATALOG_ADMIN_ROUTES`; it gives 404 without a sign-in too, so the 200 of AC-03 is the needed counterpart); 400 `VALIDATION_FAILED` for a disabled reason; the reason codes, names and order; "Road surfacing"; 168 hours as the initial value; `/health/ready` on all seven (the gateway's answers without looking at the others); line 6 of `pids`; a second sign-in ends no earlier session; staff idle limit 30 minutes (absolute 12 hours); sign-in and email limits of the stack are 1000; the command of spec 5 part 2 shows only catalog `0004` and its journal.

## 9. Counts

4 criteria, each once. Layers: acceptance-only 4; unit, integration, contract, API, E2E 0. New automated tests 0. Proof: trial record (AC-01, AC-03), browser (AC-02), reading (AC-04). E2E budget 0.
