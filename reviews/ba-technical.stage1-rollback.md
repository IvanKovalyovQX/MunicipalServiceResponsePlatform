# Technical analysis: stage1-rollback (slice 9b-2)

Old = `176750b`, new = `HEAD` (`0a346df`). Read only: nothing was started, installed or checked out. Everything below comes from reading code; no behaviour was run.

**Verdict: MINOR QUESTIONS.** No blocker found. By reading, old code works on the new database, and nothing it writes is invalid for the new code. The trial needs one small addition to test support (F-1). Three questions, each with a safe default.

## 1. Inputs

- `docs/app-core/SLICES.md:47`, `TESTING.md:173`, `docs/PROJECT-SPECIFICATION.md` (3.13, 10, 11), `BACKUP.md` (1 to 6).
- `git diff 176750b HEAD` for services, packages, apps, infra, lockfile; `tools/backup/test/support`; the installed drizzle migrator.
- Q-6 was taken from the task text. `reviews/reconcile.stage1-restore.md` is closed to this agent by the guard, so its exact wording was not checked.

## 2. What differs, and what it means

| Area | Difference | Old code on the new state | Then forward again |
|---|---|---|---|
| Database | One migration, catalog `0004`: `rejection_reason.id` and `version` (both with defaults), a check on `code`, a wider check on `catalog_audit_log.entity_type`. No trigger is changed | Works by reading, see 2.1 | Valid by reading |
| Migration runner | drizzle compares only the time of the newest applied migration (`pg-core/dialect.js:56-70`) | `db:migrate` of the old code does nothing, exits 0 and **does not say that the database is ahead** | Nothing to apply |
| Events, queues | `events.ts`, `service-kit`, all of `notification-service`, `complaint-service/src`, `media-service`: identical | Events in flight are readable both ways. `reasonCode` already allows `^[A-Z0-9_]{1,64}$` (old `events.ts:157`), so `ADDED_…` codes fit | Same |
| Internal API | `internal.yaml` identical | No effect | No effect |
| Public API | 0.11.0 to 0.12.0, only three added admin routes for reasons | Old gateway does not know them, so a new panel left open gets an error there | They return |
| `.env` | `.env.example` identical; no name added, changed or removed. Optional `BACKUP_*` are ignored by old code | No effect | No effect |
| Compose | Only the PostgreSQL image: tag `18-3.6` to a digest (`docker-compose.yml:7`). On this computer the tag has that same digest | Same server. `infra:up` probably recreates the container; the data is in a named volume | Same |
| Dependencies | The lockfile only gains the block of `tools/backup`. Node `>=24.7` and pnpm 10.32.1 unchanged | Every package should already be in the local store | Same |
| Stored files | `media-service`, `geo-service`, `osm-import` identical | No effect | No effect |
| Browser state | The same `sessionStorage` mark and language in `localStorage`. New addresses: panel `…/rejection-reasons` and `/help`, portal `/help` | Old applications show "not found" there | They return |
| Identity | New code catches a 2FA secret that does not open (`staff-sign-in.ts`); the rest is a refactoring plus `restore.ts`, which only the tool calls | See R-3 | No effect |
| `tools/backup` | Does not exist in old | **No backup commands while back**, see Q-2 | They return |

### 2.1 The migration in detail

- **Reads.** Old code selects `code, name, status, position` by name (old `postgres-catalog-reader.ts:67-74`), never `*`. Added, renamed and disabled reasons keep working in the public list and in rejections.
- **Writes.** Old code inserts reasons only when a city gets its first data (old `postgres-catalog-writer.ts:110-142`), without `id` and `version`; the defaults fill them. It never updates or deletes a reason, so it cannot undo an admin's change.
- **Audit log.** Old code writes `CATEGORY`, `DEPARTMENT`, `SETTINGS`, all allowed. It does not read the log, so `REJECTION_REASON` rows do not disturb it.
- **Rejections.** `complaint-service` stores code and name in the complaint, so one rejected with an added reason needs no catalog.

### 2.2 What is already proven

`upgrade-rows.spec.ts:132-199` runs the old INSERT word for word on the new schema; `:201-229` keeps old audit rows. `initial-data.spec.ts:123` proves that the synchronisation keeps changed reasons, but with **new** code. **Missing: the real old services on the new database, and the way forward after them.** That is this slice.

## 3. How to try it

**F-1. The stack cannot start old code as it is.** `test:stack start` takes the services from its own copy of the repository (`stack-system.ts:129`), and old has no `tools/backup`. Copying the tool into old does not work: `data-d.ts:12` imports `identity-service/totp-cipher`, which old does not export. Smallest way: an optional folder of the code for `start`, a few lines in test support. `stop` and `down` need no change: they use process IDs and container names.

**F-2. `up --system` leaves an empty target** (`stack-system.ts:72-79`). `backup:restore` must fill it first. That also gives a good starting state: a restored system on the current schema.

**F-3. `.env`.** `backup:restore` and `db:migrate` read `.env` at the root of their own copy (`main.ts:132`; `--env-file=../../.env`). So the new version needs a scratch copy too. The stack's `.env` goes into both copies, never into the working repository.

Proposed order:

1. Two scratch copies (new and old) by `git archive`, which leaves nothing in `.git`; a worktree also works but registers itself there. `pnpm install --frozen-lockfile --offline` in each. `node_modules` at the root is 547 MB, and pnpm normally shares files with its store; 205 GB are free.
2. New: `up --system`, restore, start. Through the API: add, rename and disable a reason; reject a complaint with the added one. Leave work in flight: with `notification-service` stopped, reject another complaint.
3. Record row counts and the rows of `rejection_reason`, `catalog_audit_log`, `complaint_log` and the migration tables.
4. Stop. In old: `db:migrate` (expect no change), then start on the same `.env`.
5. On old: all services ready; staff and resident sign in; an existing session still works; the waiting email arrives once; list of reasons; submit, take, close with evidence, reject with the added reason; change a category and a setting.
6. Stop. In new: `db:migrate`, start. Reasons keep ID, version and state; the reasons page works; what old wrote is readable; log rows from step 3 are unchanged; `backup:create` and `backup:check` pass.
7. `down`, delete the copies, write the record.

**Cost.** The 9b-1 test plan gives 2 to 3 minutes to build the system, 1 to restore and 1 to 2 to start (`stage1-restore/test-plan.md:257`). Old and new use the **same** containers one after the other, so one set-up is enough. The shared containers use about 1.9 of 7.75 GiB now; a second set-up at the same time is possible but not needed.

**Ports.** The services get free ports. The three applications have fixed ports 5173 to 5175 (`stack-system.ts:34-42`), so only one version, and no `pnpm dev`, can use them at a time.

### Which layer proves what

| Question | Layer |
|---|---|
| Old INSERT, defaults, checks | Integration, exists |
| Old services start and work on the new database; events in flight; forward again | The trial, through the API |
| Old portal and panel open and work | The trial, a short look in a browser |
| Event and internal API compatibility | Identical files in both versions; no new test |

## 4. Conflicts and gaps

- **G-1 (medium). No way back is written down.** No document in `docs/app-core` says how to go back. The dangerous part is `infra:up`: it acts on the compose project `msrp` from any copy. Going back needs `pnpm install`, `pnpm db:migrate` and a restart, not `infra:up`.
- **G-2 (medium). No backups while back.** Old has no backup commands, but NFR-07 allows at most 24 hours of lost data. See Q-2.
- **G-3 (low). "One version" is not defined** in general. For this slice Q-6 fixes it. The five commits after `2998e18` have no migration.
- **G-4 (low). Silent runner.** A database that is ahead gives no warning. A fix made on the old version with a migration dated before `0004` would be skipped without a word.

## 5. Specification against code

No contradiction found in this area. `PROJECT-SPECIFICATION.md:641`, `:644` and `:648` list going back after the departments, routes and reasons migrations as not verified. This slice can close only the last one: `176750b` already contains `0002` and `0003`.

## 6. Risks

| # | Risk | Guard |
|---|---|---|
| R-1 | A command in a scratch copy reaches the shared `msrp-*-1` containers | Never `infra:up`, `infra:down` or `env:start` in a copy; only the stack's `.env`. `start` has no address guard of its own, unlike the tests (`targets.ts:19`): check that every address is `127.0.0.1` with a port of the stack |
| R-2 | The trial passes on data that never touches `0004` | The story has no changed reason (`story.ts`); step 2 is a condition of the trial |
| R-3 | After a restore with `--lost-2fa-key`, old code throws on an app code instead of refusing it (old `staff-sign-in.ts:271`), probably a 500. Recovery codes use another path | Write it down as a known limit; not part of the trial |
| R-4 | A tab of the new panel stays open while old runs: the reasons page fails | Expected; the instruction says to reload |

**Only running can show:** that old services become ready on this database, that old consumers accept the queues as declared, that the offline install succeeds, and that old applications work with an existing session.

## 7. Questions

**Q-1. A repeatable automated test, or a recorded trial?**
- A. Recorded trial: exact steps, results and date in the documentation.
- B. An automated system test that fetches and installs the old commit.
- **Recommended: A.** B pins one old commit, needs the Git history and a second install in CI, and loses its value with the next migration. The lasting rule "old inserts still work" already has a test for `0004`. Consequence of A: the trial is repeated by hand before a release with a migration.

**Q-2. What about backups while the platform runs on the old version?**
- A. The instruction says: make and check a backup **before** going back, and until going forward run the backup commands from a separate copy of the newer version.
- B. Only the backup before going back; accept the gap.
- **Recommended: A.** It needs no product code, but the trial must then include one `backup:create` and `backup:check` from the new copy while old runs.

**Q-3. Do the applications belong to the trial?**
- A. API for everything, plus a short look at the old portal and panel in a browser.
- B. API only.
- **Recommended: A.** The API proves the data; only a browser shows that old pages work with the present session. `citizen-web` itself is unchanged.

**Defaults, no answer needed:** all services stop before the switch, no mixed versions; the database is never migrated down; `git archive` copies in the scratch folder; one set-up at a time; the `start` option of F-1 is test support, not product code; the instruction and record go beside `BACKUP.md` in `docs/app-core`; a defect found becomes its own small fix.

## 8. Suggested criteria (3)

1. **Back.** With a changed, a disabled and an added reason, a complaint rejected with the added one and an email in flight, the old version starts on the unchanged database, its migration command changes nothing, and the main work of residents and staff succeeds.
2. **Forward.** The new version starts again; reasons, complaints and log entries from before are unchanged, what the old version wrote is usable, and a backup passes the check.
3. **Recorded.** The documentation has the steps, the limits (no reasons page, help or backup commands while back) and the dated result, including anything that failed.

## 9. Not inspected

`reviews/reconcile.stage1-restore.md` (guard), `.env` (forbidden), the running shared databases, Kubernetes or rolling updates, versions older than `176750b`, story and style changes in the applications beyond routes and browser storage.
