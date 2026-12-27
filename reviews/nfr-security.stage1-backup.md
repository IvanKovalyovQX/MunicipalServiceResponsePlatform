# Security pass: stage1-backup (slice 9a), round 1

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. Minors: 7.

## Scope and set-up

- risk.md R4 to R9 and charter 3; AC-NFR-01, AC-04, AC-05, AC-06.
- Own disposable system only: `msrp-bktest-sec-pg`, `msrp-bktest-sec-s3`, the working copy `scratchpad/copy-acc-sec` (its `tools/backup/src` is identical to the repository's) and copies of the prepared backups. The first printed source line named `msrp-bktest-sec-pg`.
- Command line only. No dependency or static scan was run.

## AC results

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-01 | PASS | See below. Two edge cases outside test data D: F2, F4 |
| AC-04 (a to f) | PASS | Every altered set exits 1 with a `Refused:` message naming the set, and `docker run` was never called (logged by a PATH wrapper) |
| AC-05 (a to e) | PASS | Exit 2, setting named without its value. (c) was run through `main({envFile})` with a file holding the key line, not by editing `.env` |
| AC-05 (f) | NOT RUN | No second PostgreSQL server of my own. A missing container and a mixed-up database address were refused with exit 2 |
| AC-06 (a to e, disk full) | PASS for the stated cases | Repository path directly, through a symlink, `..` and different letter case refused. Missing, read-only, foreign-file and group-writable folders refused. A 20 MB disk image gave `the backup disk is full`, exit 1, no set left. One other path form gets through: F3 |
| AC-06 default folder | NOT RUN | The copy's `.env` sets `BACKUP_DIR` |

### Checks behind AC-NFR-01 and R4 to R9

- **Process list and child environment.** `ps -axww` sampled during `create` and `check`, plus a wrapper that logged every `docker` call: no key, password, connection string or canary in any argument. The `docker` children get only `PATH`, `HOME`, `LANG`, `TMPDIR` (the wrapper shell adds `PWD`, `SHLVL`). `git` gets the keys: F1.
- **Check container** (`docker inspect`, inside, `docker diff`): network none, no ports, log driver none, memory equals memory plus swap, data on tmpfs at `/var/lib/postgresql`, `Mounts` empty (no anonymous volume), only the socket files in the writable layer, environment holds no secret.
- **Disk.** During dumps (held at `geo` by a table lock) every file in the `.partial` set is 0600 with the encrypted header, the folder 0700. After success, failure, SIGTERM and SIGKILL, every file except marker and lock starts with the encrypted header. Scans of the backup folder, the temporary folder, `reviews/`, `tools/`, `docs/` and the logs found neither key. No canary or `PGDMP` in the backup or temporary folders. Photo bytes were not searched for separately.
- **Forced failures:** wrong storage secret, storage down, wrong database port and password, wrong container, wrong bucket, `pg_dump` backend terminated, restore error on a row holding `canary-text` (a check constraint), check with 512 MB against a 337 MB table. No message or output quoted data, a key, a password or a connection string.
- **Interruption.** SIGTERM and SIGKILL during `pg_dump` leave no `pg_dump` in the server container. The next `create` removes the lock and the `.partial` set. SIGTERM during restore removes the check container. After SIGKILL the container stays (data in memory) and the next `check` removes it.
- **Altered sets.** Refused: flipped byte in manifest header, version, body and tag; manifest cut, emptied, extended; dump or stored file changed or cut; stored file deleted or swapped; dumps swapped; dump from an older set; set renamed to a newer date; content of an older set under a newer name; `.partial` set; symlinked manifest, dump, file, `files/`, `sets/`. A `checked.enc` copied to another set is not believed by `prune`. A damaged manifest or wrong key makes `prune` remove no stored file.
- **Links and odd names.** Symlinked sets, marker, `.lock`, `checked.enc.partial` and foreign files: nothing outside was deleted or changed, `notes.txt` and `own.txt` stayed. Exception: F1's neighbour F5 (`.lock.<pid>`).
- **Encryption as built** (code reading): AES-256-GCM, 32-byte key, per-file HKDF key with a random 16-byte salt, random 12-byte nonce, tag length fixed at 16, header and role authenticated, stored hashes in an authenticated manifest verified before anything is restored. No weakness found. Deleting the newest set entirely cannot be detected; `check` prints the set name and data age.

## Findings

All are minor.

### F1. `git` inherits the backup key and the 2FA key

- **Where:** `tools/backup/src/create.ts`, `gitState` (`run('git', ..., { cwd })` with no `env`).
- **Reproduce:** put a wrapper named `git` first in `PATH` that logs variable names, run `backup:create`. It receives `BACKUP_KEY` and `TOTP_ENCRYPTION_KEY`.
- **Severity:** minor. Exploiting it needs control of `PATH` or of the repository's git configuration (`git status` can start configured programs), and either already allows changing the tool itself. No output or file received the keys.
- **Fix:** pass the reduced environment that the `docker` children get.

### F2. A malformed database address prints the password

- **Reproduce:** set `COMPLAINT_DATABASE_URL=postgres://bk_owner:12/sentinelPW@127.0.0.1:1/complaint` (an unencoded `/` after digits) and run `backup:create`. The output is `Source: ..., databases sentinelPW@127.0.0.1:1/complaint, ...`. The same text is also given to `psql -d` as a process argument.
- **Severity:** minor. It needs a broken setting with which the services would not connect either.
- **Fix:** before printing, refuse an address whose database name contains `@`, `:` or `/`.

### F3. The repository check is passed through `/System/Volumes/Data`

- **Reproduce (macOS):** make an empty 0700 folder inside the repository, run `BACKUP_DIR=/System/Volumes/Data<its absolute path> pnpm backup:create`. Exit 0, the backup is written inside the repository.
- **Severity:** minor. An operator is very unlikely to type this path, and the files are encrypted.
- **Fix:** compare device and inode of the folder's ancestors with the repository, instead of path text (`backup-folder.ts`, `factsOf`).

### F4. Copies of one backup folder stop each other's check

- **Reproduce:** copy a backup folder (`BACKUP.md` section 3 advises copies). Start `check` on the original and, 3 s later, on the copy. The second prints `Removed 1 containers of a check that did not end properly`; the first exits 1 with `Failed: counting the restored rows (ChildError)`.
- **Severity:** minor. No false pass and no loss, but a misleading failure and message.
- **Fix:** put the folder's real path (hashed) into the container label along with the ID.

### F5. The lock's temporary file follows a symbolic link

- **Where:** `adapters/lock.ts`, `writeFile(own, ...)` for `.lock.<pid>`.
- **Reproduce:** plant `.lock.<pid>` links to a file outside the folder for a range of coming process IDs, run `backup:prune`. The outside file now holds the process ID instead of its content.
- **Severity:** minor. It needs write access to a folder that only the owner may write to (or a folder brought from elsewhere) and a guess of the ID.
- **Fix:** write with `flag: 'wx'` under a random name.

### F6. Too little memory does not give the documented message

- **Reproduce:** add a table of about 340 MB to a source database, `create`, then `check` with `BACKUP_CHECK_MEMORY_MB=512`. Output: `FAIL Databases: complaint does not restore: exit code 1`. `pg_restore` reports `server closed the connection unexpectedly`.
- **Expected:** `BACKUP.md` section 5 promises `there is no space left. For a check, raise BACKUP_CHECK_MEMORY_MB`.
- **Fix:** name the memory setting also when the server connection is lost during a restore.

### F7. Existing `files/` and `sets/` with open permissions are accepted

- **Reproduce:** `chmod 777 files sets` in a backup folder, run `backup:create`. Exit 0, the modes stay.
- **Severity:** minor. The folder was changed by hand, contents are encrypted and alteration is detected.
- **Fix:** refuse or tighten them, as for the folder itself.

## Notes, not findings

- After SIGTERM or SIGKILL while `create` waits for a table lock in the counting step, one `msrp-backup` server session was still there about 2 s later. It ends when the lock is released or after 60 s.
- From code reading, not run: `prune` does not see a set folder that was renamed or replaced by a link, so it can remove stored files that only such a set lists. `BACKUP.md` tells the operator not to move files in the folder.

## Not covered

AC-05 (f) with a real second server; the default folder; SIGQUIT; power loss and flushing to disk; a hostile manifest made with the real key (parsing was read, not attacked); TOCTOU between verification and restore; dependency audit and static analysis; Linux.

## State left behind

The test constraint, function and filler table were removed from the source database. No check container or mounted image is left. My own database and storage containers still run (I did not start them). Scratch files remain in `scratchpad/sec/w` (including a test restore log) and an empty-by-content fixture folder `scratchpad/copy-acc-sec/nfr-inside` (it holds one encrypted backup), because the guard does not allow deleting.
