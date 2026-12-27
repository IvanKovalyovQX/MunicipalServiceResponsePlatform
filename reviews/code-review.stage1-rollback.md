# Code review: stage1-rollback (slice 9b-2), round 1

Date: 2026-12-27. Scope: the uncommitted diff (`stack.ts`, `stack-system.ts`, `BACKUP.md`, `SLICES.md`) and the new `ROLLBACK.md`, checked against `0a346df` and `176750b`, the kept trial outputs and the throwaway scripts.

**Verdict: CHANGES REQUESTED.** Blockers 0, majors 2, minors 4. (Round 2 is at the end.)

## Majors

### M-1. The command that decides whether the page applies always prints nothing

- **Where:** `docs/app-core/ROLLBACK.md:24` (same command in `docs/specs/stage1-rollback/spec.md:132`; `test-plan.md` section 8 lists it as "checked and correct").
- **Defect:** `git diff --stat 176750b HEAD -- 'services/*/drizzle'` prints nothing and exits 0. With a wildcard, git compares the pattern with the whole file path, so a pattern ending in `drizzle` matches no file inside that folder.
- **Executed:** as written, in zsh and bash: 0 lines. With `'services/*/drizzle/**'`: `0004_rejection_reason_admin.sql` and `_journal.json`, 2 files. From an older base (`176750b~8`): as written 0 lines, corrected 7 files, five of them migrations.
- **Failure scenario:** a later release adds a migration. The operator runs the check, sees no "other migration", and goes back over a database change that nobody tried. This is the only guard against that (risk I5). Today the operator does not see the promised migration either, and cannot tell what that means.
- **Confidence:** high.
- **Suggested change:** use `git diff --stat 176750b HEAD -- 'services/*/drizzle/**'`. Say that it must show exactly these two files, and that any other output, **also an empty one**, means: do not follow this page. Run it once as written. The specification is not locked and can get the same correction.

### M-2. After a restart of the computer, the page sends the operator to steps that fail

- **Where:** `docs/app-core/ROLLBACK.md:73` with `:105-110`.
- **Defect:** for stopped containers the page says "Go forward first (section 5)". Section 5 runs `pnpm db:migrate` straight after `pnpm install`, and never starts the containers. `infra/compose/docker-compose.yml` has no `restart` policy in either version, so the containers stay stopped after a restart.
- **Failure scenario:** the computer restarts while the older version is in use. The operator follows section 5: `pnpm db:migrate` cannot connect, and `pnpm dev` would have no database, broker or storage. The page's only words on `infra:up` are a bold prohibition (`:31`); that it is now allowed has to be inferred. The platform stays down. No data is lost.
- **Confidence:** high that the step is missing and that there is no restart policy; the failure itself is by reading, not run.
- **Suggested change:** in section 5, between `pnpm install` and `pnpm db:migrate`: "Only if the containers were stopped: `pnpm infra:up`. You are on the current version again, so it is allowed now." Add to "Not run as written" that this was not tried.

## Minors (do not affect the verdict)

- **m-1. The "eight proofs" have no kept evidence.** `ROLLBACK.md:149`. `steps.log` has only `exit 0: pnpm backup:check`, and `backup:check` also exits 0 when a proof says `NOTHING TO CHECK` (`tools/backup/src/check.ts`, only `hasFailed` gives 1). `run()` in `sh.zsh` overwrites `last.log`, which is now empty. The claim rests on one line in `reviews/pipeline.stage1-rollback.md`. It is plausible: the data has staff with 2FA, a closed complaint and a map. If the output is still in the session, add the eight lines to the kept outputs; otherwise say in the acceptance report that only the exit code was kept.
- **m-2. The record does not mention the repeated run.** The journeys on the older version stopped once and were run again (`steps.log`, 20:42:16), and the set-up phase was started four times. The scripts write no `FAIL` line when they stop on an exception, so the log shows this only by the note and the repeated lines. The cause was the script, not the product. One sentence under "Not run as written" is enough.
- **m-3. The 9 seconds had a prepared installation.** `ROLLBACK.md:139`. The dependencies of `176750b` had been installed before in another clone (spec 4.2 step 7), so `pnpm install` took under a second. An operator without them in the pnpm store waits longer and needs the network. Say so beside the time.
- **m-4. The keys are named too late.** `ROLLBACK.md:9` asks for `backup:create` and `backup:check` first, but the link to the keys comes only in section 4 (`:77`). Without them both commands refuse, safely. Add the link to `BACKUP.md` section 1 at `:9`.

## Commands of ROLLBACK.md, one by one

| Step | Result |
| --- | --- |
| `backup:create`, `backup:check` first (`:9`) | Exist in the current version; agrees with `BACKUP.md` section 5 step 2. See m-4 |
| `git diff --stat …` (`:24`) | **Wrong, M-1** |
| `git status --short`, `git branch --show-current`, `git rev-parse HEAD` | Correct. `.env`, `node_modules` and `.turbo` are ignored in both versions |
| `git worktree add --detach ../msrp-current HEAD` | Correct by git's rules; detached, so the later `git switch <branch>` is not blocked. The page is there once it is committed |
| `(umask 077; cp .env …)` | A new file gets mode 600 at most |
| `git checkout --detach 176750b`, `pnpm install`, `pnpm db:migrate`, `pnpm dev` | All scripts exist there. `.env.example` is the same in both, so the same `.env` fits. The migration command prints "… is up to date" for each database and does not look for newer entries |
| No `infra:up` while back | Justified: the older version names the database image by tag, the current one by digest |
| Daily `backup:*` in the second folder | They read `.env` of their own folder; the default backup folder is in the home folder, so both folders share it |
| `git switch <branch>` or `--detach <version>`, install, migrate, `pnpm dev` | Correct while the containers run; otherwise **M-2** |
| `git worktree remove ../msrp-current` | Ignored files do not stop it and are deleted with it, `.env` included; exit 0 in the trial |

Statements checked and correct: the missing reasons page, Help and backup commands; the `--lost-2fa-key` limit (`staff-sign-in.ts`: the older version lets the decryption error through); migrations of 8a-1, 8a-2 and 8b-1; 7a and 7b tried in their own slices (`acceptance.stage1-emails.md`, `acceptance.stage1-deadline.md`); 7 complaints, 879 and 1,001 rows, 23 and 37 files; both times of 9 s; the kinds of changed rows.

## The trial scripts

- `procs.mts` is a real proof of the version: each written process must itself own its port and run from the platform folder at the named commit. The 404 and 200 of the reasons route support it.
- `compare.mts` reports missing, new and changed rows by column, lowered sequences, and missing or changed objects by hash. It was shown to fail four ways. S1 = S2 and S3 = S4 are equal; S1 to S3 and S3 to S5 have no `MISSING`, `CHANGED` or `LOWER` line, and every listed change is explained by spec 4.4.
- The container and volume lists are the same before and after (compared again here).
- Only m-1 is a check that could pass without proving what the record says.

## `--code` option

No finding. A bad folder is refused before `.env` is read and before anything is stopped; `--code` with another action is refused; without it the folder is the same as before.

## AC to proof

The plan has no automated test (D-02); all four are `acceptance-only`.

| AC | Planned proof | Found | Can it fail? |
| --- | --- | --- | --- |
| AC-01 (P1) | Trial, S1 = S2, backup output | `steps.log` 20:41:35 to 20:45:19, `compare-S1-S2.txt`, `journeys.mts:75-128` | Yes, except the "no `NOTHING TO CHECK`" part (m-1) |
| AC-02 (P2) | Trial (sessions), tester (screens) | `steps.log` 20:42:06 and 20:42:09. Screens: tester's report, not read | Yes for the sessions |
| AC-03 (P1) | Trial, S3 = S4, S3 to S5, containers | `steps.log` 20:45:22 to 20:46:13, `compare-S3-*.txt`, `journeys.mts:129-145` | Yes |
| AC-04 (P2) | Reading | Nine parts present, link and `SLICES.md` line present, nothing changed under `apps/`, `services/`, `packages/`. Part 2 does not work (M-1) | Yes |

## Checks

- Executed: `guard.mjs verify stage1-rollback`: criteria intact, exit 0. The `git diff` variants of M-1. Three refused uses of `--code` (relative folder, missing folder, with `stop`): refused with the right message.
- **Not run:** the git steps in a throwaway clone. The guard hook blocks changing git commands for this agent; they were checked by git's rules and by the exit codes in `steps.log`. Type check, lint and `safety.spec.ts` were reported as passed and not repeated.

Round 1: **CHANGES REQUESTED** (blockers 0, majors 2, minors 4)

# Round 2

Date: 2026-12-27. Scope: the open findings and the changed lines of `ROLLBACK.md` and `spec.md`. `--code` was not reviewed again.

**Verdict: CHANGES REQUESTED.** Blockers 0, majors 1 (M-2, **ESCALATE**: a decision of the human, not another fix), minors 0 open.

| Finding | State | Evidence |
| --- | --- | --- |
| M-1 | **FIXED** | The command of `ROLLBACK.md:24` was run as written: it prints exactly the two lines of `:30-31`. `:34` covers other output and no output. `spec.md:132` has the same command |
| M-2 | **Works as I asked, but ESCALATE** | See below |
| m-1 | **FIXED** | `backup-while-back.txt` has eight `PASS` lines and no `NOTHING TO CHECK`. Its two times equal `steps.log`, its 37 files equal S3. It was copied from the session log; I cannot check that source myself |
| m-2 | **FIXED** | `ROLLBACK.md:182` agrees with `steps.log` |
| m-3 | **FIXED** | `ROLLBACK.md:159` |
| m-4 | **FIXED** | `ROLLBACK.md:9` |

## M-2, ESCALATE: the step that I asked for contradicts the locked AC-04

**My advice in round 1 was incomplete: I did not compare it with the criterion.** The developer did what I asked.

- **Where:** `ROLLBACK.md:121-125` against `acceptance-criteria.md`, AC-04 (P2): "the commands back and forward with real names, **none of them `infra:up`**, `infra:down` or `env:start`". `spec.md` section 5 part 3 says "Never `infra:up` … from either folder", and part 6 (steps forward) does not have the step.
- **Effect:** read literally, AC-04 now fails. Without the step, the page again has no way out after a restart of the computer. Both demands cannot be met as written.
- **Confidence:** high.
- **Decision for the human:**
  1. **Recommended:** keep the step and correct AC-04 (the human unlocks it): no such command while the older version is in use; `infra:up` is allowed on the current version, only if the containers were stopped. Then `spec.md` section 5, parts 3 and 6, get the same words. The reason for the ban (P-10) is the older version's compose file, which is not in use at that point.
  2. Keep AC-04 as it is and remove the step. Then the gap of M-2 is accepted and should be named under "Limits".
- No further change of `ROLLBACK.md` is needed for option 1.

## Is `pnpm infra:up` right at that place?

Yes, by reading; it was not run.

- The folder is on the current version, so the compose file with the pinned database image is used, under the same project name `msrp` and with the same named volumes. It is a plain `up -d --wait`: it removes no volume, and returns when the containers with a health check are healthy, so `db:migrate` can follow.
- `ensure-env.mjs` only adds missing variables and never changes a line. `.env.example` is the same in both versions, so going back and forward gives it nothing new to add.
- `ensure-databases.mjs` only creates missing databases.
- It has to come after `git switch` (before it, the older compose file would be used) and before `db:migrate`. It is there. `:82` points to it, and `:178` says that it was not tried.

## Other changed lines

No finding. The changed columns of `:171` agree with `compare-S1-S3.txt` and `compare-S3-S5.txt`. `git worktree remove` for a left-over folder (`:63`) comes before the older version is taken, and git refuses it if tracked files there were changed. The way back from the second folder (`:95`) is right.

## Checks of round 2

- Executed: `guard.mjs verify stage1-rollback`: criteria intact, exit 0. The command of section 2. `git diff 176750b HEAD` for `infra`, `scripts`, `.env.example` and `package.json`.
- **Not run:** any `pnpm` or container command. The git steps in a throwaway clone were run by the coordinator, not by me.

**CHANGES REQUESTED** (blockers 0, majors 1, minors 0). With option 1 decided and AC-04 corrected, nothing blocks: PASS.
