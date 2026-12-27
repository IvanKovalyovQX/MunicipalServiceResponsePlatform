# Risk: stage1-backup (slice 9a), tier Critical

From reading documents and code; nothing was run. `spec.md` was not read. Command names (`backup:create`, `backup:check`, `backup:prune`) are those proposed in `ba-technical.stage1-check.md` section 6.

## 1. Labels

| Label             | Applies | Evidence                                                                                                             |
| ----------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| `auth`            | yes     | Dumps hold password hashes, session and recovery-code hashes, 2FA ciphertext; two keys to guard (D-6)                |
| `pii`             | yes     | All six databases and the processed files; PRV-05, PRV-07, invariant 8                                               |
| `money`           | no      | No billing or quotas                                                                                                 |
| `data-integrity`  | yes     | Six dumps at different moments; `Upkeep.cleanUp` and `sweep` delete objects while the services run; prune deletes    |
| `external-input`  | yes     | `check` and `prune` read a folder that may be damaged or altered                                                     |
| `perf`            | yes     | `geo` about 1.4 GB; 87 to 91 of 100 connections were once in use; the Docker disk is shared with the live PostgreSQL |
| `ui`              | no      | Command line only                                                                                                    |
| `public-contract` | yes     | New commands, settings, exit codes and a backup format that 9b must read                                             |

## 2. Risks

L = likelihood, I = impact (H/M/L). Layers: U = unit, I = integration with disposable containers, M = manual.

| ID  | Risk                                                                                                                                                                                  | L / I | Handling                                                                                                                                                                                                            | Proof                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| R1  | Wrong target. `docker-compose.yml` fixes `name: msrp`, so a worktree or a second checkout reaches the same containers and volumes; package scripts load the shared `.env`             | M / H | Source (container, database address, storage, buckets) comes from configuration and is printed without credentials before work. `create` only reads; `check` never writes to live PostgreSQL or storage             | I                                              |
| R2  | `check` or cleanup removes something it did not create (fixed name, name or label prefix, `compose down`, `volume prune`)                                                             | L / H | Unique name and label per run; remove by the ID that was returned; report leftovers of other runs, do not remove them                                                                                               | I                                              |
| R3  | `prune` deletes the wrong things: wrong or empty folder setting, retention `0`, negative or unreadable, clock jump, symlink, shared file still needed by a kept set                   | M / H | Own marker in the folder; delete only its own name pattern; follow no link; validate the setting (30 days, not a constant); never delete the newest complete set; if a kept manifest cannot be read, delete nothing | U, I                                           |
| R4  | Plaintext stays on disk: temporary dumps, decrypted files, and the scratch database. The PostgreSQL image declares a volume, which `docker rm` without `-v` leaves behind             | H / H | Stream dump to cipher to file; hash decrypted files without writing them; scratch data on tmpfs or removed with its volume; folder 0700, files 0600                                                                 | I                                              |
| R5  | Keys or passwords in the process list or `docker inspect`: `pg_dump` with a database URL, `docker run -e NAME=value`, a key as an argument                                            | M / H | `pg_dump` inside the container over its socket; keys by environment or a protected key file, never as an argument; scratch container with no network and no real password                                           | I, M                                           |
| R6  | Key lands beside the backup, in git, or is generated silently. `ensure-env.mjs` fills every `<generate>` in `.env.example`, which is the same trap as for the 2FA key                 | M / H | No auto-generation of the backup key; refuse a key file inside the backup folder; refuse a backup folder inside the repository                                                                                      | U, I                                           |
| R7  | Personal data in output: `pg_restore`, `psql` and `pg` errors print rows and key values; an uncaught error prints `detail`                                                            | H / H | Output is step, database, count and a fixed code only, including the top-level handler. No child stderr passed through                                                                                              | I (fail a restore on purpose with marker data) |
| R8  | Key lost or wrong: every set is unreadable, and it is found only at recovery                                                                                                          | M / H | Manifest holds a key identifier, never the key; a wrong key fails at once with its own code; instructions say where each key is kept and that old sets need old keys                                                | U, M                                           |
| R9  | Altered or cut backup is accepted: GCM proves data only at `final`, a short tag may be accepted, files can be swapped, removed or added                                               | M / H | 16-byte tag enforced, fresh nonce each time, name bound as associated data, encrypted and authenticated manifest lists every part with size and checksum; names in it cannot leave the folder                       | U                                              |
| R10 | Looks good, cannot be restored: `pg_restore` errors ignored, other PostGIS version, triggers or extensions missing, only new files verified                                           | M / H | Restore stops at the first error; same pinned image as the source; `check` verifies every file of the set, not only the new ones, and all points of section 6 of the technical report                               | I                                              |
| R11 | Passes although empty: wrong database (`*_test`, `*_api` live in the same server), empty bucket, 0 = 0, no 2FA secret to open                                                         | M / H | Exactly the six databases by name; `check` prints counts and says "not checked" rather than "passed" when there was nothing to check                                                                                | I                                              |
| R12 | Dumps of different moments: a complaint refers to a file, category or object that the later dump no longer has; counts taken apart from the dump give false failures                  | M / H | Order `complaint`, `identity`, `catalog`, `geo`, `media`, `notification`, then files; counts from the dump's own snapshot; `check` compares every file a complaint refers to, not only evidence                     | I                                              |
| R13 | A file is removed between the `media` dump and its copy (expiry, release, sweep)                                                                                                      | M / M | Missing object: read the live row again; record it if now removed, otherwise fail. Missing evidence of a closed complaint always fails (invariant 1)                                                                | I                                              |
| R14 | Disk full or interruption leaves a half set taken for the latest one, or `prune` then removes good sets                                                                               | M / H | Manifest written last by rename; no manifest means no set; no prune after a failed create; one lock against two runs; clear non-zero exit                                                                           | I                                              |
| R15 | Interruption leaves `pg_dump` running in the container (ending `docker exec` does not end it), holding locks that block migrations; or leaves the scratch container with all the data | M / M | Forward the signal to the process inside; remove scratch on signal; after a hard kill, the next run names the leftover                                                                                              | I, M                                           |
| R16 | The check fills the Docker disk or memory and stops the user's PostgreSQL                                                                                                             | M / H | Do not copy `osm_import` rows (structure only); free-space check before restore; memory limit on the scratch container                                                                                              | I, M                                           |
| R17 | Backup takes connections the services need, or fails when none is free                                                                                                                | L / M | One database at a time, no parallel dump, tool pool of 1; "too many clients" is a clean failure                                                                                                                     | I                                              |
| R18 | Data outlives its purpose: originals with location data copied, or sets older than 30 days stay because nothing runs `prune`                                                          | M / M | `media-uploads` is never read; instructions say prune runs with create until launch                                                                                                                                 | I                                              |

**For the human (one point):** "never delete the newest complete set" (R3) can keep personal data past 30 days (D-4) if backups stop. Recommended: keep it and warn loudly.

## 3. Specialist passes

| Pass          | Required? | Triggered by              | Focus (narrow)                                                                                                                                                                           |
| ------------- | --------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **yes**   | auth, pii, external-input | R4 to R9 only: leftovers on disk and in volumes, process list and `docker inspect` during a run, output on forced failures, key handling, altered sets; `prune` with links and odd names |
| performance   | **yes**   | perf, data-integrity      | One run on a data set of realistic size, disposable: duration, peak disk and memory, connections used, files streamed rather than held in memory. No load test                           |
| accessibility | no        | no user interface         | none                                                                                                                                                                                     |

## 4. NFR gaps that need a criterion

1. **No personal data or secret outside ciphertext.** After a successful, a failed and an interrupted run, marker values planted in the source (email, complaint text, password) and both keys are found in no output, no process argument, no file of the backup folder, and no leftover volume or temporary folder.
2. **A failure is never a success.** With a wrong key, one changed byte, a missing part, a full disk or a kill: non-zero exit, no set counted as complete, earlier sets unchanged, and every container and volume that existed before is still there.
3. **Bounded use of shared resources.** At most 2 connections to the source at a time; duration and size of one full run are printed and recorded (no time limit yet, D-3).

## 5. Testing without touching `msrp-*-1`

- Own throwaway PostgreSQL (same image) and storage containers, names and labels with a run marker, random or no published ports, buckets of their own, synthetic data with marker values, own keys and backup folder outside the repository.
- The compose file cannot simply be started twice: its name is fixed and the RabbitMQ, Redis, storage and mail ports are fixed. Do not use it.
- The tool must therefore accept its source from settings. Testers pass their own env file and do not use a package script that loads the repository `.env`, where a missing variable would fall back to the shared stack.
- Never: `pnpm infra:up` or `infra:down`, `compose down`, any `docker ... prune`. Remove containers and volumes one by one by ID.
- List containers and volumes before and after; the difference must be empty. Disk-full is tried on a small dedicated volume or tmpfs, never by filling the Docker disk.

## 6. Exploratory charters (human, command line, disposable set-up)

1. Explore `backup:check` with a copy of a good set, changing one byte, deleting one file, renaming two files and using a wrong key, to discover whether any of these still passes or fails with an unreadable message.
2. Explore `backup:create` and `backup:check` with Ctrl-C at different moments, then `docker ps -a`, `docker volume ls` and the backup folder, to discover leftovers and half sets that look complete.
3. Explore a running backup with `ps -axww` and `docker inspect` in a second terminal, to discover a password or key in plain sight.
4. Explore the instructions by following them alone, with only the backup folder and the keys from the password manager, to discover a missing step, setting or key that would stop a recovery.
5. Explore `backup:prune` with a copy of the backup folder holding old and new sets, a note of your own, a link to another folder and a retention of `0`, to discover anything removed that should have stayed.

## 7. After comparing with the specification (orchestrator, 2026-12-27)

- R1, R11, R15 and R16 were not covered and are now in `spec.md` 4.2, 4.4, 4.3 and 4.5.
- Gap 3 asked for at most 2 connections. The specification uses up to 7 for the time of the dumps (P-4), measured by AC-NFR-02.
- R2 asked to only report leftovers of other runs. The specification removes a leftover check container that carries the random ID of the same backup folder, while holding the lock: otherwise restored personal data would stay in memory.
- R13: a missing needed file always gives exit 1 and a set that never passes the check (P-6).
