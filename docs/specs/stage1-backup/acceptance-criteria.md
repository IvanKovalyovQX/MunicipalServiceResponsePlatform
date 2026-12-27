# Acceptance criteria: stage1-backup (slice 9a)

Terms and messages are those of `spec.md`. Tests use throwaway PostgreSQL and storage containers of their own, a temporary folder as `BACKUP_DIR`, and a test key.

**Test data "D":** a resident `backup-canary@example.org`; staff member "Canary Executor" with 2FA set up under 2FA key K1; one `OPEN` complaint with the description `canary-text backup` and one report photo; one `CLOSED` complaint with one evidence photo; one unattached `READY` photo; one unprocessed upload; rows in `osm_import.object`; a published map release. **Backup key B1** is 32 random bytes in base64.

## AC-01 A backup is made (P1) ← NFR-07, PRV-05, D-6

- **Given** D, the infrastructure running and `BACKUP_KEY=B1`
- **When** the operator runs `pnpm backup:create`
- **Then** the exit code is 0; `sets/<UTC time>/` holds `manifest.enc` and six dumps; `files/` holds the file and preview of the three `READY` photos and the archives of the live map release; no upload is stored; the restored `geo` database has no row in `osm_import.object`; folders are 0700 and files 0600; the output names the set, the data time, the duration, and the number of databases and files
- **And** a second run reuses all unchanged stored files and copies only new ones

## AC-02 A good backup passes the check (P1) ← NFR-07, D-2, D-3

- **Given** the set of AC-01, `BACKUP_KEY=B1`, `TOTP_ENCRYPTION_KEY=K1`, and an unrelated container that is running
- **When** the operator runs `pnpm backup:check`
- **Then** the exit code is 0; each proof of spec 4.5 has a `PASS` line; the output gives the duration and the age of the data; the set holds `checked.enc`; for a set of a system without complaints, files and staff Files, Evidence and 2FA key print `NOTHING TO CHECK`, not `PASS`, and Map too when no city is published; data older than 24 hours prints a warning and does not fail
- **And** during the run the check container has network mode `none`, no published port, its data folder in memory and the image of the pinned digest; after the run it is gone with its volumes, and the unrelated container still runs
- **And** the row counts of the source databases and the objects of the source buckets are the same before and after

## AC-03 The check fails when something cannot be restored (P1) ← NFR-07, invariants 1 and 7, D-6

- **Given** sets made from D changed in one way each before the backup: (a) the evidence row of the `CLOSED` complaint is deleted from `complaint_media`; (b) the trigger `complaint_log_append_only` is disabled
- **And** (c) the unchanged set of AC-01, which had passed with K1, checked with a different 2FA key K2 under the same key ID `1`, as `ensure-env.mjs` would make it
- **When** `pnpm backup:check` runs on each
- **Then** the exit code is 1; the `FAIL` line is (a) Evidence with the complaint ID, (b) Append-only, (c) 2FA key; the other proofs still report; no `checked.enc` remains; the check container is removed; no 2FA secret or key is printed

## AC-04 A wrong key or a bad set is refused (P1) ← NFR-07, D-6

- **Given** a finished set made with B1
- **When** `pnpm backup:check` runs (a) with another key; (b) after one byte of the encrypted part of `manifest.enc` is changed; (c) after one byte of a dump or of a stored file is changed; (d) after a listed stored file is deleted; (e) after two dumps of the set swap names; (f) on a `.partial` set named with `--set`
- **Then** each run exits 1 with the matching `Refused:` message of spec 4.5 that names the set, and no container is created

## AC-05 Keys and settings are required, never invented (P2) ← D-6, D-4

- **Given** (a) no `BACKUP_KEY`; (b) a key of 16 bytes; (c) `BACKUP_KEY` written in `.env`; (d) `check` without `TOTP_ENCRYPTION_KEY` in the environment although `.env` has it; (e) `BACKUP_RETENTION_DAYS=0`; (f) `BACKUP_POSTGRES_CONTAINER` names another PostgreSQL server than the database URLs
- **When** the command runs: (a) to (c) each of the three, (d) `check`, (e) `prune`, (f) `create`
- **Then** the exit code is 2, the message names the setting without its value, no set, file or container is created, and `.env` is unchanged

## AC-06 An unfit folder is refused (P2) ← NFR-07

- **Given** `BACKUP_DIR` (a) inside the repository, also through a symbolic link; (b) set to a folder that does not exist; (c) read-only; (d) not empty and without the tool's marker; (e) writable by group or others
- **When** `pnpm backup:create` runs
- **Then** the exit code is 2 with a message that names the reason, and nothing in the file system changes
- **And** when the folder has no free space left during the run, the exit code is 1, the message says so, and no finished set exists
- **And** with `BACKUP_DIR` unset, `create` makes `~/msrp-backups` (checked with a temporary home folder)

## AC-07 Interrupted and parallel runs (P2) ← NFR-07

- **Given** a `backup:create` that is copying files
- **When** a second `pnpm backup:create` or `pnpm backup:prune` starts
- **Then** it exits 2 with `Another backup command is running` and changes nothing
- **When** the first run gets `SIGTERM`
- **Then** it exits 1 and leaves no finished set, no `.partial` set, no lock and no `pg_dump` in the container of the server, also when `pg_dump` was waiting for a table lock
- **When** instead the first run is killed with `SIGKILL`
- **Then** `check` does not choose its leftover set, and the next `create` takes over the lock, removes the `.partial` set and exits 0
- **When** a `backup:check` gets `SIGTERM` during the restore
- **Then** it exits 1 and its container is gone; after `SIGKILL` instead, the next `check` with this folder removes that container and no other

## AC-08 Files that change during a backup (P2) ← NFR-07, invariant 1

- **Given** a backup whose database snapshots are taken
- **When** the unattached photo is removed by its owner before it is copied
- **Then** `create` exits 0, the manifest lists it as removed during the backup, and `check` passes
- **When** instead the stored object of the evidence photo is missing although its row is `READY`
- **Then** `create` finishes the set without it, names the file ID and exits 1; `check` of this set exits 1 with `FAIL` for Files and Evidence, and no `checked.enc`; a missing archive of the live map release behaves the same way, with `FAIL` for Map

## AC-09 Old backups are removed safely (P1) ← D-4, PRV-07, NFR-07

- **Given** `BACKUP_RETENTION_DAYS` unset (30), a file `notes.txt` in the folder, and sets aged 45 days (passed), 40 days (passed), 35 days (not checked) and 1 day (not checked)
- **When** the operator runs `pnpm backup:prune`
- **Then** only the 45-day set is removed; the 40-day set stays as the newest one that passed, and the 35-day set stays because no newer set passed; the message counts the old sets kept and says to run `backup:check`; exit 0
- **When** the 1-day set then passes the check and `prune` runs again
- **Then** the 40-day and 35-day sets are removed, each stored file that a remaining set lists is still there, stored files listed by no set are gone, `notes.txt` stays, and the 1-day set still passes the check
- **When** the manifest of a remaining set cannot be read and `prune` runs
- **Then** no stored file is deleted, the message names that set, and the exit code is 1

## AC-10 The operator's instruction (P3) ← NFR-07, D-2, D-5, D-6

- **Given** a person with the repository and `docs/app-core/BACKUP.md` only
- **When** the person follows it from making a key to `create`, `check` and `prune`
- **Then** every command succeeds as written; the text covers each point of spec 4.9; its table of recovery tests holds one recorded run, made on a disposable copy with the Kyiv map, complaints, evidence and staff with 2FA, with date, set, data age, duration and result

## AC-NFR-01 Nothing personal or secret leaks (P1) ← NFR-07, PRV-05, invariant 8, D-6

- **Given** D with the canary values, keys B1 and K1
- **When** `create`, `check` and `prune` run, including a failed `check` and a `create` whose `pg_dump` fails, and a restore error on a row that holds a canary
- **Then** none of the output, of the arguments of a process that the tool starts, or of the settings of a container that the tool creates (`docker inspect`) contains `backup-canary@example.org`, `Canary Executor`, `canary-text`, B1, K1, a database or storage password or a connection string
- **And** no file in `BACKUP_DIR`, the temporary folder or the repository, during or after the runs, contains these values or the first 1,000 bytes of a stored photo in plain form; `BACKUP_DIR` holds neither B1 nor K1; the check container has no log and no volume on disk; every file that the tool writes, except its marker and lock, is encrypted at every moment, so no dump is on disk in plain form, compressed or not

## AC-NFR-02 Large files and reported time (P2) ← NFR-07, D-3

- **Given** D plus one `READY` video of 512 MB
- **When** `create` and then `check` run
- **Then** both exit 0, the peak resident memory of the tool's process stays under 300 MB, at most seven connections to the source are open at a time, and both print their total duration
