# Spec: stage1-backup (slice 9a)

Date: 2026-12-27. Tier: Critical (a backup holds all personal data). Requirement: NFR-07 (backup part), with PRV-05, PRV-07 and the invariants of `docs/app-core/app.md`.

Sources: `reviews/reconcile.stage1-check.md`, `reviews/ba-technical.stage1-check.md` section 6, `reviews/ba-business.stage1-check.md` (NFR-07). Acceptance criteria: `acceptance-criteria.md`. Choices marked **P-n** go beyond the agreed decisions and need the human's approval (section 3.2).

## 1. Goal and user value

The operator of the platform can, with one command, make an encrypted backup of the data and files, and with another command prove that this backup can be restored, without touching the running system. Today nothing of NFR-07 exists: a lost disk loses every complaint and its evidence.

## 2. Scope

**In:** `backup:create`, `backup:check`, `backup:prune` in a new workspace `tools/backup`; encryption; manifest; the operator's instruction.

**Out (slice 9b):** restoring into a working system, deleted accounts after a restore, ended sessions and blocked staff, repeated events, number sequences, going back one version. 9a only records what 9b needs (section 4.7).

**Out (before launch, D-2 and `SLICES.md`):** the daily schedule, the quarterly habit, a copy in another place, a key store, alerts, a limit on recovery time.

No application, service behaviour, API, contract, event or screen changes. No permission matrix, translation or help article changes: the only user is the operator, and the texts are in English.

## 3. Decisions

### 3.1 From the reconciliation (answered by the human on 2026-12-27, all as recommended)

| ID   | Decision                                                                                                                                                                | Concerns 9a                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| D-1  | Six slices, 9a first                                                                                                                                                    | yes                                        |
| D-2  | Now: commands, a passed recovery test and instructions. The schedule starts at launch                                                                                   | yes                                        |
| D-3  | Up to 24 hours of data may be lost. Time is measured now and limited before launch                                                                                      | yes                                        |
| D-4  | Backups are kept 30 days, as a setting. A lawyer confirms before launch                                                                                                 | yes                                        |
| D-5  | Accounts deleted before a loss are deleted again from the newest list; deletions since the last backup are lost. A separate record comes before the first real resident | yes (recorded here, built in 9b and later) |
| D-6  | A person keeps the backup key and the 2FA key, outside the backup                                                                                                       | yes                                        |
| D-7  | "4G" in NFR-05 is 9 Mbit/s with 170 ms                                                                                                                                  | no                                         |
| D-8  | NFR-04 load: 100,000 complaints, 10 at a time and a mix of 30, on this computer                                                                                         | no                                         |
| D-9  | The checks skipped in 6b and 8b-2 are run                                                                                                                               | no                                         |
| D-10 | Checks by a person, all but real Google sign-in now                                                                                                                     | no                                         |
| D-11 | Snapshots of about 40 pages                                                                                                                                             | no                                         |
| D-12 | A full local run from a clean clone and recorded exceptions instead of CI, Pact Broker, `can-i-deploy`, Stryker and a nightly run                                       | yes (tests of this slice run locally)      |
| D-13 | The four older promises are listed "before launch"                                                                                                                      | no                                         |

### 3.2 Proposals for approval

| ID  | Proposal                                                                                                                                                                                                                                                                            | Reason                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-1 | Backup folder `BACKUP_DIR`, by default `~/msrp-backups`. Only the default folder is created automatically. A folder that the tool did not set up and that is not empty is refused                                                                                                   | A missing configured folder is usually a disk that is not mounted. The tool must never delete in a folder of somebody else                                                                              |
| P-2 | `BACKUP_KEY` and, for the check, `TOTP_ENCRYPTION_KEY` come only from the environment of the command, never from `.env`. A `BACKUP_KEY` in `.env` is refused                                                                                                                        | D-6. `.env` lives beside the data. The check must prove the key that the person kept, not the one on this computer                                                                                      |
| P-3 | Files are stored once, encrypted, and shared between sets; databases are dumped in full in every set                                                                                                                                                                                | 30 full copies of photos and videos do not fit any disk                                                                                                                                                 |
| P-4 | The six database snapshots are opened first, one after another in the agreed order, and only then dumped                                                                                                                                                                            | The sets of data then differ by moments, not by the minutes that the map dump takes. The order still protects evidence. Cost: for the time of the dumps the tool holds seven of the 100 connections     |
| P-5 | The live map release of each published city is saved; older releases are not                                                                                                                                                                                                        | No command rebuilds tiles from the database alone. Without them the restored map does not open                                                                                                          |
| P-6 | A file that the database still needs and that is missing in storage does not stop the backup: the set is finished without it, `create` names the file and exits 1, and `check` fails on this set                                                                                    | Storage that loses files is the moment when a backup matters most; one lost photo must not stop all backups. Nobody can take the set for a good one: it never passes the check, so older good sets stay |
| P-7 | Removing old backups is its own command. It removes an old set only when a newer set has passed the check                                                                                                                                                                           | "Never remove the last good backup" in one rule. Making a backup never deletes one                                                                                                                      |
| P-8 | The check uses the PostGIS image pinned by digest, without network, with its data in memory only, up to `BACKUP_CHECK_MEMORY_MB` (4096). `infra/compose` is pinned to the same digest; the next `pnpm infra:up` then recreates the PostgreSQL container once, its data volume stays | No unencrypted data on disk. Compose uses a moving tag, so a new server version could make dumps the check cannot read                                                                                  |
| P-9 | Documentation: the instruction is `docs/app-core/BACKUP.md`; `ARCHITECTURE.md` gets one sentence: "An operator tool may read several service databases. It is not a service and it changes none of them."                                                                           | Invariant 5 speaks of services. The sentence explains it; no invariant changes                                                                                                                          |

## 4. Functional behaviour

Role: the operator, a person with access to the computer, Docker, `.env` and the keys. No application role is involved.

### 4.1 Commands

| Command              | Parameters                                       | Does                                                               |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| `pnpm backup:create` | none                                             | Writes one new backup set                                          |
| `pnpm backup:check`  | `--set <name>`, default: the newest finished set | Proves that the set can be restored                                |
| `pnpm backup:prune`  | none                                             | Removes sets past the retention period and files no kept set needs |

Exit codes, the same for all three (the root command must pass the tool's code through):

| Code | Meaning                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------- |
| 0    | Done. For `check`: every proof passed                                                                            |
| 1    | The work failed or a needed file is missing (P-6), a proof failed, a set was refused, or the run was interrupted |
| 2    | Nothing was started: wrong parameter, setting, key or folder, or another run holds the folder                    |

### 4.2 Settings

| Setting                                              | Read from                | Default                     | Rule                                                                      |
| ---------------------------------------------------- | ------------------------ | --------------------------- | ------------------------------------------------------------------------- |
| `BACKUP_DIR`                                         | environment, then `.env` | `~/msrp-backups`            | Absolute path (P-1)                                                       |
| `BACKUP_KEY`                                         | environment only         | none, required by all three | 32 random bytes, base64 (P-2)                                             |
| `BACKUP_RETENTION_DAYS`                              | environment, then `.env` | 30                          | Whole number from 1 to 3650 (D-4)                                         |
| `BACKUP_CHECK_MEMORY_MB`                             | environment, then `.env` | 4096                        | Whole number from 512 (P-8)                                               |
| `BACKUP_POSTGRES_CONTAINER`                          | environment, then `.env` | `msrp-postgres-1`           | The container of the server that the database URLs name; used by `create` |
| `TOTP_ENCRYPTION_KEY`                                | environment only         | none, required by `check`   | The copy the person keeps (P-2)                                           |
| Database URLs, `TOTP_KEY_ID`, S3 and bucket settings | environment, then `.env` | as the services             | Only needed by `create` (and `TOTP_KEY_ID` by `check`)                    |

The tool never generates a key, never writes `.env` and never runs `scripts/ensure-env.mjs`.

### 4.3 The backup folder

```
<BACKUP_DIR>/
  .msrp-backup            marker with a random folder ID, written by the tool
  .lock                   present while a command runs
  files/<random>.enc      stored files, shared by sets
  sets/<name>/            a finished set: manifest.enc and six <database>.dump.enc
  sets/<name>.partial/    not a backup
```

`<name>` is the UTC time of the first snapshot, for example `20261227T101500Z`. A run whose name already exists exits 1 and changes nothing. The tool creates folders with mode 0700 and files with mode 0600.

All three commands refuse with exit 2, before reading any data, when the folder:

- resolves (after links) to a place inside the repository, or contains the repository;
- is set by `BACKUP_DIR` and does not exist, or does not exist and the command is `check` or `prune`;
- cannot be written to, or can be written to by group or others (the tool does not change its mode);
- is not empty and has no marker.

A full disk, or any other write error during a run, ends with exit 1, a message that names the cause, and no finished set.

**Two runs.** Each command takes `.lock` (created exclusively, holding the process ID). If that process is alive: exit 2, "Another backup command is running". A lock of a dead process is taken over with a message.

**Interrupted run.** A set is written as `<name>.partial`, the manifest last, everything flushed to disk, then the folder is renamed. A set is finished only when its name has no suffix and its manifest opens. On Ctrl+C or `SIGTERM` the command stops its child processes, also `pg_dump` inside the container of the server (ending `docker exec` alone does not end it), removes its own partial set or container, releases the lock and exits 1. After a kill or a power cut the leftovers stay; the next `create` removes `.partial` sets, the next `check` removes containers that carry this folder's ID. Both do so only while holding the lock.

### 4.4 `backup:create`

1. Check settings, key, folder, Docker and the container `BACKUP_POSTGRES_CONTAINER`. The six database URLs and the container must be one and the same server (its system identifier is compared). Print the source without credentials: container, database names, storage host, buckets. Exit 2 if any is wrong.
2. Open one read-only, repeatable-read transaction per database, in this order: `complaint`, `identity`, `catalog`, `geo`, `media`, `notification`, and export its snapshot (P-4). Count the rows of every table and read the applied migrations and sequence values in the same transaction. A database without applied migrations fails the run.
3. Dump each database with the `pg_dump` inside the server's own container (the same version as the server; 18.1 today), custom format, from that snapshot, without the rows of the schema `osm_import`. The output is encrypted as it streams out. `pg_dump` runs over the local socket, so no address or password is among its arguments. A table lock is awaited at most 60 seconds. At most seven connections are open: six snapshots and one dump. When the server has none free, the run fails with exit 1 and a message that says so.
4. From the `media` snapshot list `file_key` and `preview_key` of every file that is `READY` and not removed. From the `geo` snapshot list the archives of the newest release of each city (P-5).
5. Copy what is new (P-3). A stored file is reused only when the same object name has the same size and storage tag as in an earlier readable set made with the same key, and the stored bytes still have their recorded checksum. Otherwise the object is copied under a new random name. A stored file is never overwritten.
6. Write the manifest, rename the set.

The running databases and storage are only read. Uploads (`MEDIA_UPLOAD_BUCKET`), Redis, RabbitMQ and `.env` are not saved (PRV-05, D-6). Result files are saved as they are: processing already removed their metadata.

**Why this order cannot lose evidence.** `media-service` removes an unattached file after 24 hours; an attached file is never removed. A file is attached before `complaint-service` saves the closing. Because the `media` snapshot is newer than the `complaint` snapshot, every closing in the set finds its files attached and `READY`. The other order could restore a closed complaint whose evidence looks unused and is then deleted (invariant 1). `notification` is last so that it is never older than the data its emails speak about.

**Files removed while the backup runs.** Only an unattached file can be removed (by its owner, by expiry, by account deletion). When a listed object is missing, the tool reads the current `media` row:

- removed now: the backup goes on, and the manifest lists the file as "removed during the backup";
- still needed: the backup goes on, the manifest lists the file as "missing", and at the end the message names the file IDs, says that the set will not pass the check, and the exit code is 1 (P-6).

The same message applies to a missing map archive, with its object name.

**Keys are not quite write-once.** A processed file lives under `<id>/<attempt>/file`. After an outage the attempt number is given back, so the next attempt may write the same keys. This happens only before the file is `READY`, and step 5 compares size and tag, not the key alone.

### 4.5 `backup:check`

`--set` takes a name of the form of 4.3, with or without `.partial`; anything else exits 2. With no finished set, `check` exits 2 and says so.

First, without Docker: the key matches the key ID in the manifest header; the manifest opens; every file it lists exists and has its recorded checksum. A set that fails here is refused before anything is started or decrypted further:

| Case                                        | Message (the name of the set is added)                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| Other key                                   | `Refused: this backup was made with another key (needs <key id>, given <key id>)` |
| Manifest does not open                      | `Refused: the manifest is damaged or was altered`                                 |
| A file is missing, or the set is `.partial` | `Refused: the backup is incomplete (<file>)`                                      |
| A checksum differs                          | `Refused: <file> is damaged or was altered`                                       |

Then:

1. Start a new container from the pinned image (P-8): no network, no published ports, data folder in memory, a memory limit, no swap, no container log, a name and a label of this tool. It is removed with its volumes at the end, also after a failure or an interrupt. No other container, volume or network is touched. The running databases are not opened.
2. Restore the six dumps into it through a stream, stopping at the first error.
3. Prove, and print one line `PASS` or `FAIL` with the number of things checked for each. A proof that found nothing to check prints `NOTHING TO CHECK` instead of `PASS`; the exit code stays 0, and the last line repeats which proofs were empty:

| Proof       | Content                                                                                                                                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Databases   | All six restore without error                                                                                                                                                                                                               |
| Rows        | Every table has the row count of the manifest; sequences have their recorded values                                                                                                                                                         |
| Migrations  | The applied migrations equal those of the manifest                                                                                                                                                                                          |
| Files       | Every `READY`, not removed file of `media`, except those listed as removed during the backup, has both objects (a file listed as missing fails here) in the set; each decrypts to the size and SHA-256 of the manifest                      |
| Map         | Every archive of the live release is in the set and decrypts correctly                                                                                                                                                                      |
| Evidence    | Every `CLOSED` complaint has at least one `EVIDENCE` file of its current closing that is `READY` in `complaint`, `READY` and attached to it in `media`, and present in the set. Every other `READY` file of an existing complaint is so too |
| Append-only | The triggers of `complaint_log`, `staff_audit_log` and `catalog_audit_log` exist and are enabled                                                                                                                                            |
| 2FA key     | Every stored 2FA secret opens with the given `TOTP_ENCRYPTION_KEY`. No secret and no key is printed. With no stored secret the key is not proven                                                                                            |

All proofs run even when one fails, except when a database does not restore.

`media.checksum` in the database is the checksum of the **original upload**, not of the stored result. The result checksums are therefore those taken at backup time. The check proves that the set holds what storage held then.

4. Report the time taken and the age of the data (now minus the set's first snapshot). Older than 24 hours prints a warning (D-3) but does not fail.
5. On success write `checked.enc` into the set: time, duration, age, and a fingerprint of the 2FA key that was proven. On failure remove an earlier `checked.enc` of this set.

**The `.env` trap.** When `.env` is missing, `ensure-env.mjs` makes a new 2FA key and gives it the same key ID `1`. The key ID therefore proves nothing; only opening a stored secret does. The instruction says to put the kept keys back into `.env` before `pnpm infra:up` on a new machine.

### 4.6 `backup:prune`

- A set is removed only when **both** are true: its first snapshot is older than `BACKUP_RETENTION_DAYS`, and a newer finished set has passed the check and still has all its files with the right checksums. So the newest checked set is never removed, whatever its age.
- When old sets stay only for lack of a newer checked set, the command says how many and what to do, and exits 0.
- A set is renamed to `.partial` before its files are deleted.
- A stored file is deleted only when no remaining set lists it. If the manifest of a remaining set cannot be read (damaged, or another key), no stored file is deleted; the message names the set and the exit code is 1. Expired sets are still removed.
- Only items that match the tool's own layout are deleted, and no link is followed. Anything else in the folder stays.

A deleted account therefore stays in backups for up to the retention period, plus the time until the next `prune` (D-4).

### 4.7 What 9a records for 9b

The manifest (encrypted) holds: format version; Git commit of the repository and whether it had local changes (going back one version); start and end; for each database its snapshot time, server and extension versions, applied migrations, row counts, sequence values (number sequences), dump name, size and checksum; for each file its bucket, object name, size, storage tag, plain and stored checksum; files removed during the backup; bucket names; backup key ID and TOTP key ID; number of deleted accounts and the latest deletion time.

The **list** of deleted accounts is not copied: its source is `citizen.id` and `deleted_at` in the `identity` dump (D-5). The fingerprint of the proven 2FA key is in `checked.enc`. Outbox rows are in the dumps (repeated events).

### 4.8 Output and errors

Plain English lines: step, database or bucket, counts, sizes, durations, set name, data time, result. File and complaint IDs may appear. Never: email addresses, names, complaint text, object addresses, tokens, keys, connection strings, or the text of any row.

The error output of `pg_dump`, `pg_restore`, `psql` and the libraries is never passed on: it can quote a row. The tool prints its own message with the step, the database, the exit or error code and, at most, a table name that is in its own list of tables. There is no verbose mode that changes this.

Example of the end of a successful `create`:

```
Backup 20261227T101500Z finished in 74 s. Data time 2026-12-27 10:15:00 UTC.
Databases 6, files 1204 (1190 reused), 2.1 GB. Folder /Users/<you>/msrp-backups
Run: pnpm backup:check
```

### 4.9 Instruction (`docs/app-core/BACKUP.md`, P-9)

It states: how to make a key (`openssl rand -base64 32`) and that a lost key means lost backups; which two keys a person keeps and where not to put them; how to set them without leaving them in the shell history; the daily order `create`, `check`, `prune` and that without `check` nothing old is removed; settings and exit codes; that a folder on the same disk does not protect against losing the disk; that a new key needs the old one kept until the old sets are gone; that deletions after the last backup are lost (D-5); that restoring comes with slice 9b; and what waits for launch. It has a table where each recovery test is recorded (date, set, data age, duration, result), with the first run filled in.

## 5. Technical design

**Module.** `tools/backup` beside `tools/osm-import`, same shape (`tsx`, Vitest, `tsc`). `domain/` holds the set format, the manifest rules, the retention rule and the safe messages, without I/O, and takes time through `Clock`. Adapters: PostgreSQL (`pg`), Docker (child processes, arguments as arrays, never a shell), storage (`@aws-sdk/client-s3`), folder. No new service and no new external dependency.

**Dependencies.** `tools/backup` uses `TotpCipher` of `identity-service` through one new package export, so there is one implementation of the format, and the storage key helpers of `geo-service/tiles`. Root scripts `backup:create`, `backup:check`, `backup:prune`. Nothing depends on `tools/backup`.

**Encryption.** Node `crypto` only. Each encrypted file: header (magic, format version, key ID, 16-byte salt, 12-byte nonce), AES-256-GCM ciphertext, 16-byte tag. The file key is HKDF-SHA256 of `BACKUP_KEY` and the salt. The header and the file's role (set and database, or stored name) are authenticated, so files cannot be swapped. Key ID: a short HMAC of a fixed label under `BACKUP_KEY`. Encryption and decryption stream. GCM verifies the tag only at the end, so the whole stored file is first compared with the checksum in the authenticated manifest, and only then decrypted into `pg_restore` or a hash. Plain data exists only in memory and in pipes; no temporary file holds it.

**Data and schema.** No migration, no table change. Only `SELECT`, `pg_export_snapshot` and `pg_dump` on the running server, so no invariant on statuses or logs is touched.

**Configuration.** `.env.example` gets no key. `infra/compose` pins the PostgreSQL image by digest (P-8): `imresamu/postgis@sha256:b5766ee720aca09c61b9a868abefbf273348a4b90ad4cf146b4f8c9ac85d48e4` as recorded on this computer; the developer confirms that it is the multi-platform digest.

**Tests (local, D-12).** Unit tests for `domain/`. Integration tests of the tool against throwaway PostgreSQL and storage containers of their own (same images, names and labels with a unique run marker, random ports), set through the environment, and a temporary backup folder. They never open the shared `msrp-*-1` containers, and remove only what they created.

**Compatibility and growth.** A format version in header and manifest. One encrypted file holds at most 64 GiB (a limit of AES-GCM); beyond it `create` fails with a message. The check holds the restored databases in memory: fine for today's sizes (about 400 MB for the map without staging data); production volumes need a look before launch.

## 6. Non-functional requirements

| Area        | Target                                                                                                                     | Criterion |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- | --------- |
| Security    | No unencrypted personal data on disk; no secret or personal data in output                                                 | AC-NFR-01 |
| Performance | Memory of the tool stays under 300 MB of resident memory with a 512 MB file. Duration is reported, with no limit yet (D-3) | AC-NFR-02 |
| Reliability | An interrupted or failed run never leaves a finished set                                                                   | AC-07     |

## 7. Open items

None. The proposals in 3.2 need approval.

## 8. As built

Written on 2026-12-27, after the acceptance. The behaviour is that of sections 4 and 5, with these additions:

- **Unknown folders and links in `sets/` (4.6).** A link, or a folder not named like a set, can be a backup that somebody renamed or moved. It counts like a set whose manifest cannot be read: `backup:prune` names it, deletes no stored file and exits 1. Expired sets are still removed. A folder named `<set>.partial` stays an unfinished set.
- **Containers of a check (4.3, 4.5).** They carry two labels: the ID of the backup folder and a hash of its real path. Both must match before a leftover is removed, because a copied folder has the same ID. A leftover is not found again after the folder was moved.
- **A lost `.env`.** The check then needs `TOTP_KEY_ID` in the environment. The instruction tells the operator to keep it.
- **Waiting for `pg_dump` (4.4).** Before the next dump the tool waits up to 2 seconds until the connection of the last one has left the server, to stay within seven connections.
- **Evidence (4.5).** Only files of complaints that exist in the backup are compared.

Open remarks: `reviews/backlog.stage1-backup.md`.
