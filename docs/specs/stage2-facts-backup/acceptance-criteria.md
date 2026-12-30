# Acceptance criteria: stage2-facts-backup (slice 11a-2)

Terms are those of [spec.md](spec.md). Tests use throwaway PostgreSQL, storage, RabbitMQ and service processes, temporary folders and test keys, never the `msrp-*-1` containers. `analytics-service` is one of the services.

**Test data "F":** every change with its event, as the services write it: complaints C1 `OPEN`, C2 `IN_PROGRESS`, C3 `CLOSED` once, C4 closed, reopened and closed again, C5 `REJECTED`; the facts hold 5 complaints and 3 closings. **Set N** is a backup of F made by this slice (seven databases); **set O** is a backup of F in format version 1, made by the code of commit `8b7106d` (six databases). Both passed `backup:check`.

## AC-01 A backup holds the statistics (P1) ← NFR-07, D-01, D-07, B-1

- **Given** F and the infrastructure running
- **When** the operator runs `pnpm backup:create` and then `pnpm backup:check`
- **Then** both exit 0; the set holds `manifest.enc` and seven dumps, one of them `analytics.dump.enc`; `create` names `analytics` in its `Source:` line and prints `Databases 7`; every proof of `check` passes, the Databases proof with 7, and the restored `analytics` database has as many rows in every table as when it was saved

## AC-02 A missing or damaged statistics database can be repaired (P2) ← NFR-07, PRV-07, B-5, R-1

- **Given** a disposable copy of the platform with F and, one case at a time: (a) no `analytics` database; (b) the table `complaint_fact` dropped, the applied migrations still recorded
- **When** `pnpm backup:create` runs, then exactly the three commands that it printed, then `pnpm backup:create` again
- **Then** the first run exits 2, writes no set and no stored file, and prints `ANALYTICS_DATABASE_URL: the analytics database is missing or damaged, so nothing was saved.` with the three commands of spec 4.4; the three commands exit 0 and change no other database; the second run exits 0 with seven databases, and its set holds the list of deleted accounts

## AC-03 A new backup without the statistics is damaged (P1) ← NFR-07, D-03, D-07

- **Given** set N changed in one way each: (a) its manifest, sealed again with the key, has no `analytics` entry and still says version 2; (b) the file `analytics.dump.enc` is deleted
- **When** `pnpm backup:check --set <N>` runs, and `pnpm backup:restore --set <N>` into an empty system
- **Then** each exits 1 with (a) `Refused: the manifest is damaged or was altered. Set <N>`, (b) `Refused: the backup is incomplete (analytics.dump.enc). Set <N>`; the set no longer counts as checked after `check`; nothing is written to the target

## AC-04 After a restore the facts are those of the restored complaints (P1) ← NFR-07, D-02, D-05, D-06, R-2

- **Given** a set made like N whose `analytics` database additionally holds, before the backup, a fact for a complaint ID that does not exist, C1 as `REJECTED` with `state_version` 9, and both "history complete" and "last read" set; an empty system
- **When** the operator restores it, runs `pnpm backup:verify --set <name>` before any service starts, and then only runs `pnpm dev`
- **Then** the restore exits 0 and prints, after `Next, as BACKUP.md says:`, the lines `1. pnpm dev (not env:start)`, `2. pnpm backup:verify --set <name>, until it says "Verified"`, `3. The checks of the admins, before anybody else gets the address`, `4. pnpm backup:create and pnpm backup:check, at once`; the first `verify` exits 1 with `the statistics are still being built`; within 5 minutes of the start the facts are exactly C1 `OPEN`, C2 `IN_PROGRESS`, C3 `CLOSED`, C4 `CLOSED`, C5 `REJECTED` with 3 closings, and `verify` exits 0 with `the statistics agree with 5 complaints`
- **And** no `db:migrate` and no `facts:rebuild` was run by hand

## AC-05 A backup of six databases stays usable (P1) ← NFR-07, D-03, D-08

- **Given** set O and an empty system
- **When** `pnpm backup:check --set <O>` runs, then `pnpm backup:restore --set <O>`, then `pnpm dev`
- **Then** `check` exits 0 with 6 in the Databases proof; the restore exits 0; before the start `analytics` has its tables, no fact, no closing, no processed event and neither "history complete" nor "last read"; within 5 minutes of the start the facts are as in AC-04 and `verify` exits 0
- **And** a following `pnpm backup:create` and `pnpm backup:check` exit 0 with seven databases

## AC-06 Old and new backups work together (P2) ← PRV-07, NFR-07, D-03

- **Given** one folder with a checked set of six aged 45 days, a checked set of six aged 2 days, and a set of seven aged 1 day, made after resident A deleted the account
- **When** `pnpm backup:check` runs on the newest, then `pnpm backup:prune`, then the 2-day set is restored, the services start and `pnpm backup:verify --set <2-day set>` runs
- **Then** `check` exits 0; `prune` exits 0 and removes only the 45-day set; the restore erases A again, taking the list from the 1-day set; `verify` exits 0 within 5 minutes of the start

## AC-07 A running statistics service stops a restore (P2) ← NFR-07, D-09, B-4

- **Given** an empty system and, one case at a time: (a) `analytics-service` runs; (b) `analytics.complaints` holds one message; (c) `analytics.complaints.dlq` holds one message; (d) a connection to `analytics` is open while no port answers; (e) the `analytics` database has a table
- **When** `pnpm backup:restore --set <N>` runs
- **Then** each exits 2 and changes nothing: (a) `Refused: the platform is running (...)`, naming the port of `analytics-service` and its consumer on `analytics.complaints`; (b), (c) `Refused: the queue <name> holds 1 messages. Empty the message broker as BACKUP.md says`; (d) `the platform is running (1 connections to analytics)`; (e) `Refused: the target is not empty (analytics)`

## AC-08 An interruption never leaves wrong facts marked complete (P2) ← NFR-07, D-02, D-06

- **Given** a restore of set N stopped with `SIGKILL` (a) after some but not all seven databases have their real names; (b) after all seven have them and not all are open; and, after a finished restore, (c) `analytics-service` killed before its first reading has ended
- **When** the state is looked at, and then the same command (a, b) or `analytics-service` (c) is started again
- **Then** before that: in (a) and (b) at least one of the seven cannot be connected to; in (c) "history complete" is empty and `verify` exits 1 with `the statistics are still being built`; after it: (a), (b) the restore exits 0, no temporary database remains, and every case ends with the facts of AC-04 and `verify` at exit 0

## AC-09 `Verified` only for statistics that were compared (P1) ← D-02, D-10, B-2, B-3, R-3, R-4

- **Given** a restored and started system with F, no account linked and no file processing, and one case at a time: (a) no reading has ended; (b) history complete and all facts right; (c) history complete and one of: the state of one fact changed, one closing of C4 removed, one fact removed, one fact added, one complaint added without a `complaint.created.v1`; (d) a reading ended with one refused event of the history, so "complete" is empty and "last read" is set, and the fact of one other complaint removed
- **When** `pnpm backup:verify --set <N>` runs
- **Then** (a) exit 1, `Not finished: 0 accounts still linked, 0 files still processing, the statistics are still being built.`; (b) exit 0, `Verified: 0 deleted accounts are unlinked, no file hangs, the statistics agree with 5 complaints`; (c) exit 1, `Not finished: ...` with `statistics differ or are missing for 1 complaints`, and its ID is listed; (d) exit 0, `WARNING: the statistics are incomplete: analytics-service refused events of the history. Statistics differ or are missing for <N> complaints. Its log names the event IDs`, with N counting the removed one and every one that the refused event left different, then `Verified: ...` without a statistics part
- **And** in every case `verify` changes no database, and prints no `Verified` line when it exits 1

## AC-10 An impossible time holds nothing up (P2) ← D-04, D-11, CR-03, R-6

- **Given** a `complaint.closed.v1` event that is right except for one time: `2026-13-01T00:00:00Z`, `2026-02-30T00:00:00Z`, `2026-01-01T24:00:00Z` or `0000-01-01T00:00:00Z` (spec O-1)
- **When** (a) it arrives from the queue with that time in `occurredAt`, `slaStartedAt`, `dueAt` or `closedAt`, followed by a right event of another complaint; (b) it is a row of the history among right ones, with that time in `slaStartedAt`, `dueAt` or `closedAt`
- **Then** (a) it is in `analytics.complaints.dlq` after one attempt, it changed no fact, and the right event is in the facts; (b) one error line holds its event ID and no content, all other events are applied, and "history complete" is not set
- **And** `2028-02-29T23:59:59Z` and `2028-02-29T23:59:59.999999Z` are applied, and a `citizen.deleted.v1` event is treated as before whatever its time

## AC-11 The operator's instruction (P3) ← NFR-07, D-05

- **Given** a person with the repository, a backup folder, both keys and `docs/app-core/BACKUP.md` only, on a disposable copy
- **When** the person follows the restore section
- **Then** it has no step for the statistics and `verify` says `Verified`; the text holds the three repair commands of AC-02, says that figures for the lost period will be lower than seen before, and what to do when the statistics stay `Not finished`; the table of recovery tests has one new restore with date, set, data age, duration and result

## AC-NFR-01 Size, connections and nothing personal (P2) ← NFR-07, PRV-05, D-12, R-7

- **Given** (a) F with canary values in e-mail address, staff name and complaint text, a backup key and a 2FA key; (b) 100,000 complaints with their events and facts built
- **When** `create`, `check`, `restore` and `verify` run, in (a) including a refusal of AC-02 and the warning of AC-09 (d)
- **Then** at most 8 connections of the tool to the source are open at a time during `create`; no output and no new log line holds a canary value, a key, a password or a connection string; in (b) `check` exits 0 with the default `BACKUP_CHECK_MEMORY_MB` (4096), and `verify`, run once the facts are built, ends within 2 minutes with `Verified`
