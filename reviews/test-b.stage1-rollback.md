# Tester B: stage1-rollback (slice 9b-2), round 1

**Verdict: REJECTED.** 0 blockers, 2 majors, 6 minors. (Superseded by Round 2 at the end.)

## 1. Under test

Working tree on `0a346df` with uncommitted `ROLLBACK.md`, `BACKUP.md`, `SLICES.md` and test support. Older version `176750b`. No browser. Nothing of the trial was running; the trial was checked from its records and snapshots. git 2.54.0.

## 2. Validation: operator reads BACKUP.md section 5, then ROLLBACK.md

The link is at the top of section 5 and is easy to find. All nine parts of spec section 5 are there. The order of the steps back and forward is sound, and no listed command recreates containers or migrates down. The operator is stopped or misled at section 2 (D-1).

| Spec part | Present | Note |
| --- | --- | --- |
| 1 go back or restore | yes | The pre-switch backup needs keys, but the pointer to them is only in section 4 (D-6) |
| 2 when the steps apply | yes | The command is broken (D-1) |
| 3 commands back | yes | The backup before the switch is in section 1, not among the steps |
| 4 while back | yes | |
| 5 it worked | yes | |
| 6 way forward | yes | D-3 |
| 7 missing, who is told | yes | |
| 8 limits | yes | 8a-1, 8a-2, 8b-1 are named |
| 9 record | yes | D-2, D-4, D-5 |

## 3. Git steps (throwaway clone)

**NOT RUN.** The pipeline guard blocked the clone, checkout and worktree commands ("mutating git commands are not allowed for this agent") and also `mkdir`/`cp`/`rm`. I did not work around it. No clone or folder was created by those blocked calls, so there is nothing to remove. `pnpm` commands were not run either.

Read-only substitutes. These are reasoning, not observation:

- `176750b` has no `ROLLBACK.md`, no `BACKUP.md` and no `tools/backup` in git. Ignored files such as `node_modules` would stay on disk.
- `.env` is ignored and `.gitignore` is the same in both versions, so the checkout should leave it.
- `(umask 077; cp .env ...)` into a new worktree should give mode 600.
- `git worktree remove` should remove the second folder with its ignored `.env`.
- The working `ROLLBACK.md` is not committed, so a worktree made from `HEAD` today would not have it.

Run for real: section 2's `git diff` in the repository (D-1).

## 4. AC cross-check

| AC | Result | Evidence |
| --- | --- | --- |
| AC-01 | **NOT PROVEN** in one sentence, rest PASS by records | `steps.log`, `journeys.mts`, recomputed comparisons. See D-2 |
| AC-02 | NOT RUN | Not asked |
| AC-03 | **PASS** by records | `steps.log`; S3 = S4; containers and volumes before and after are identical (30 and 265 lines, including the six `msrp-*-1`) |
| AC-04 | **FAIL** | D-1, D-4 |

Recomputed with `compare.mts`: S1 = S2 equal; S3 = S4 equal; S1 to S3 31 kinds; S3 to S5 7 kinds. These match the saved `compare-*.txt`. Every difference fits spec 4.4:

- new rows and objects;
- journey changes: recovery code `used_at`, staff `totp_last_step`, category name and version, setting `updated_at`/`updated_by`;
- background: session `last_seen_at`, city `synced_at`;
- the rejection reason renamed at F2 (S3 to S5 only).

No row or object is missing and no sequence is lower.

Record against the logs: rows and files 879/23 and 1,001/37, both 9 s times, `backup:check` 7 s (timestamps 20:45:12 to :19) and the commits are all there. `backup:create` 1 s is only consistent with the timestamps (at most about 2 s).

## 5. Defects

### D-1 (major), AC-04: the command that says whether the steps apply prints nothing

- Steps: in the repository, run the command of `ROLLBACK.md` section 2: `git diff --stat 176750b HEAD -- 'services/*/drizzle'`.
- Expected: catalog `0004` and its journal.
- Actual: no output, exit 0. With `--name-only` also nothing. Over the whole history, from the first commit, also nothing. A wildcard pathspec must match the whole file path, so `.../drizzle` matches no file.
- Effect: the operator either stops, because the page says the command "has to show that one migration", or reads the silence as "no other migration". The second reading lets a later, untried migration pass, so the guard can never refuse.
- With `'services/*/drizzle/*'` the output is `0004_rejection_reason_admin.sql` and `meta/_journal.json`. `--stat` shortens the first path to `.../drizzle/0004...`, so `--name-only` is clearer.
- `steps.log` has no run of this command, so the trial did not catch it.

### D-2 (major), AC-01 and record: no evidence for the backup proofs

- AC-01 says "no proof fails or says `NOTHING TO CHECK`". The record says "all eight proofs passed".
- The log holds only `exit 0: pnpm backup:check`. The output went to `out/last.log`, which later commands overwrote; it is empty now. I found no other copy among the logs I may read.
- Exit 0 excludes a failed proof. It does **not** exclude `NOTHING TO CHECK`: in `check.ts` and `proofs.ts` an empty proof is not a failure.
- Fix: attach the saved output if it exists elsewhere (then this falls away), or repeat the check, or reword the record to what was seen.

### D-3 (minor): way forward can be run in the wrong folder

Section 4 leaves the terminal in `../msrp-current` (`cd` without a subshell). Section 5 says "In the folder of the platform" and gives no `cd`. From the second folder, `git switch`, `pnpm dev` and then `git worktree remove ../msrp-current` would probably all be accepted, and the last removes the folder the platform runs from (not run, by reading). Add the `cd` command.

### D-4 (minor), AC-04 / spec 4.6: "Not run as written" is incomplete

Missing:

- `backup:create` and `backup:check` before going back (section 1). The log has one backup run only, on the older version.
- the section 2 command;
- the `git branch --show-current` and `git rev-parse HEAD` notes (no log line);
- the older dependencies were installed once before (spec 4.2 step 7), so the 9 s does not include a first install.

### D-5 (minor): small inaccuracies and missing detail in the record

- "with about 1 s for the comparison": each switch holds snapshot time of about 2 s (two snapshots, back: 20:41:36-37 and :39-40).
- Spec 4.4 says the record names the rows changed by journeys. It gives no table or column (`recovery_code.used_at`, `staff.totp_last_step`, category, setting).
- The log does not show that the backup ran in the second folder (no working folder is logged).
- "Did not come again" was checked for one author's mailbox only.

### D-6 (minor): section 1 backup has no pointer to the keys

"First run `pnpm backup:create` and `pnpm backup:check`" does not say to set the keys (`BACKUP.md` section 1) or what to do if the check fails.

### D-7 (minor): second attempt is not covered

If `../msrp-current` is left from an aborted attempt, `git worktree add` will refuse and the page does not say what to do.

### D-8 (minor): my own side effect

`compare.mts` appends to the scratch `out/steps.log`. My recompute added 5 lines stamped 20:47 to the trial's scratch copy. The retained `reviews/acceptance-state/stage1-rollback/steps.log` is unchanged. An untouched copy is at `/private/tmp/claude-501/s/779546237886/scratchpad/testb-steps.bak`.

## 6. SPEC-ISSUE

Spec section 5, part 2, prescribes the same broken command as D-1. It should read `git diff --name-only 176750b HEAD -- 'services/*/drizzle/*'`. The locked criteria need no change.

## 7. NOT RUN

- The clone test of the git, `cp` and worktree steps (guard).
- All `pnpm` commands, Docker, services, browser, AC-02.
- Screenshots, snapshot files (read only through `compare.mts`), `keys.sh`, `.env`, `state.json`, `browser-*.json`, `people.md`.
- "7 complaints, 20 files and a small map": only consistent with the complaint numbers and object counts, not counted row by row.

---

# Round 2 (retest of D-1 to D-7)

**Verdict: ACCEPTED.** 0 blockers, 0 majors. Minor remainders of D-3, D-4, D-5 and D-6 for the backlog.

Same working tree on `0a346df`. Only git reads and file reads; no `pnpm`, no Docker, nothing changed but this report.

## R2.1 Defects

| ID | Result | Evidence |
| --- | --- | --- |
| D-1 (major) | **Fixed** | Run below |
| D-2 (major) | **Fixed** | See below |
| D-3 (minor) | Fixed in substance | Section 5 step 2 now says "not in the second one". Still no `cd` command, and section 4 still ends the command block in `../msrp-current` (the text after it says to go back) |
| D-4 (minor) | Mostly fixed | The section 1 backup, the section 2 command, `infra:up` and the earlier download of the packages are now stated. The `git branch --show-current` / `git rev-parse HEAD` notes are still not mentioned and have no log line |
| D-5 (minor) | Mostly fixed | "About 2 s" matches the log. The rows that differ are named and match `compare-S1-S3.txt` and `compare-S3-S5.txt`. The backup folder question is answered (below). "Did not come again" is unchanged |
| D-6 (minor) | Fixed for the keys | Section 1 points to `BACKUP.md` section 1. It still does not say what to do if the check fails |
| D-7 (minor) | Fixed | Section 3 step 3 says to remove an old `../msrp-current` first. The sentence comes after the command block, so an operator who pastes the block reads it after the refusal; harmless |

D-1, run in the repository with `git diff --name-only <start> HEAD -- 'services/*/drizzle/**'`, exit 0 each time:

- `176750b`: exactly the two lines the page shows.
- `a943c97`: three lines, with `0003_settings_admin.sql` in addition. The command does reveal another migration, so the operator would stop.
- `b8c2057`: the same two lines as `176750b`. This is not a failure of the check: that start is already after `0003`.
- `HEAD`: nothing, which the page treats as "do not follow".

The command compares commits, so it does not see uncommitted migrations. That does not matter for a deployed version. Spec section 5 part 2 now carries the same command, so the round 1 SPEC-ISSUE is closed.

D-2: `backup-while-back.txt` proves the sentence of AC-01 and the record.

- All eight proofs say `PASS`, each with a count above zero; none says `NOTHING TO CHECK` or fails.
- The stamps 20:45:12 (`create`) and 20:45:19 (`check`) are the same as the two lines in `steps.log`. The set name `20261227T204511Z` and data time 20:45:11 fit "finished in 1 s", and 20:45:12 to :19 fits "Checked in 7 s".
- `steps.log` shows the seven processes at `176750b` at 20:45:10 and the services stopped at 20:45:22, so the backup was made while the older version ran.
- 37 files matches snapshot S3 (34 + 3 objects).
- The backup ran `tools/backup/bin.mjs`, which `176750b` does not have, so it did not run from the platform folder at that version. The output does not name the working folder.
- Limit: the file is an extract from the session log (the orchestrator's statement). I did not see that session log, and the head of the `create` output is not in the extract.

## R2.2 Sections 1 to 6 read again as an operator

The order still works. Backup, the check that the steps apply, the second folder, stop, older version, daily backups, way forward.

- `infra:up` in section 5 step 3 comes after `git switch`, so it does not contradict the ban in section 3. After a restart of the computer the path is: stop, switch, install, `infra:up`, migrate, `dev`. None of the steps before `infra:up` needs a container. Read only, not tried; the page says so.
- The stopped-containers paragraph sits under "It worked when" in section 3 and sends the reader to section 5, which is clear enough.
- `infra:up` after stopped containers is listed under "Not run as written".

No new blocker or major from the changed lines.

## R2.3 Git steps: evidence of the orchestrator, not my observation

The orchestrator reports a run in a throwaway clone that worked: the copied `.env` has mode 600; `ROLLBACK.md` is readable in the second folder and absent at `176750b`; `git switch` returns to the branch; `git worktree remove` removes the second folder with its `.env` without `--force`. I did not repeat or see it.

## R2.4 AC verdicts

| AC | Result | Evidence |
| --- | --- | --- |
| AC-01 | **PASS** by records | The open sentence is proven by `backup-while-back.txt`; the rest as in round 1 |
| AC-03 | **PASS** by records | As in round 1; the differences in the record match the saved comparisons |
| AC-04 | **PASS** | Link and nine parts (round 1), command corrected, record complete apart from the minor remainder of D-4; "Passed" agrees with AC-01 and AC-03 here (AC-02 is the trial's and another tester's, not rechecked); `SLICES.md` "Before launch" has the repeat rule; `git status` shows no change under `apps/`, `services/`, `packages/` |

## R2.5 Not checked

- Any `pnpm` or Docker command, services, browser.
- The git, `cp` and worktree steps (orchestrator's evidence only).
- AC-02.
- The session log behind `backup-while-back.txt`.
- Parts of `ROLLBACK.md` that did not change, beyond the read-through; the comparisons were not recomputed; screenshots were not opened.
