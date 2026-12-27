# Spec: stage1-rollback (slice 9b-2)

Date: 2026-12-27. Tier: Standard. Sources: `reviews/reconcile.stage1-rollback.md`, `reviews/ba-business.stage1-rollback.md`, `reviews/ba-technical.stage1-rollback.md`, `docs/app-core/BACKUP.md`, `TESTING.md` section 9. Written by reading; nothing was run.

**Current version** is `0a346df`, **older version** is `176750b`. The **trial** is one run back and forward on one disposable system.

## 1. Goal and user value

The operator of the platform needs to know that a faulty new version can be left without losing data, and how. The outcome is a recorded trial of going back one version and forward again, and an instruction in `docs/app-core/ROLLBACK.md`.

## 2. Scope

**In:** the trial; `docs/app-core/ROLLBACK.md` with its record; a link to it from `BACKUP.md`; one line in the "Before launch" list of `SLICES.md` (every later release with a migration repeats this trial); an optional code folder for `test:stack start` (test support).

**Out:** product code; an automated test of the old commit; going back further than `176750b`; migrating a database down; rolling updates or mixed versions; a maintenance page; an email or help article about the switch; fixing a defect that the trial finds (each is its own small fix); ticking the release rule (9f).

## 3. Decisions

| ID   | Decision                                                                                                                    | Source  |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | ------- |
| D-01 | While the older version runs, the current version in a second folder makes and checks the backups. The trial proves it once | Q-1     |
| D-02 | A recorded trial, repeated by hand before each release with a migration. No automated test                                  | Q-2     |
| D-03 | All journeys by API, plus a short look at the older portal and panel in a browser                                           | Q-3     |
| D-04 | 9f may tick the rule as met for this version. The steps back over 8a and 8b-1 are named as not tried                        | Q-4     |
| D-05 | The instruction and the record are `docs/app-core/ROLLBACK.md`, linked from `BACKUP.md`                                     | Default |
| D-06 | The platform is stopped during each switch. The time is recorded, without a limit                                           | Default |
| D-07 | The database is never migrated back, and no step deletes data                                                               | Default |
| D-08 | People stay signed in and get no email about the switch                                                                     | Default |
| D-09 | No help article                                                                                                             | Default |
| D-10 | A defect becomes its own small fix, and the affected part is tried again                                                    | Default |

Also accepted in the reconciliation: the older panel is served ("stop serving the panel" of 8b-2 does not apply); one system is enough; `infra:up`, `infra:down` and `env:start` are never run in a copy; an email in flight at the switch belongs to the trial; the reason journeys are tried on the current version first; going back does not repair wrong data; after a restore with `--lost-2fa-key` nobody goes back until staff have set 2FA up again.

### Proposals for approval

| ID   | Proposal                                                                                                                                                                                                                                                                                                           | Reason                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| P-1  | The option is `test:stack start <name> <folder> --code <folder of the code>`. It takes an absolute path with a `services` folder and refuses anything else before it stops a running service. A folder whose services cannot start ends with an error. Without it nothing changes; `stop` and `down` do not change | Smallest change that lets the older services run                                                                     |
| P-2  | The "platform folder" of the trial is a `git clone` of the repository in the scratch folder; the "second folder" is a `git worktree` of that clone                                                                                                                                                                 | The `git` commands of the instruction can then run as written, and the working repository is not touched             |
| P-3  | The data and names of section 4.2                                                                                                                                                                                                                                                                                  | Fixed values make each result exact                                                                                  |
| P-4  | The email in flight is made by stopping only the `notification-service` of the trial (line 6 of `<stack folder>/pids`, the order of `SERVICES`)                                                                                                                                                                    | A certain way to hold one event across the switch                                                                    |
| P-5  | "No data lost" is compared as in section 4.4                                                                                                                                                                                                                                                                       | The method was left open; counts alone would miss changed rows                                                       |
| P-6  | If a reason journey fails on the current version, the trial stops; it is a defect of 8b-2                                                                                                                                                                                                                          | Otherwise an 8b-2 fault looks like a rollback fault                                                                  |
| P-7  | The services start with `test:stack start`, not `pnpm dev`, and the record says so (section 4.6)                                                                                                                                                                                                                   | `test:stack start` checks whose folder it serves and writes down its processes, so one service can be stopped safely |
| P-8  | A browser signs in on the current version before the switch and reloads on the older one                                                                                                                                                                                                                           | Only this shows that older pages work with a present session                                                         |
| P-9  | The rule "go back or restore" of section 5, taken from the business analysis                                                                                                                                                                                                                                       | It was proposed there but not asked as a question                                                                    |
| P-10 | The instruction says that restarting stopped containers while back was not tried, and that no command that recreates them is used                                                                                                                                                                                  | `infra:up` of the older version names the database image by tag, so it may use another image                         |

## 4. The trial

### 4.1 Safety, before anything starts

- Never `infra:up`, `infra:down`, `env:start`, and never a command that changes a `msrp-*-1` container.
- The repository's own `.env` is not read or copied. The stack's `.env` is copied into both folders (mode 600), and `cmp` shows that all three are equal.
- In it, every database, storage, broker, Redis, mail, scanner and service address is `127.0.0.1` or `localhost` on a port that is not in `SHARED_PORTS` (`targets.ts`); `BACKUP_POSTGRES_CONTAINER` and `COMPOSE_PROJECT_NAME` start with `msrp-bktest-`. The only exception is the three web addresses on 5173 to 5175, and nothing else may listen there before the trial starts its own applications.
- The terminal exports none of the names in that `.env` (compare names only): an exported value wins over the file. The only exception are the keys of `keys.sh`, equal to `.env`, exported only in the shell of the backup commands.
- If any check fails, stop. The trial never ends a process of somebody else to free a port.
- The ID, start time and state of every `msrp-*-1` container, and the name and creation time of every volume, are noted before and after.
- **Which version runs** is proven, not assumed: after each `stop` no service or application port of the trial answers; after each `start` every process in `pids` is alive, its working folder is in the platform folder, and the commit there is noted. A health answer alone is not enough, because `start` does not notice when a new process has died and an old one answers.
- Before the first change in the browser, the data on the screen is seen to be that of the trial.
- At the end: `test:stack down <name> <stack folder>`, then delete the scratch copies, the stack folder and the snapshots, which hold keys and personal data of invented people.
- `test:stack` always runs from the working repository, because the older version does not have it and `0a346df` has no `--code`. Everything else runs in the platform folder or the second folder.

### 4.2 Set-up on the current version

1. Platform folder: `git clone <repository> <scratch>/platform`, on a branch `trial` at `0a346df`, then `pnpm install --frozen-lockfile`. In it: `git worktree add --detach ../current 0a346df`, and the same install in `current`.
2. From the working repository: `pnpm --filter backup test:stack up <name> <stack> --system`. Copy `<stack>/.env` into both folders and do section 4.1.
3. Platform folder: `pnpm backup:restore --set <newest>` with the keys of `<stack>/keys.sh`, `test:stack start <name> <stack> --code <platform>`, `pnpm backup:verify --set <newest>` until `Verified`.
4. New residents of the trial submit the complaints, on the object and category of the story complaints, so that the story's executor is responsible. The people and passwords of the story are in `<stack>/people.md`.
5. Reason journeys, in this order: the executor rejects complaint **C-O** with "Duplicate"; the platform admin adds "Rollback trial" (uk "Проба відкату"), renames "Duplicate" to "Duplicate (trial)" (uk "Дублікат (проба)") and disables "Spam"; the public list then holds, in order, "Not a municipal problem", "Duplicate (trial)", "Insufficient information", "Rollback trial"; a rejection with the code of "Spam" answers 400 `VALIDATION_FAILED`; the executor rejects **C-A** with the added reason and the email names it; C-O still says "Duplicate".
6. Browser (P-8): the executor signs in to the portal and the platform admin to the panel of the current version; stop both applications and keep the tabs.
7. Keep the cookies of one resident and one staff member for the API check. The dependencies of `176750b` were installed once before in a throwaway clone, so that the switch takes less than the 30 minutes of a staff session.
8. Email in flight: stop only `notification-service`, reject **C-W** with the added reason, wait until the outbox of `complaint` has no unpublished row. The author has no rejection email.
9. `test:stack stop`. Take snapshot **S1**.

### 4.3 Back and forward

| #   | Step                                                                                           | Must be true afterwards                                                                        |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| B1  | Platform folder: `git status --short` is empty; `git checkout --detach 176750b`                | The folder is at `176750b`; `.env` is unchanged                                                |
| B2  | `pnpm install --frozen-lockfile`                                                               | Exit 0                                                                                         |
| B3  | `pnpm db:migrate`                                                                              | Exit 0. Snapshot **S2** equals S1 exactly. The command does not say that the database is ahead |
| B4  | `test:stack start <name> <stack> --code <platform>`                                            | All seven services answer ready. The C-W email arrives once                                    |
| B5  | API journeys and the browser check (AC-01, AC-02)                                              | As the criteria say                                                                            |
| B6  | In `current`, services still running: keys exported, `pnpm backup:create`, `pnpm backup:check` | Both exit 0; no proof fails or says `NOTHING TO CHECK`                                         |
| B7  | `test:stack stop`. Take **S3**                                                                 | No service of the trial runs                                                                   |
| F1  | Platform folder: `git switch trial`, `pnpm install --frozen-lockfile`, `pnpm db:migrate`       | Exit 0. Snapshot **S4** equals S3 exactly                                                      |
| F2  | `test:stack start`, then the checks of AC-03                                                   | All seven services answer ready                                                                |
| F3  | `test:stack stop`, take **S5**; `git worktree remove ../current`                               | The second folder and its `.env` are gone                                                      |

The time of each switch runs from the last service stopped to the last service ready, separately for the way back and the way forward (D-06).

### 4.4 How "no data lost" is compared

A snapshot, taken with all services stopped, holds every row of every table of the six databases, the migration tables included, as sorted text, the value of every sequence, and the key, size and ETag of every object in the media and map buckets. A throwaway script in the scratch folder takes it; it is not committed. Redis, the broker and the temporary upload bucket are not compared: the session check and the email in flight cover them.

- S1 = S2 and S3 = S4: no difference at all. Later sequence values are never lower. Before the trial the comparison is shown to fail for a changed row, a missing row, a missing object and a changed object.
- S1 to S3, and S3 to S5: every row and object of the first is in the second. The earlier rows of `complaint_log`, `catalog_audit_log`, `staff_audit_log` are identical. So are those of `rejection_reason`, except the reason edited on purpose at F2.
- Other differences may only be: new rows and objects; rows that a journey changed (the record names them); and background work: `outbox.published_at` being filled, the delivery state of a waiting email, `session.last_seen_at`, the removal of unfinished or expired sign-in, email, submission and closing attempts, or the update of a service's copy of catalog or staff data.
- Any other difference is listed in the record with table and column. If none of the above explains it, the trial has failed.

### 4.5 Journeys on the older version

By API, in this order (details in AC-01): sessions and sign-in; the waiting email; public reads; the resident journey; portal admin; executor; platform admin. The account that is deleted is one made on the older version. A resident's session must still work. A staff session ends after 30 minutes without use and has to be used within that time; if that is missed, this part counts as not run and is repeated.

The browser check (AC-02) uses Chromium with the applications of the older version: `pnpm --filter service-portal --filter admin-panel dev` in the platform folder. `citizen-web` did not change and is not looked at.

### 4.6 What cannot be tried as the operator would do it

The `git`, `pnpm install`, `pnpm db:migrate`, `pnpm backup:create` and `pnpm backup:check` commands run word for word. The following do not, and the record says so under its table, as `BACKUP.md` section 12 does:

- `pnpm dev` and Ctrl-C are replaced by `test:stack start --code` and `stop`. So the identity service starts from `main.ts`, not `main.dev.ts`, and `citizen-web` is not started.
- The real containers `msrp-*-1`, their `.env` and `~/msrp-backups` are not used: the disposable ones stand in, set by the stack's `.env`.
- The names differ: the branch is `trial`, the platform folder is a scratch clone, and `../current` stands for `../msrp-current` of the instruction.

Nothing is claimed for the real system from these steps.

## 5. `docs/app-core/ROLLBACK.md`

For the operator, in English, short, in the style of `BACKUP.md`. `BACKUP.md` gets one sentence with a link at the top of section 5.

1. **Go back or restore** (P-9):

| Situation                                     | Do                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The new version misbehaves, the data is right | Go back one version. Nothing is lost                                                                   |
| Data is lost or damaged                       | Restore a backup with the current version (`BACKUP.md` section 5). Everything since the backup is lost |
| The new version wrote wrong data              | Going back only stops more of it. Correct the data with a fix                                          |
| The fault was already in the older version    | Going back does not help. Fix it                                                                       |
| Unsure                                        | Go back first: it keeps the data, and a restore stays possible                                         |

2. **When these steps apply:** the older version is `176750b` and the only newer migration is catalog `0004`, with the command that shows it (`git diff --name-only 176750b HEAD -- 'services/*/drizzle/**'`). Any other migration means: not tried.
3. **Steps back,** as commands: `pnpm backup:create` and `pnpm backup:check` if the system answers; `git branch --show-current` and `git rev-parse HEAD`, both noted; the second folder by `git worktree add --detach ../msrp-current HEAD`, `.env` copied into it (readable only by the operator), `git status --short` empty, install there; stop `pnpm dev`; `git checkout --detach 176750b`; `pnpm install --frozen-lockfile`; `pnpm db:migrate` (changes nothing and does not warn); `pnpm dev`. Never `infra:up`, `infra:down` or `env:start` from either folder while the older version is in use. Stopped containers: P-10.
4. **While back:** every day `pnpm backup:create`, `pnpm backup:check` and `pnpm backup:prune` from the second folder, and nothing else. When `.env` changes, copy it again. This file is read there too: the older folder has neither it nor `BACKUP.md`.
5. **How to see that it worked:** the services are ready, a staff member and a resident sign in, one complaint is taken.
6. **Steps forward:** stop, `git switch <noted branch>` (without a branch: `git switch --detach <noted commit>`), install, `pnpm infra:up` only if the containers were stopped, `pnpm db:migrate`, `pnpm dev`; look at the rejection reasons page; then `git worktree remove ../msrp-current`, which also removes the copied `.env`.
7. **What is missing while back, and who is told.** The operator tells the platform admins that the rejection reasons stay in effect and cannot be changed, and all staff that there is no Help section. A page left open may fail; reload it. Residents are not told, and everybody stays signed in (a staff session still ends after its usual 30 minutes without use). The older folder has no backup commands. All of this returns with the step forward.
8. **Limits:** going back repairs no data. After a restore with `--lost-2fa-key`, do not go back until staff have set 2FA up again, or an app code may answer with a server error (found by reading). Only this one version was tried. The steps back over 8a-1, 8a-2 and 8b-1 (catalog `0001` to `0003`, complaint `0004`) were not tried. 7a (notification service only) and 7b were tried in their own slices. Repeat the trial before each release with a migration.
9. **Record:** one table row with date, both commits, the last migration, the data used, the result of each journey back and forward, the comparison result, the duration of each switch and the defects; below it what was not run (section 4.6 and anything else). A failed or skipped item is written as such. "Passed" only when AC-01 to AC-03 passed; after a fix, the affected part is tried again (D-10).

9f may tick "Rollback and database migrations have been tested" for this version by a link to the record, with the not-tried steps named there (D-04). Further evidence for migrations: `upgrade-rows.spec.ts` and the upgrades of 7a and 7b.

## 6. Technical design

- `tools/backup/test/support/stack.ts` and `stack-system.ts`: the `--code` option of P-1; `startServices` takes the service folders from it. Checks: type check and lint of `backup`, one refused value of `--code`, one start without it and one with it (the trial).
- No change of product code, schema, API, events, configuration or dependencies. No module boundary moves.
- Documents: `ROLLBACK.md`, the link in `BACKUP.md`, the `SLICES.md` line and status.
- For the spec sync: section 10 of `PROJECT-SPECIFICATION.md` says that an older version runs on the databases of 8a-1, 8a-2, 8b-1 and 8b-2. Only 8b-2 can become evidence here; the others stay "by reading".
- Only running can show: that the older services start on this database and accept the queues as they are declared, that the older install succeeds, and that the older applications work with a present session.

## 7. Non-functional requirements

Only safety and data loss apply. Targets: no unexplained difference (section 4.4), and the same ID and start time of every shared container before and after. No time limit (D-06).

## 8. Open items

None. P-1 to P-10 need the human's approval together with the criteria.

## 9. As built

Written on 2026-12-27, after the acceptance. The trial passed as specified; `ROLLBACK.md` section 7 is its record.

- **Exception to AC-04, accepted by the human.** The instruction names `pnpm infra:up` once: on the current version, only after stopped containers, before `db:migrate`. Without it nobody could go forward after a restart of the computer. It was read, not tried.
- **The command that shows whether the page applies** was wrong in the first version (it printed nothing). It is now `git diff --name-only 176750b HEAD -- 'services/*/drizzle/**'`, with the exact output that is expected.
- **The record** is one row for the trial and a second table for the tasks, because one row could not be read.
- **Objects** were compared by key, size, SHA-256 and headers instead of the ETag.
- **`--code`** also refuses any other action than `start`.

Open remarks: `reviews/backlog.stage1-rollback.md`.
