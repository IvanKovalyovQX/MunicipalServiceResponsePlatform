# Specification: stage2-facts-backup (slice 11a-2)

Stage 2, second slice: the facts for statistics in backup and restore. Base: commit `8b7106d`. Sources: the slice request, `reviews/reconcile.stage2-facts.md` (G-1, G-3, G-4), `reviews/reconcile.stage2-facts-backup.md` (B-1 to B-5, accepted on 2026-12-30), `docs/app-core/SLICES.md` "Stage 2", `REQUIREMENTS.md` NFR-07, PRV-07, ANL, both BA reports, [risk.md](risk.md) (R-1 to R-9). Criteria: [acceptance-criteria.md](acceptance-criteria.md).

## 1. Goal and user value

The operator saves and brings back the whole platform, the statistics included, with the same commands as before and with no step of his own for the statistics. After a restore the facts are built from the restored complaints alone, and `backup:verify` compares them before it says so. Backups made before this slice stay usable. One event with an impossible time no longer holds up the later ones.

## 2. Scope

**In scope:** NFR-07 and PRV-07 for the `analytics` database; `create`, `check`, `prune`, `restore`, `verify`; backups of six databases; a running `analytics-service` and its queues (SPEC-1); the printed next steps (CR-09); impossible times (CR-03/SEC-1, OP-25); documents.

**Out of scope:**

- Figures, screens, endpoints and permissions for statistics (11b on).
- Schedule of backups, a second place for them, alerts.
- The other remarks of `reviews/backlog.stage2-facts.md` (CR-04 to CR-08, PERF-1 to PERF-5, SEC-2).
- Any change of an event schema, of `packages/contracts/openapi`, of a public API, or of a database schema.

## 3. Decisions

| ID   | Source               | Decision                                                                                                                                                                                                              |
| ---- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | G-1                  | This slice holds backup, restore and old backups. It comes before 11b; no release between 11a-1 and 11a-2                                                                                                             |
| D-02 | G-3                  | After a restore the facts are emptied and built again from the restored complaints, and this is checked                                                                                                               |
| D-03 | G-4                  | Backups of six databases stay fully usable: restore, verify, prune, lists of deleted accounts. A new backup without the `analytics` database is damaged                                                               |
| D-04 | request              | In scope: a running `analytics-service` and its queue (SPEC-1), the next steps (CR-09), impossible times (CR-03/SEC-1)                                                                                                |
| D-05 | agreed               | No manual step for the statistics after a restore. `facts:rebuild` stays for repairs                                                                                                                                  |
| D-06 | agreed               | "Emptied" means facts, closings, `processed_event` and the history state ("complete" and "last read"), in one transaction, by code exported by `analytics-service`. Later tables of that database are not touched     |
| D-07 | agreed               | Backup format version 2 has all seven databases, version 1 exactly the six old ones. A version 2 set without `analytics` is damaged                                                                                   |
| D-08 | agreed               | A backup of six databases restores to an empty, migrated `analytics` database                                                                                                                                         |
| D-09 | agreed               | `analytics-service` joins all three signs of a running platform: connections, queues, ports                                                                                                                           |
| D-10 | agreed               | Only `backup:verify` checks that the facts agree, because they are built after the start                                                                                                                              |
| D-11 | agreed               | An impossible time is one that is no real calendar moment. Refused in `toComplaintEvent` of `analytics-service`, not in the shared `parseEvent`                                                                       |
| D-12 | agreed               | A backup needs eight connections; eight are already counted in the 118                                                                                                                                                |
| D-13 | agreed               | Locked criteria of earlier slices that say six databases or seven connections are superseded here by name, not edited                                                                                                 |
| B-1  | Accepted, 2026-12-30 | The rows of the statistics are saved: the whole database                                                                                                                                                              |
| B-2  | Accepted, 2026-12-30 | `verify` says `Verified` only when a reading has ended and every complaint has one fact with the same state and the same closings, and nothing is extra. Until then it says that the statistics are still being built |
| B-3  | Accepted, 2026-12-30 | A reading ended but skipped an event: `Verified`, exit 0, with a warning that names the statistics as incomplete and gives the number of complaints whose statistics differ or are missing                            |
| B-4  | Accepted, 2026-12-30 | Messages in the statistics queue or its dead-letter queue: the restore refuses                                                                                                                                        |
| B-5  | Accepted, 2026-12-30 | `create` finds no usable statistics database: exit 2, and the message names a repair that works and is tested                                                                                                         |

## 4. Functional behavior

### 4.1. Two kinds of backup

|                                             | Version 1 (made before this slice)     | Version 2 (made from now on)             |
| ------------------------------------------- | -------------------------------------- | ---------------------------------------- |
| Databases                                   | exactly the six old ones               | all seven                                |
| `create`                                    | never written again                    | always                                   |
| `check`, `prune`, lists of deleted accounts | over its six                           | over its seven                           |
| `restore`                                   | `analytics` is made empty and migrated | `analytics` is loaded, migrated, emptied |
| `verify`                                    | as version 2                           |                                          |

A version 2 set whose manifest lacks `analytics` is refused: `Refused: the manifest is damaged or was altered. Set <name>`. A missing dump file: `Refused: the backup is incomplete (analytics.dump.enc). Set <name>`. Exit 1, as for the other databases.

### 4.2. Order of a restore and what an interruption leaves

The checks before the typed name are as today, with `analytics` added (D-09). The order after it:

| Step                                                                                       | An interruption here leaves                                                                        |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Mark `RESTORING`, close the databases                                                      | Databases closed. A repeat starts again                                                            |
| Load each database under its temporary name (for version 1, make an empty `analytics` one) | Temporary databases; a repeat drops them                                                           |
| Files, proofs, migrations (`analytics` included)                                           | As above                                                                                           |
| Clean-up: accounts, sessions, events, emails, numbers, and **emptying the facts**          | As above                                                                                           |
| Put the seven databases in place, mark `IN_PLACE`, open them                               | Some or all have real names but not all are open. A repeat finishes; with `IN_PLACE` it only opens |
| First start of `analytics-service`: reads the whole history                                | "Complete" and "last read" empty. The next start reads again                                       |

No step leaves facts that are marked complete and come from before the restore: "complete" and "last read" saved in the set are reset with the facts. Emptying is necessary: a reading cannot lower a version, so facts newer than the complaints would stay.

### 4.3. `backup:verify`

It reads only. Besides accounts and files it looks at the history state and compares each complaint of the restored system with its fact. A complaint **differs or is missing** when it has no fact, its fact has no submission time or another state, or its closings (number and closing time, against the `complaint.closed.v1` rows of the outbox) are not the same. A fact or closing that has no such complaint or row counts as differing too. Units, districts, overdue marks and other fields are **not** compared. N is the number of such complaints.

| History state                                                                  | Statistics result                                                                                                                                 |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| No reading has ended (`completed_at` and `last_read_at` empty)                 | `the statistics are still being built`, exit 1                                                                                                    |
| Complete, N = 0                                                                | Agree                                                                                                                                             |
| Complete, N > 0                                                                | `statistics differ or are missing for <N> complaints`, exit 1, with up to 20 complaint IDs. Run again: a change between two reads also shows here |
| A reading ended with events refused (`completed_at` empty, `last_read_at` set) | Warning with N, does not block (B-3). The tool cannot tell which differences come from the refused events                                         |

Lines, printed with the counts of accounts and files:

- `Verified: <d> deleted accounts are unlinked, no file hangs, the statistics agree with <c> complaints`
- `WARNING: the statistics are incomplete: analytics-service refused events of the history. Statistics differ or are missing for <N> complaints. Its log names the event IDs`, followed by `Verified: <d> deleted accounts are unlinked, no file hangs`
- `Not finished: <a> accounts still linked, <f> files still processing, <statistics result>. Start the services and run this again in a few minutes` (without a statistics part when the statistics do not block)

`Verified` therefore needs `analytics-service` to have run since the restore.

**A complaint without a `complaint.created.v1` in the outbox** (R-4) can never get a full fact: it is counted and listed like any other difference, so `Verified` does not come. The services write that event with every complaint; only data written past them lacks it. The test helper `submit` in `tools/backup/test/support/data-d.ts` does so, and has to write the event as well.

### 4.4. A backup without a usable statistics database (B-5, R-1)

When the `analytics` database is missing, or holds nothing but the statistics and is not migrated or cannot be read while it is saved, `create` writes no set and exits 2 (1 when it fails later, during the dump). It prints, with the configured container and database name:

```
ANALYTICS_DATABASE_URL: the analytics database is missing or damaged, so nothing was saved. It holds nothing that cannot be built again. Repair it, then run pnpm backup:create again:
  docker exec <container> sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force <database>'
  pnpm infra:up
  pnpm --filter analytics-service db:migrate
```

- The database is made new, because `db:migrate` alone does not repair one whose migrations are recorded and whose tables are damaged. Only the statistics database is touched.
- The commands are printed only when the database is missing or holds no table but those of the statistics. Any other database, and one that another address names too, is refused without commands: a wrong address must not lead to the removal of other data (code review CR-01).
- A refused login, no free connection, no disk space and an interruption keep their present messages: a new database would not help.
- Until the repair, no new list of deleted accounts is saved either. That is why the repair is part of the message.
- A running `analytics-service` reads the history only at its start: restart it after the repair.
- This repair is right only while the database holds nothing but facts. The slice that adds thresholds (11d) has to change it.

### 4.5. Other errors

| Case                                                                             | Behaviour                                                                              |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `analytics-service` runs, or one of its two queues holds a message, at a restore | The present refusals, exit 2                                                           |
| Impossible time, from the queue                                                  | `analytics.complaints.dlq`, one error line without content, later messages are applied |
| Impossible time, from the history                                                | Event ID logged, event skipped, the reading does not set "complete"                    |

**Permissions:** none change. The commands stay with the operator.

### 4.6. Next steps on the screen

The four present lines of `printNextSteps` stay word for word. They become correct because neither `db:migrate` nor `facts:rebuild` is needed any more.

## 5. Technical design

| Where                                       | Change                                                                                                                                                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools/backup/src/domain/databases.ts`      | `analytics` added **last** to `DATABASES` (`complaint` stays first: data time and set name), `OWN_TABLE.analytics = public.complaint_fact`; comment on the order                                         |
| `domain/manifest.ts`                        | Versions 1 and 2, each with its exact list of databases. The type makes the `analytics` entry absent in version 1, so the compiler finds loops that assume it. The record of a check keeps its version 1 |
| Loops over **the databases of the set**     | `check.ts` (restore, count), `prove.ts` (rows, migrations), `BackupFolder.verifyStored`, the load loop of `restore.ts`, `domain/restore-keys.ts`                                                         |
| Loops over **all seven**                    | sources, snapshots, `create`, settings, target server, migrations, `SET_FILES`, and the `migrate`, `ANALYZE` and naming steps of `restore.ts`                                                            |
| `adapters/migrations.ts`, `package.json`    | `migrateAnalyticsDatabase`; dependency on the workspace package `analytics-service`                                                                                                                      |
| `services/analytics-service`                | New export `./restore` (`src/application/restore.ts`): empties the facts of a given database by the store's `clear()` (D-06). `toComplaintEvent` refuses impossible times                                |
| `adapters/broker.ts`, `domain/settings.ts`  | `ANALYTICS_COMPLAINTS_QUEUE` (with its dead-letter queue) in `QUEUES`; `ANALYTICS_SERVICE_PORT` in `PORTS`. Connections follow from `DATABASES`                                                          |
| `verify.ts`, `adapters/linked-accounts.ts`  | The comparison of 4.3, over read-only connections                                                                                                                                                        |
| `domain/messages.ts`, `source-databases.ts` | "seven" becomes "eight"; the message of 4.4, for a missing database, a missing table, no applied migrations, and a failed count or dump of `analytics`                                                   |
| `domain/event-window.ts`                    | Comment only: `analytics.complaints` receives these events too; the history covers them                                                                                                                  |

- **Impossible time.** Checked on every time in the event (`occurredAt` and the times in `data`): the written year, month, day, hour, minute and second must name a moment that exists. `new Date` alone is not enough: it moves 30 February and 24:00 to another day. Every valid form that the schema allows stays valid, without a fraction and with six digits included, so the text is not compared with `toISOString()`. A refusal is an `InvalidEventError`, which the consumer already dead-letters and the history reader already skips. In the history, `occurredAt` comes from a database column, so a bad time can only be in `data`.
- **Data model and contracts:** no migration, no schema, API or event change. The manifest format changes (version 2).
- **Compatibility.** This code reads versions 1 and 2. Older code calls a version 2 set damaged and its `backup:check` removes the record of the check: use the present code, and finish a restore with the version that began it. `create` now needs `ANALYTICS_DATABASE_URL` and a migrated database; `restore` needs `ANALYTICS_SERVICE_PORT` and an `analytics` database without tables (`pnpm infra:up` makes it).
- **Connections:** all snapshots are open together, so a backup uses eight; 118 of 200 stays, with no spare one in the eight.
- **Tests.** Unit: manifest, set name, restore keys, target, settings, valid and invalid times. Integration and system tests of `tools/backup` (create, check, prune, connections, size, restore, interrupt, refused, bad set), with a version 1 set in each command that reads sets, and one set really made by the code of `8b7106d`. These tests alone prove D-02 and D-03, so the test plan has to run them. Test data written without events gets no facts, so every test that expects `Verified` needs complaints with their events and a running `analytics-service`. The shared test systems lose the `withAnalytics` switch; `tests/perf` and `tests/human` are type-checked. No Storybook story.
- **Documents:** `BACKUP.md` 2 (seven databases), 4 (the statistics are saved and built again), 5 (the two manual steps go; step 2 names the repair of 4.4; finish a restore with one version), 7 (figures for the lost period are lower than seen before), 11 (the repair; `Not finished` for the statistics: log of `analytics-service`, then `facts:rebuild`; `facts:rebuild` fails while a backup runs; use the present code), 12 (one recovery test); `ARCHITECTURE.md` 3 rule 1; `SLICES.md`; `PROJECT-SPECIFICATION.md` after acceptance, OP-25 closed.

### Superseded locked criteria

The files stay as they are.

| Criterion                                                         | Says                      | Now           |
| ----------------------------------------------------------------- | ------------------------- | ------------- |
| `stage1-backup` AC-01                                             | six dumps                 | seven         |
| `stage1-backup` AC-NFR-02                                         | at most seven connections | at most eight |
| `stage1-restore` AC-02 (a)                                        | one of the six databases  | seven         |
| `stage1-restore` AC-09 (c), (d) and its "at least one of the six" | six                       | seven         |

Also: where `stage1-restore` AC-01, AC-04 and AC-06 start "the services" and expect `Verified`, `analytics-service` is one of them, and the line is that of 4.3.

## 6. Non-functional requirements

| Area                                  | Target                                                                                                                                | Criterion    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Recovery (NFR-07)                     | Facts match within 5 minutes of the start after a restore of the test data                                                            | AC-04, AC-05 |
| Capacity                              | At most 8 connections to the source during a backup                                                                                   | AC-NFR-01    |
| Size                                  | 100,000 complaints: `check` passes with the default `BACKUP_CHECK_MEMORY_MB`; `verify` ends within 2 minutes once the facts are built | AC-NFR-01    |
| Privacy and security (PRV-05, PRV-07) | No personal data or secret in the output and the new log lines                                                                        | AC-NFR-01    |

## 7. Open items

- **O-1. The year 0000.** `0000-01-01T00:00:00Z` is a valid date for Node, but PostgreSQL has no year 0, so such an event is expected to be retried for ever (not run). The reconciliation does not name it. Confirmed by the human on 2026-12-30: it counts as impossible.

## 8. As built

Built on 2026-12-30 as specified. What is worth knowing:

- `create`, `verify` and `restore` refuse two settings that name the same database, not only `restore`. The repair is printed only for a database that is missing or holds no table but those of the statistics (code review CR-01, CR-02).
- The old code for the test of AC-05 is checked out from git into the folder of the run and removed with it.
- Measured with 100,000 complaints and 498,000 events: `create` 19 s with 8 connections, `check` 12 s with the default memory, `restore` 15 s, the facts built in 25 s, `verify` 4 s. Before the two fixes above.
- By hand on a copy of the platform: the repair as printed, and a restore of the older of two backups. `Verified` came 5 s after the start, with no step for the statistics.
- The integration tests were not run again after the two fixes, see `traceability.md`.

Known issues: the repair text also appears when the container stops during the dump of the statistics, or when a wrong port leads to a server without that database. Only statistics can be lost then, and they can be built again.
