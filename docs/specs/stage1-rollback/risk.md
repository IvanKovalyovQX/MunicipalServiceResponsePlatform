# Risk: stage1-rollback (slice 9b-2), tier Standard

From reading documents and code (`0a346df`, diff from `176750b`); nothing was run. `spec.md` was not read. Decisions Q-1 to Q-4 and the defaults of `reviews/reconcile.stage1-rollback.md` are taken as given.

**Tier: Standard, confirmed.** No product code, no migration, no change to a rule of auth, permissions or personal data, no contract change. Raise it only if the trial forces a product fix in one of these.

## 1. Labels

| Label             | Applies | Evidence                                                                                               |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `auth`            | yes     | Sessions must work across the switch (D-6); the second folder of Q-1 needs the real `.env` and keys    |
| `pii`             | no      | No new storing or showing; the trial uses invented people                                              |
| `money`           | no      | None                                                                                                   |
| `data-integrity`  | yes     | Two versions of the code on one database; catalog `0004`; events in flight; backups while back (Q-1)   |
| `external-input`  | no      | No new input                                                                                           |
| `perf`            | no      | No changed path; switch time is recorded without a limit (D-5)                                         |
| `ui`              | no      | No new or changed screen; the old screens are served as they were                                      |
| `public-contract` | yes     | `ROLLBACK.md` is followed by the operator; the three reason routes are absent while back; `test:stack` |

## 2. Risks

L = likelihood, I = impact (H/M/L).

### 2.1 The trial reaches the wrong system

| ID  | Risk                                                                                                                                                                                                                              | L / I | Handling                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | `infra:up` or `env:start` in a copy acts on project `msrp` (`ensure-env.mjs` makes a `.env` where there is none) and recreates or seeds `msrp-*-1`                                                                                | M / H | Never run `infra:up`, `infra:down`, `env:start`, `db:seed` or `compose` in a copy. Each copy gets the stack's `.env` before any command                     |
| T2  | `start` checks only the container name (`stack-system.ts`, `startServices`), not the addresses; `db:migrate` also takes variables already exported in the terminal, which win over `--env-file`                                   | L / H | Clean terminal. Before each start and migration, every database, storage, broker and Redis address is `127.0.0.1` on a port of the stack                    |
| T3  | **The browser look lands on the shared platform.** The applications have fixed ports with `strictPort` (5173 to 5175). If the user's `pnpm dev` runs, the copy's application fails to start and the same address shows the user's | M / H | All three ports free before each start; see that the copy's own process started; check that the data on screen is the run's invented data before any change |
| T4  | A comparison of containers is skipped, so damage to `msrp-*-1` is not seen                                                                                                                                                        | L / M | List containers (with creation time and state) and volumes before and after; `down` only by the run's name                                                  |

### 2.2 The trial passes and proves nothing

| ID  | Risk                                                                                                                                                                                                            | L / I | Handling                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T5  | **"Old" is really new code.** The new folder option is ignored, forgotten or resolved against the working repository; every journey then passes                                                                 | M / H | Record the folder and commit of each start, the working folder of a running process, and one behaviour that differs: the reason routes are absent on old and answer on new                            |
| T6  | **A left-over process of the other version answers.** `startServices` waits only for `/health/ready` on the port and does not watch its child, so a child that died with "address in use" still counts as ready | M / H | After `stop`, every service and application port is closed. After `start`, every written process ID is alive and its log has no start error                                                           |
| T7  | The data never touches `0004`: the story has no added, renamed or disabled reason                                                                                                                               | M / H | Condition of the trial: all three, and a rejection with the added one, exist and are read before the switch; a second rejection with an added reason is made on old                                   |
| T8  | The email "in flight" was already sent, or is lost unnoticed                                                                                                                                                    | M / M | `notification-service` stopped (by its own process ID; `stop` ends all), message seen waiting in the queue, mail stub count before; exactly one more after old starts, and still one after the return |
| T9  | "Unchanged" is judged by row counts, so altered content passes                                                                                                                                                  | M / M | Compare row contents of `rejection_reason`, `catalog_audit_log`, `complaint_log`, rejected complaints and the migration tables; name every expected difference                                        |
| T10 | "Already signed in" is tested with a new sign-in; the backup made while back comes from the old copy's settings or is never checked                                                                             | L / M | Keep the cookies from before the switch and use them; `backup:create` and `backup:check` from the new copy while old services run, exit 0, and no proof needed here says `NOTHING TO CHECK`           |

### 2.3 Wrong instructions, followed on the real system

| ID  | Risk                                                                                                                                                                                                                                                            | L / I | Handling                                                                                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | **The trial does not run the written steps.** It uses two copies and `test:stack`; the operator uses `git checkout`, `pnpm install`, `pnpm db:migrate`, `pnpm dev`. The record reads as if the instruction was proven                                           | H / H | The record lists what was not run as written, as `BACKUP.md` section 12 does. Run `pnpm install` and `pnpm db:migrate` literally in the copies; check the `git` steps by reading or in a throwaway clone                      |
| I2  | **The second folder is under-specified.** It needs its own checkout, `pnpm install`, the same `.env` and `BACKUP_KEY`. Without `.env` the backup fails; `pnpm infra:up` there acts on the real containers; the copy of `.env` holds real secrets and goes stale | M / H | Give the steps, mode 0600, outside the backup folder, removed or refreshed after the return; say that only `backup:create` and `backup:check` run there. Make a Git checkout: an archive copy records no commit in the backup |
| I3  | The operator runs `infra:up` or `env:start` on old out of habit (`BACKUP.md` section 2 asks for `infra:up`)                                                                                                                                                     | M / M | Name the commands that are not run. Say what to do if the containers are not running, and label it as not tried unless it was                                                                                                 |
| I4  | **Go back or restore is chosen wrongly.** A restore drops everything since the backup; going back repairs no wrong data                                                                                                                                         | M / H | The rule table first in the file, "back up and check first" in every row, restore only with the current version                                                                                                               |
| I5  | The instruction is taken as valid for later releases or older steps                                                                                                                                                                                             | M / H | Name both commits and the last migration; say that steps over 8a and 8b-1 were not tried and that a release with a migration repeats the trial                                                                                |
| I6  | The checkout removes the instruction, or fails on local changes and is forced                                                                                                                                                                                   | M / M | Open `ROLLBACK.md` from the second folder, made before the switch; a clean `git status` is a precondition; no force option                                                                                                    |
| I7  | Known limits are left out: after `--lost-2fa-key`, old code fails on an app code (read, not run); a new panel tab left open fails on reasons; no Help and no `backup:*` on old                                                                                  | M / M | List them with what to do and whom to tell                                                                                                                                                                                    |

## 3. Specialist passes

| Pass          | Required? | Triggered by | Why                                                                                                                                                                                           |
| ------------- | --------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **no**    | none         | No product code. By `git diff`, no security fix is lost by going back apart from the 2FA message of I7; the lockfile only adds `tools/backup`. The `.env` copy (I2) is a point for the review |
| performance   | **no**    | none         | No changed path, no limit on switch time                                                                                                                                                      |
| accessibility | **no**    | none         | No new or changed screen                                                                                                                                                                      |

The reviewer checks `ROLLBACK.md` command by command against the code of both versions, and the folder option (T5, T6, default unchanged, fails on a folder that is missing or not installed).

## 4. NFR gaps that need a criterion

The three proposed criteria (back, forward, recorded) can take these in.

1. **Proof of version.** Each half of the trial records which commit served it, shown by the running processes and by a behaviour that differs; nothing of the other version listens (T5, T6).
2. **No shared resource touched.** Containers and volumes outside the run's name are the same before and after, and the record says so (T1 to T4).
3. **Honest record.** It names every written step that was not run as written, and every journey that failed or was not run (I1).

## 5. Exploratory charters (disposable system only)

1. Explore `ROLLBACK.md` alone, as an operator who has never seen the trial, with a fresh clone and a disposable system, to discover a missing step, setting, order or a command that would reach the real containers.
2. Explore the second backup folder with a `.env` changed after it was copied, no `BACKUP_KEY` and the old platform running, to discover a backup of the wrong system, a misleading refusal or secrets left behind.
3. Explore the switch with work half done (an upload processing, an unused emailed link, a second-factor step, open tabs of all three applications) to discover something lost, sent twice or failing without a clear message.
4. Explore the old panel and portal with the newer data (added, renamed and disabled reasons, both languages, a complaint rejected before the switch) to discover a wrong or empty name, or a choice that should not be offered.
5. Explore an interrupted switch (only some services stopped, forward started before back is down) to discover a mixed set of versions that looks healthy.

## Labels and passes

`auth`, `data-integrity`, `public-contract`. Required passes: none. Security, performance, accessibility: not required.
