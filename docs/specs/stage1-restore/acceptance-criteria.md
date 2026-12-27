# Acceptance criteria: stage1-restore (slice 9b-1)

Terms and messages are those of `spec.md`. Tests use throwaway PostgreSQL, storage, RabbitMQ and service processes of their own, temporary folders and test keys, never the `msrp-*-1` containers. "Empty system" is defined in spec 4.2.

**Test data "R":** residents A `backup-canary@example.org` and B `restore-stays@example.org`, both confirmed with passwords; staff "Canary Executor" (executor) and a platform admin, both with 2FA under key K1, and a portal admin; an `OPEN` complaint of A with the description `canary-text restore` and one photo, not yet moderated; B's `CLOSED` complaint with one evidence photo, and one `READY` video, to which A is subscribed; a published map; `complaint_number` last value 100007. **Set S** is a backup of R with backup key B1 that passed `backup:check`.

## AC-01 The platform works again (P1) ← NFR-07, invariant 1, D-07, D-15

- **Given** S, `BACKUP_KEY=B1`, K1 with its ID in `.env`, and an empty system with no service running
- **When** the operator runs `pnpm backup:restore --set S`, types `S`, starts the services and waits until they answer
- **Then** before asking, the output named container, databases, storage host, buckets, `S`, its data time and `Everything after <time> UTC will be lost`; the exit code is 0 and the output gives the duration and the next steps
- **And** the map file without any credential, and B's evidence photo and the video through their signed links, answer a full and a range request with the right content type and the same bytes as before, also after a file clean-up run; a media file cannot be read without a link; B and, with password and authenticator code, the executor sign in; a new complaint of B with a photo is moderated, taken, closed with evidence, and B receives the closing email

## AC-02 Only an empty, stopped system, and only when confirmed (P1) ← NFR-07, D-02, D-07, D-10, D-15

- **Given** S and, one case at a time: (a) one of the six databases has a table; (b) the media bucket holds one object; (c) `complaint-service` runs; (d) a connection to `identity` is open while no port answers; (e) `media.events.dlq` holds one message; (f) an empty system where the operator types `yes`; (g) the command without `--set`; (h) a restore of the same target from another backup folder is running; (i) the message broker does not answer
- **When** `pnpm backup:restore --set S` runs (g: without it)
- **Then** each run exits 2 with the message of spec 4.2 that names the cause (g: the usage), no option of the command changes this, and databases, buckets and queues are as before

## AC-03 A bad backup or a wrong key is refused (P1) ← NFR-07, invariant 1, D-12, D-13

- **Given** an empty system
- **When** the restore runs with (a) a set whose check failed because the evidence row of B's complaint had been deleted; (b) S with one byte of a stored photo changed; (c) another backup key; (d) a key K2 under ID `1` in `.env`, and K1 in `.env` while K2 is exported in the shell; (e) the same with `--lost-2fa-key`; (f) a set that holds a migration unknown to the checkout
- **Then** (a) to (d) and (f) exit with the code and message of spec 4.2, before the name is asked for, and write nothing
- **And** (e) restores with exit 0 after the typed name; no code of an authenticator that was set up before is accepted, and the sign-in fails without a server error, until `staff:reset-admin-2fa` and a new setup of that admin
- **And** when a closed complaint has no evidence in the restored data although the set passed the check, the run exits 1 and the restored databases cannot be connected to

## AC-04 Deleted accounts stay deleted (P1) ← PRV-07, D-09, D-11, P-8

- **Given** (a) a set in which `identity` has A deleted and `complaint`, `media` and `notification` still know A, the event marked as published; (b) an older set in which A is not deleted, made on databases one migration behind the code, while a newer finished set records that A was deleted at time T, and that C, who registered after the older set, was deleted too
- **When** the set is restored, the services start, and `pnpm backup:verify --set <name>` runs
- **Then** `verify` exits 0 (`Verified: ... unlinked, no file hangs`), within 5 minutes of the start at the latest; A cannot sign in; A's address is stored in no database and can be registered again; A's complaint is still public as before and linked to nobody; A is subscribed to nothing and gets no email
- **And** in (b) the deletion time of A is T, the ID of C is saved with its deletion time and nothing else, all databases have the migrations of the code, and the output named the newer set as the source of the list
- **And** `verify` run before the services start exits 1 with the `Not finished:` message, and changes nothing

## AC-05 No old session, step or link works (P1) ← NFR-07, D-03, D-12

- **Given** S made while B and the executor are signed in, the platform admin has passed the password step but not the code, B holds an unused password-reset link, an approved staff member without a password an unused set-password link, and a password-reset email of a third resident still waits to be sent
- **When** S is restored and the services start, and these cookies, the step and the links are used before they would expire
- **Then** each protected request answers 401, the second step and both links are refused, and the waiting email is not sent
- **And** B signs in again with the old password and can request a new reset link that works

## AC-06 Events between the snapshots take effect, once (P2) ← NFR-07, STF-06, CMP-02, P-3

- **Given** a set where, each sent event being marked published: (a) a video is `PROCESSING` in `complaint` and `READY` in `media`; (b) the executor is blocked in `identity` but holds a complaint in progress in `complaint`; (c) a photo is `PROCESSING` in `media` and `complaint`, its upload not in the backup; (d) an event that `complaint` had already applied
- **When** it is restored and the services start
- **Then** within 5 minutes (a) the file is `READY` and the complaint can be moderated; (b) the complaint is back in the queue and the executor cannot sign in; (c) the file is `FAILED`, the complaint stays valid and its author sees this; (d) no status, log entry or file changes a second time
- **And** `verify` exits 0

## AC-07 Emails: at most 24 hours old (P2) ← NOT-07, D-04, P-2, P-3

- **Given** a restore at time N and a set with: waiting complaint emails created at N-23h and N-25h; a closing event 2 hours old that `complaint` marked published and `notification` never received; an email already `SENT` whose event is 2 hours old; an unpublished complaint event 30 hours old
- **When** the set is restored and the services start
- **Then** the mail stub receives exactly one email for the N-23h row and one for the unreceived closing, and none for the N-25h row, the sent one or the 30-hour event
- **And** the output gives the number of waiting emails cancelled and of email events that will not be sent

## AC-08 Complaint numbers are never given twice (P2) ← D-08, DF-07, SLA-02

- **Given** S (last number value 100007) and no newer set
- **When** it is restored and B submits a complaint
- **Then** its number is 110008
- **And** when a newer readable set records the value 100500 and S is restored into another empty system, the first number is 110501
- **And** an open complaint of S whose deadline passed before the restore keeps its deadline and is marked as priority within one overdue run, with one log entry

## AC-09 An unfinished restore cannot be used and can be repeated (P2) ← NFR-07, D-14, P-5

- **Given** restores of S into empty systems that are stopped (a) with `SIGTERM` while a database is restored; (b) with `SIGKILL` while files are copied; (c) with `SIGKILL` after some but not all six databases have their real names; (d) with `SIGKILL` when all six have their real names and not all are open
- **When** a client connects to the databases that the services use, or `pnpm db:migrate` runs
- **Then** at least one of the six cannot be connected to, so the platform cannot be started as restored; (a) exited 1 with `The restore is not finished. Run the same command again`
- **When** the same command then runs again
- **Then** it exits 0 and the result equals that of an uninterrupted restore (rows, files, numbers); in (d) it only opens the databases and deletes nothing; and no temporary database, marker, `pg_restore` process or check container remains
- **And** when, before the repeat, somebody has put an object into a bucket that S does not list, the repeat exits 2 with the "not empty" message, and this object is still there

## AC-10 The operator's instruction (P3) ← NFR-07, D-02, D-03, 9a D-6

- **Given** a person with the repository, a backup folder, both keys and `docs/app-core/BACKUP.md` only, on a disposable copy
- **When** the person follows it: keeps the old data of a damaged copy aside, restores, starts, verifies
- **Then** every `backup:` command succeeds as written, and the steps that name the Docker project or its volumes succeed with the names of the disposable copy; a step that was not run as written is named beside the recovery test; the old data is still in the volumes kept aside; the text covers sections A to F of spec 5.8, and its table of recovery tests has one restore with date, set, data age, duration and result of `verify`
- **And** `ARCHITECTURE.md`, `app.md` and `REQUIREMENTS.md` (NOT-07) hold the sentences of spec 5.7

## AC-NFR-01 Nothing personal or secret leaks (P1) ← NFR-07, PRV-05, invariant 8

- **Given** R with its canary values, keys B1 and K1
- **When** `restore` and `verify` run, including a refusal, an interrupted run, a `pg_restore` failure on a row that holds a canary, and a database address with an unencoded `/` in its password
- **Then** no output, server log of the target, process argument, setting of a container that the tool creates, or environment of a child process of another program (`git`, `docker`) holds `backup-canary@example.org`, `Canary Executor`, `canary-text`, B1, K1, a password, its encoded form or a piece of it of 6 characters or more, or a connection string
- **And** the tool writes no unencrypted dump, account list or file of the backup to disk outside the target databases and buckets

## AC-NFR-02 Large files and reported time (P3) ← NFR-07, 9a D-3

- **Given** S plus one `READY` video of 512 MB, checked
- **When** it is restored
- **Then** the exit code is 0, the peak resident memory of the tool's process stays under 300 MB, the restored video has the same SHA-256, and the output gives the total duration
