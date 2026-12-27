# Spec: stage1-restore (slice 9b-1)

Date: 2026-12-27. Tier: Critical (writes all personal data). Requirements: NFR-07 (recovery), PRV-07; with NOT-07, SLA-02, CMP-02 and the invariants of `docs/app-core/app.md`.

Sources: `reviews/reconcile.stage1-restore.md` (wins), `reviews/ba-business.stage1-restore.md`, `reviews/ba-technical.stage1-restore.md`, `docs/specs/stage1-backup/spec.md`. Acceptance criteria: `acceptance-criteria.md`. **P-n** marks a choice that goes beyond the decisions and needs the human's approval.

## 1. Goal and user value

After the loss of the computer or of its data, the operator brings the platform back from a checked backup into an empty system. Deleted accounts stay deleted, no old session or link works, no evidence is lost, and the operator knows what was lost.

## 2. Scope

**In:** `backup:restore` and `backup:verify` in `tools/backup`; one restore function in `identity-service`; `BACKUP.md`; the sentences of section 5.7.

**Out:** going back one version (9b-2); restoring into a system with data, one database, one city or one complaint; a point in time between backups; repeating staff blocks or hidden content from a newer backup; a maintenance page; messages to residents; a separate record of deletions (before launch); a limit on recovery time; the schedule.

No application, screen, public API, contract, event type, permission, translation or help article changes. No migration.

## 3. Decisions

### 3.1 From the reconciliation (answered by the human on 2026-12-27)

| ID             | Decision                                                                                                                                                                                                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 (Q-1)     | Two slices: 9b-1 restore, then 9b-2 going back one version                                                                                                                                                                                                                                      |
| D-02 (Q-2)     | A restore writes only into an empty system. No option forces it. The instruction says how to keep the old data                                                                                                                                                                                  |
| D-03 (Q-3)     | Everybody signs in again; admins check staff and hidden content before the site opens                                                                                                                                                                                                           |
| D-04 (Q-4)     | Waiting emails up to 24 hours old are sent, some may arrive twice; older ones are dropped. An exception to NOT-07, for a restore only                                                                                                                                                           |
| D-05 (Q-5)     | A sentence on restoring in `ARCHITECTURE.md` and `app.md`; invariants 1 to 9 unchanged                                                                                                                                                                                                          |
| D-06 (Q-6)     | 9b-2 goes back to `176750b` on the current database, then forward. Not part of this slice                                                                                                                                                                                                       |
| D-07 (default) | The backup is always named (`backup:restore --set`); the target is printed and confirmed by typing that name                                                                                                                                                                                    |
| D-08 (default) | Complaint numbers skip 10,000                                                                                                                                                                                                                                                                   |
| D-09 (default) | A second command after the start proves that deleted accounts are unlinked and no file hangs                                                                                                                                                                                                    |
| D-10 (default) | 9b is never tried on the shared `msrp` containers                                                                                                                                                                                                                                               |
| D-11 (agreed)  | Deleted accounts are erased again and unlinked in `complaint`, `media` and `notification`; the list comes from **all** readable backups together. Done by `identity-service`. Changed by the human on 2026-12-27 after acceptance round 1 (B-01); before, only the newest one was read (9a D-5) |
| D-12 (agreed)  | All sessions, second steps and one-time links end. The 2FA key in `.env` must be the kept one                                                                                                                                                                                                   |
| D-13 (agreed)  | A backup that never passed the check, or has a closed complaint without evidence, is refused without an override                                                                                                                                                                                |
| D-14 (agreed)  | An interrupted restore never looks finished and can be repeated                                                                                                                                                                                                                                 |
| D-15 (agreed)  | RabbitMQ queues are empty and no service runs; the map bucket gets its public policy and content types                                                                                                                                                                                          |

### 3.2 Proposals for approval

| ID   | Proposal                                                                                                                                                                                                      | Reason                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| P-1  | **Lost 2FA key:** `--lost-2fa-key` skips only the 2FA key checks. Secrets stay as they are and do not open; the operator resets one platform admin (`staff:reset-admin-2fa`), who resets the others. See OI-1 | Without it, D-12 makes every complaint unrecoverable when the key is lost. The BA report requires the data to stay recoverable                |
| P-2  | An email's age counts from when it began to wait (`created_at` of the delivery or notice) to the start of the restore; exactly 24 hours is still sent                                                         | D-04 says "waiting emails up to 24 hours old". The technical report also worded it as the age of the data                                     |
| P-3  | Events that only change data are sent again from 24 hours before the first snapshot; `citizen.deleted` without a limit; email events only when at most 24 hours old at the restore                            | Receivers ignore known event IDs. Older complaint events were never seen by `notification` and would email residents about old matters        |
| P-4  | The number jump starts from the highest value of the sequence in the named set and in all readable sets (changed by the human on 2026-12-27; before: the newest readable set only)                            | Restoring an older set twice must not give one number to two complaints (DF-07). The newest set can be of a damaged system with a lower value |
| P-5  | While a restore is unfinished, the six databases refuse connections; a marker database `msrp_restore` lets the command run again, with the same or another set                                                | D-14. A service or `db:migrate` started by mistake cannot use a half-restored system                                                          |
| P-6  | The second command is `pnpm backup:verify --set <name>`, read-only and repeatable                                                                                                                             | D-09 names no command                                                                                                                         |
| P-7  | The identity steps are a function exported by `identity-service` and called by the restore, not a command of their own                                                                                        | A command that ends all sessions and can be run by hand is a hazard; no account ID goes into arguments                                        |
| P-8  | A newer backup that cannot be read does not stop a restore; the output names it                                                                                                                               | Recovery must be possible. Deletions that only it holds are lost, and this is said. The same holds for an older one                           |
| P-9  | "Before the site opens" means: before the address is given to anybody except the operator and the admins. The tool closes nothing                                                                             | No maintenance mode exists and none is added                                                                                                  |
| P-10 | Times are printed in UTC only                                                                                                                                                                                 | As 9a; a platform has several cities                                                                                                          |
| P-11 | Deletions that the restored backup never knew are saved too, as ID and time                                                                                                                                   | A later restore must not bring these accounts back (PRV-07)                                                                                   |
| P-12 | A second loss before the first new backup can repeat complaint numbers. The tool cannot know them; the output and `BACKUP.md` ask for a new backup at once                                                    | Nothing outside the lost system records these numbers                                                                                         |

## 4. Functional behaviour

Role: the operator (computer, Docker, `.env`, keys). No application role runs a restore. A platform admin and portal admins check afterwards.

### 4.1 Commands

| Command                                             | Does                                                             |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm backup:restore --set <name> [--lost-2fa-key]` | Restores that set into an empty system                           |
| `pnpm backup:verify --set <name>`                   | After the start of the services: proves the clean-up. Reads only |

`--set` is required. Exit codes: 0 done; 1 a set was refused as damaged, the work or a proof failed, the run was interrupted, or `verify` found something open; 2 nothing was started, also when the folder has no set of that name.

`BACKUP_KEY` comes from the environment only, as in 9a. **`TOTP_ENCRYPTION_KEY` and `TOTP_KEY_ID` are read from `.env` by the restore**, because the services will use those; a value in the shell is not used for this. When the shell exports another value than `.env` for either, the restore refuses, because a service started from that shell would use the exported one. Other settings as in 9a, plus `RABBITMQ_URL` and the service ports, which `.env` already has. No new setting.

### 4.2 Refusals, all before anything is written

Checked in this order. Nothing changes in databases, storage, queues or the backup folder (except the lock).

| Case                                                                                                                  | Output                                                                                                                   | Exit |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---- |
| No `--set`, wrong parameter, setting, key or folder, another backup command                                           | As 9a                                                                                                                    | 2    |
| No set of that name in the folder                                                                                     | `There is no backup <name> in the folder`                                                                                | 2    |
| Set `.partial`, damaged, other key                                                                                    | The `Refused:` messages of 9a spec 4.5                                                                                   | 1    |
| No readable `checked.enc` of this set                                                                                 | `Refused: this backup never passed the check. Run: pnpm backup:check --set <name>`                                       | 2    |
| A database of the set has a migration that the checkout does not have                                                 | `Refused: this backup was made by newer code (<database>). Use commit <commit>`                                          | 2    |
| `.env` 2FA key fingerprint differs from the proven one in `checked.enc`, or `TOTP_KEY_ID` differs from the manifest   | `Refused: the 2FA key in .env is not the one of this backup. Set TOTP_ENCRYPTION_KEY and TOTP_KEY_ID to the kept values` | 2    |
| The shell exports another `TOTP_ENCRYPTION_KEY` or `TOTP_KEY_ID` than `.env`                                          | `Refused: <name> in this terminal differs from .env. Run: unset <name>`                                                  | 2    |
| A service runs: another connection to one of the six databases, a consumer on a queue, or an answer on a service port | `Refused: the platform is running (<connections to db / consumers on queue / port n>). Stop every service`               | 2    |
| The message broker does not answer                                                                                    | `RABBITMQ_URL: the message broker does not answer`                                                                       | 2    |
| A queue, dead-letter queues included, holds a message                                                                 | `Refused: the queue <name> holds <n> messages. Empty the message broker as BACKUP.md says`                               | 2    |
| Target not empty and no marker of P-5                                                                                 | `Refused: the target is not empty (<database or bucket>). A restore needs an empty system: after pnpm infra:up only`     | 2    |
| The typed line is not the set name                                                                                    | `Nothing was changed: the name does not match`                                                                           | 2    |

As `create` does in 9a, the restore also requires that the six database addresses and `BACKUP_POSTGRES_CONTAINER` name one and the same server (without requiring migrated databases); otherwise exit 2. Every address is passed to the migration and identity code explicitly; neither reads `.env` itself.

**Empty** means: none of the six databases has a table, view or sequence outside its extensions, and each of the media, upload and map buckets is absent or holds no object. `_test` and `_api` databases are not looked at or touched.

When the set was checked with no 2FA secret (`fingerprint` null), there is nothing to compare.

The lock of the backup folder does not cover the target, so the restore also holds a lock on the target PostgreSQL server until it ends (released by the server when the tool dies). A second restore of the same target, also from another folder, gets `Another backup command is running`, exit 2.

### 4.3 Confirmation

Before asking, the command prints: the container, database names, storage host and buckets (no credentials); the set, its data time and age; `Everything after <data time> UTC will be lost`; the newest set from which deleted accounts are taken and how many older ones, and each set it cannot read (P-8); a warning when a newer finished set exists. Then it reads one line from standard input. There is no option that skips this.

### 4.4 Order of the work

1. Read the list of deleted accounts (IDs and deletion times) from the `identity` dumps of all finished sets that open with the key, whose dump is intact and has the accounts table, one after another in one check container as in 9a. An account is deleted when any list says so; its time is the earliest one. If an intact dump does not load, the restore ends before anything is written.
2. Create the marker and close the six databases to connections (P-5).
3. Restore the six dumps into databases with temporary names.
4. Copy the files and the map into `MEDIA_BUCKET` and `TILES_BUCKET` of the settings, whatever their names were in the backup, set types and policy, read every object back and compare its checksum.
5. Prove on the restored data: rows, migrations, evidence, append-only, 2FA key (skipped with P-1). A failure ends the run with exit 1.
6. Migrate each database forward to the checkout. `checked.enc` and every other file of the backup folder stay as they are, also when the restore fails.
7. Run the steps of 4.5 and 4.6.
8. Run `ANALYZE` on the six temporary databases and prove the evidence again. Check again that nothing runs. Close the temporary databases, remove the empty ones and give the restored ones the real names, each still closed. When all six are in place, write this into the marker, then open them and remove the marker.

Success ends with: set, data time, lost period, deleted accounts erased and listed, sessions and links ended, emails dropped, events marked for sending, duration, and the next steps (`pnpm dev`, not `env:start`; then `backup:verify`; then the admin checks; then `backup:create` and `check`).

### 4.5 Accounts, sessions, links

- Every account on the list that is not deleted in the restored data is erased as `DELETE` of the account does it (PRV-07), with the **original** deletion time, and publishes `citizen.deleted.v1`. Accounts already deleted are left. For an ID that the restored data does not know, only the ID and the original deletion time are saved, as for every deleted account. Otherwise the next backup would forget this deletion, and a backup between the two could bring the account back (P-11).
- All sessions of residents and staff are revoked; all open second-factor steps are consumed; every unused, uncancelled request that carries a one-time link is cancelled, so its waiting email is not sent. People sign in again or ask for a new link; approved staff without a password use "forgot password".
- Passwords, blocks, roles, 2FA enrolments and recovery codes are those of the backup (D-03).

### 4.6 Events, emails, numbers

| Rows                                                                                                                                          | Treatment                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outbox `citizen.deleted.v1` (identity)                                                                                                        | All are published again                                                                                                                                                    |
| Outbox `media.ready`, `media.failed` (media), `staff.access-changed` (identity) with `occurred_at` from 24 h before the first snapshot        | Published again                                                                                                                                                            |
| Outbox email events (`complaint.created/closed/rejected`, `identity.email-requested`, `staff.access-decided`) at most 24 h old at the restore | Published again; `notification` ignores those it knows                                                                                                                     |
| The same, older and never published                                                                                                           | Marked published, never sent                                                                                                                                               |
| Waiting emails in `notification` (`delivery`, `complaint_notice`, `complaint_delivery`) older than 24 h                                       | `CANCELLED`; `complaint_delivery` also loses its `resident_id`. It has no time of its own: its age is that of its notice                                                   |
| Waiting emails at most 24 h old                                                                                                               | Kept and sent; one that left before the loss arrives twice (D-04)                                                                                                          |
| Sequence `complaint_number`                                                                                                                   | Advanced so that the next number is S + 10,001, S being the highest value of P-4. A repeat of an unfinished restore starts from the saved value, so it does not jump twice |

Nothing else is changed. Deadlines and reopening windows are not extended; the overdue job marks what became overdue. A file whose original upload was never processed ends as `FAILED` after the start (3 attempts or 24 h); the complaint stays valid and its author sees it (CMP-02).

### 4.7 Interruption

Ctrl+C or `SIGTERM`: child processes are stopped (also `pg_restore` inside the container, as in 9a), the output is `Interrupted: <step>. The restore is not finished. Run the same command again`, exit 1. After a kill nothing is printed. In both cases the marker stays until all six databases are in place and open. When the marker says that all six are in place, a repeat only opens them, removes the marker and says so: **it never deletes a finished restore**. Otherwise a repeat starts from the beginning. It removes only its own temporary databases, the closed databases under the real names, and the objects that the set named in the marker lists. **Any other object in the three buckets is not its own: it refuses with the "not empty" message** and removes nothing. It skips nothing that it cannot prove by checksum.

### 4.8 `backup:verify`

Needs the backup key and the running databases; services may run. It takes the deletion list as in 4.4 step 1 and the data time of the named set, and checks:

- no listed account has an address, session or identity; none is author of a complaint or submission, subscriber, owner of a file, or recipient of a waiting email;
- no file that completed its upload before the data time is still `PROCESSING` in `media`, and no complaint file is `PROCESSING` while `media` has it as final or gone.

Exit 0: `Verified: <n> deleted accounts are unlinked, no file hangs`. Exit 1: `Not finished: <n> accounts still linked, <n> files still processing. Start the services and run this again in a few minutes`. Only counts, complaint IDs and file IDs are printed; no account ID.

## 5. Technical design

### 5.1 Modules

| Where              | What                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools/backup`     | `restore` and `verify`; pure rules in `domain/` (target decision, list source, event window, content types, number jump, email age) with `Clock`; adapters for a target database, a storage writer (the reading `ObjectStorage` stays read-only) and the broker. Reuse of folder, lock, unseal, check container, proofs, `TotpCipher`              |
| `identity-service` | New export `identity-service/restore`: one function that takes a database address, the deletion list, the window start and a `Clock`, and does 4.5 and the identity rows of 4.6 in **one transaction**. The erasing part of `ResidentAccounts.delete` is shared with it, not copied; repeating is harmless. Existing deletion tests pass unchanged |

No HTTP endpoint, so no permission matrix change.

### 5.2 Who writes what, and why this is allowed

| Writer                                                  | Writes                                                                                                                                                                                             |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pg_restore` run by the tool                            | All six databases, exactly as saved, including statuses, logs and triggers                                                                                                                         |
| Each service's own migration code (`<service>/migrate`) | Its schema                                                                                                                                                                                         |
| `identity-service` function                             | `identity`: erased accounts, outbox rows for them, sessions, second steps, link requests, publication marks                                                                                        |
| Tool                                                    | `complaint`: sequence value and publication marks. `media`: publication marks. `notification`: cancelling waiting emails over 24 h. Storage: files, map policy. Server: marker, names of databases |
| Services, after the start                               | Apply the events through their own consumers; only the domain model of `complaint-service` changes a status                                                                                        |

The operator tool is not a service (invariant 5 and rule 1 with the sentence of 5.7). No status is set other than one the domain model had saved (invariant 2 and `ARCHITECTURE.md` rule 2). No event is created outside an outbox (invariant 6). No log entry is changed or deleted; entries from after the backup are lost (invariant 7). Invariant 1 is proven before the system can be used.

### 5.3 Dependencies and configuration

- `tools/backup`: `amqplib` (already used in the repository) and `@msrp/contracts` (queue names); `catalog-`, `complaint-`, `media-` and `notification-service` move from development to runtime dependencies for their `./migrate` export. No new external product or service.
- Root scripts `backup:restore`, `backup:verify`. No new setting; `.env.example` unchanged.
- `pg_restore` and the steps of the tool run with server logging of their errors switched off for their own connections: PostgreSQL writes the row of a failed statement into its log, and the log of this server is kept.
- The map policy, its content type `application/vnd.pmtiles` and `Cache-Control: public, max-age=31536000, immutable` repeat those of `tools/osm-import` (`tiles.ts`), which is not touched. Media: photos and every preview `image/jpeg`, videos `video/mp4`, from `media.kind`.

### 5.4 Backlog of 9a fixed here (`reviews/backlog.stage1-backup.md`)

| #   | Why now                                                     | Fix                                                                                       |
| --- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 15  | The restore prints a target and uses its addresses to write | A malformed address is refused; no part of a password is printed or passed as an argument |
| 3   | A lock after a kill can block the repeat of a recovery      | The message and `BACKUP.md` name the lock file and when it may be removed                 |
| 2   | The tool now holds the keys while it writes a system        | No child process gets `BACKUP_KEY`, `git` included                                        |
| 10  | A test that fails must not leave a writing tool running     | The test world stops every started child                                                  |

Not required: 4 (exFAT; `BACKUP.md` says to copy the folder to a local disk first) and the rest.

### 5.5 Tests (local, never the `msrp-*-1` containers)

Unit tests for `domain/`. Integration tests with own PostgreSQL, storage **and RabbitMQ** containers on random ports, unique names, removing only what they created. `identity-service` integration tests for the new function (twice, unknown IDs, one transaction). For AC-01 the test stack of `tools/backup` also needs Redis, a mail stub, a virus scanner and the real services on its own ports, with data made through the services. This is probably the largest piece of work. `tests/api` and the e2e suites use the shared stack and are not used.

### 5.6 Still to be tried (both analyses and this spec were made by reading)

Closing, renaming and opening the databases; a full `pg_restore` into the real server; a restored video playing through a signed link; the map opening anonymously; queue counts and consumers through `amqplib`; lost originals ending as `FAILED`; copying Docker volumes (5.8); that a sign-in with an unreadable 2FA secret fails cleanly and recovery codes still work (P-1); times (estimate of the technical report: 1.5 to 3 minutes for 1.7 GB, not measured).

### 5.7 Exact text changes (D-04, D-05)

`ARCHITECTURE.md`, section 3, rule 1 becomes:

> 1. Each service has its own database. Reading another service's database is forbidden. An operator tool may read several service databases. It is not a service. Only a restore writes to them: it replaces all six together while no service runs, and then applies the steps that a restore needs; accounts, sessions and links are changed by code of `identity-service`.

`app.md`, a paragraph below the invariants (1 to 9 unchanged):

> A restore brings back states and log entries as they were saved. It changes no status and no saved log entry, and refuses a backup in which a closed complaint has no evidence. Entries from after the backup are lost.

`REQUIREMENTS.md`, NOT-07 becomes:

> - **NOT-07.** An email failure does not prevent a complaint from being closed. Sending is retried, and duplicate emails are not sent. One exception, only after a restore from a backup (NFR-07): an email that was waiting in the backup and is at most 24 hours old is sent, although it may have been sent before the loss. An older one is not sent.

### 5.8 `docs/app-core/BACKUP.md`: new and changed sections

The sentence "A restore into a working system is not possible yet" is removed, the command table gets `restore` and `verify`, and section 4 no longer says "When restoring exists".

**A. Restoring, step by step**

1. You need the backup folder (copy it to a local disk), the repository, Docker and the two keys.
2. If the old system still answers: run `backup:create` first. It holds the latest deletions; the restore uses the lists of all readable backups.
3. Keep the old data aside (B), if there is any.
4. `pnpm install`. Put `TOTP_ENCRYPTION_KEY` and `TOTP_KEY_ID` into `.env` **before** the first `infra:up`, and fill in E.
5. `pnpm infra:up`. **Not `env:start`**: it adds a test city and imports a map, and the system is then not empty.
6. Export `BACKUP_KEY`. Run `pnpm backup:restore --set <name>`; compare the printed target; type the name.
7. Start with `pnpm dev`. Run `pnpm backup:verify --set <name>` until it exits 0.
8. Admin checks (D). Then give others the address.
9. `backup:create` and `backup:check` **at once**, before others get the address: only then are the new complaint numbers and the full list of deletions safe (P-12).

With a table of the refusals of 4.2 and what to do, and: an interrupted restore is run again.

**B. Keeping the old data of a damaged system aside** (to be tried before it is written as working)

`pnpm infra:down` (never with `-v`). For `msrp_postgres` and `msrp_minio`: create a volume `<name>_old_<date>` and copy into it with a temporary container of the pinned PostgreSQL image (`cp -a`). Check that the copy is not empty. Only then remove `msrp_postgres`, `msrp_minio` and `msrp_rabbitmq` with `docker volume rm`. The copies hold personal data **unencrypted**: remove them when they are no longer needed, at the latest after the retention period. These commands name the real system; read each name before pressing Enter.

**C. What is lost, and who is told.** The operator tells a platform admin the lost period; the platform admin tells the others.

| Who             | Lost since the backup                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Residents       | New complaints (links in emails lead to nothing), new accounts, subscriptions, password changes, reopenings, **account deletions**, files still being processed |
| Executors       | Taking, closing, rejecting, transferring; evidence must be uploaded again                                                                                       |
| Portal admins   | Moderation, hiding of files, access decisions                                                                                                                   |
| Platform admins | Blocks, roles, 2FA resets; categories, departments, routes, settings, reasons                                                                                   |

Old passwords and used recovery codes work again. Before launch: how residents are told, and a lawyer's word on whether such a loss must be reported.

**D. What the admins check before the site opens.** Platform admin: the staff list (block again, restore roles, reset 2FA as needed), open access requests, settings and routes changed lately. Portal admins: texts, files and evidence that were hidden after the data time, and moderation decisions since then.

**E. What to fill in again in `.env`.** A backup holds no `.env`. Kept by a person: `TOTP_ENCRYPTION_KEY`, `TOTP_KEY_ID`. Filled in again: Google sign-in (`GOOGLE_*`), mail (`SMTP_URL`, `MAIL_FROM`), public addresses and `ALLOWED_ORIGINS`, and every value that was changed from `.env.example`. Passwords, tokens and the other keys may be new.

**F. The 2FA key is lost for good** (P-1). Put no old value anywhere; keep the new key that `ensure-env` made, and keep a copy of it. Restore with `--lost-2fa-key`. Run `pnpm staff:reset-admin-2fa -- --email <address>`; that admin sets 2FA up again and resets the others. If `checked.enc` is missing because nobody could run `check`, the set cannot be restored (D-13).

**G. Recovery tests.** One row for a restore on a disposable copy, and which steps were tried with other names than written: date, set, data, data age, duration, result of `verify`.

## 6. Non-functional requirements

| Area        | Target                                                                                        | Criterion |
| ----------- | --------------------------------------------------------------------------------------------- | --------- |
| Security    | No personal data or secret in output, process arguments or unencrypted files made by the tool | AC-NFR-01 |
| Performance | Tool under 300 MB resident memory with a 512 MB video; duration printed, no limit (9a D-3)    | AC-NFR-02 |
| Reliability | An unfinished restore cannot be used and can be repeated                                      | AC-09     |

## 7. Open items

- **OI-1 (lost 2FA key).** "The 2FA key in `.env` must be the kept one" leaves no way to recover when the key is lost. P-1 adds an explicit option and is written into AC-03 and section F. If refused: remove `--lost-2fa-key` from 4.1, AC-03 (e) and F, which then says that a lost 2FA key means the backups cannot be restored.
- **Note to 9a:** `check` needs the 2FA key, so after a lost key no _new_ set can pass it until staff have new secrets under the new key. This is no change of this slice; F covers sets that passed before.

The proposals in 3.2 need approval.

## 8. As built

Written on 2026-12-27, after the acceptance. The behaviour is that of sections 4 and 5, with these changes and additions:

- **Lists of deleted accounts (D-11, changed).** They come from all readable backups together; the earliest time of a deletion counts. A backup whose list cannot be read is named before the question. When an intact backup does not load, the restore ends before anything is written. Each further backup added about 0.26 s in a test with little data.
- **Complaint numbers (P-4, changed at the sign-off).** They go on from the highest value of all readable backups. The value of a backup whose list of accounts cannot be read is not used.
- **A second look before writing (4.2).** The target is checked again after the question and after the lists were read, because the question can stay open for hours.
- **Exit code of an unknown set (4.1, 4.2).** It is 2, as in `backup:check`.
- **Buckets (4.4).** A media bucket that was public before the restore becomes private. The bucket for uploads is not changed (backlog 16).
- **Settings in the environment.** `bin.mjs` removes settings that look like secrets or addresses from the environment before the code is compiled, because the compiler is another program and would inherit them.
- **Unknown deletions (P-11).** The event `citizen.deleted` is also sent for accounts that the restored backup never knew. Receivers have nothing to unlink then.
- **Sign-in with a lost 2FA key (P-1).** `identity-service` answers 401 instead of 500 when a saved secret cannot be opened.
- **A repeat of an unfinished restore** starts the numbers from the backup again, so they do not jump twice.

Not covered: the test for a backup that is one migration behind takes back the newest migration of `complaint`, `identity`, `media` and `notification` only. `OP-19` stays open: 30 days is not a hard limit for a deleted account in backups, and a lawyer must be told before the launch.

Open remarks: `reviews/backlog.stage1-restore.md`. Not verified: the end of `reviews/acceptance.stage1-restore.md`.
