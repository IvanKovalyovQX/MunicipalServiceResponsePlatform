# Acceptance test A: stage1-backup (slice 9a), round 1

**Verdict: ACCEPTED.** No blocker or major defects. Two minor defects.

Black box. Read only `docs/app-core/BACKUP.md`, the acceptance criteria and spec 4.1-4.6, 4.9. System: copy `copy-acc-a`, containers `msrp-bktest-acc-a-pg` / `-s3` (invented data). The first `backup:create` named `msrp-bktest-acc-a-pg` as its source.

## Phase 1: operator following BACKUP.md

| Step | Seen | Exit |
|---|---|---|
| `openssl rand -base64 32`, `mkdir -m 700`, `BACKUP_DIR` | worked | 0 |
| `read -rs` lines, in a pseudo-terminal, zsh and bash, invented values | both export the value, nothing echoed | 0 |
| `backup:create` | set `20261227T133516Z`, 6 databases, 8 files | 0 |
| `backup:check` | 8 proofs `PASS`, duration and age printed | 0 |
| `backup:prune` | removed 0, kept 1 | 0 |

The text covers each point of spec 4.9 and matched what I saw (messages, exit codes, proof names, new-key behaviour of `prune`). The recovery table holds one run with date, set, data, age, duration and result. I did not repeat that run.

Keys: phase 1 used a new backup key and the prepared 2FA key, which equals the value in `.env`.

## Phase 2

| AC | Result | What I did and saw |
|---|---|---|
| AC-01 | PASS (upload part not proven) | All folders 0700, files 0600. Manifest, six dumps, 8 stored files (3 photos x 2, 2 map archives). Output names set, data time, duration, databases, files. Second run: "8 reused", same file names and checksums. Restored `geo` in the check container: `osm_import.object` 0 rows (17 samples), source 3. The data had no unprocessed upload, so "no upload is stored" was not exercised. Exit 0. |
| AC-02 | PASS | 8 `PASS`, `checked.enc` written. `docker inspect` during the run: network `none`, no ports, no mounts, data in tmpfs, log `none`, memory = swap limit, image by digest equal to the source server's. After: container gone, no new volume. Source row counts (all six databases) and bucket object checksums identical before and after. Old sets printed the age warning, exit 0. Emptied system (my own databases truncated, last step): `NOTHING TO CHECK` for Files, Map, Evidence, 2FA key, repeated in the last line, exit 0. |
| AC-04 | PASS (a)-(f) | Each on a fresh copy of the prepared folder: (a) "made with another key (needs id, given id)"; (b) "the manifest is damaged or was altered"; (c) dump and stored file: "<file> is damaged or was altered"; (d) "the backup is incomplete (<file>)"; (e) "identity.dump.enc is damaged or was altered"; (f) `.partial` with `--set`: "incomplete". All name the set, exit 1, folder unchanged. `docker events` for this folder ID: no container created. |
| AC-05 | PASS (a)-(f) | (a) no key and (b) 16-byte key, all three commands: exit 2, names `BACKUP_KEY`, value not printed. (c) key in `.env`, all three, with and without the variable: exit 2; `.env` not modified by the tool; restored by me and compared equal. (d) `check` without or with empty `TOTP_ENCRYPTION_KEY`: exit 2. (e) retention 0, 3651, `abc`: exit 2. (f) `...=msrp-bktest-acc-a-s3 create`: exit 2, names `BACKUP_POSTGRES_CONTAINER`. No set, file or container created. |
| AC-06 (a)(b)(d) | PASS | (a) folder inside the repository, a link to it, a path through a linked parent, a missing folder inside, the repository root: exit 2 "inside the repository". (b) missing and nested missing: exit 2 "does not exist". (d) folder without marker, all three commands: exit 2. Nothing changed or created. |
| AC-07 (assigned part) | PASS | With `lock.sh` holding the table, a second `create`, `prune` and `check`: exit 2 "Another backup command is running", folder unchanged. SIGTERM to my node process: exit 1 "Interrupted", no set, `.partial` or lock. Separately, `pg_dump` itself made to wait for a table lock (seen in `pg_stat_activity` and the process list): SIGTERM and SIGINT both exit 1, no `pg_dump` left in the server container, no leftovers. Ctrl+C to the whole process group of `pnpm backup:create` and of `pnpm backup:check` (during restore): exit 1, no leftovers, no check container. |
| AC-09 | PASS, all three steps | Before any check: `prune` removed nothing, counted 3 old sets, said to run `check`. After checking the 45- and 40-day sets: only 45 removed, exit 0. After the 1-day set passed (plus a stray `.enc` I added): 40 and 35 removed, stray removed, `notes.txt` kept, 1-day set still passes. Damaged manifest of a kept set, and also another key: no stored file deleted, set named, exit 1. Also: newest checked set kept with retention 1; a checked newer set with a damaged stored file causes no removal. |
| AC-10 | PASS | See phase 1. |

## Defects (both minor)

**M1. After an interrupt, a server session of the tool can stay behind.**
1. Start `lock.sh` (lock on `complaint.complaint`).
2. Start `backup:create`; it waits at "counting the rows of complaint".
3. Send SIGTERM to the node process. It exits 1.
4. `pg_stat_activity` still shows `msrp-backup | active | Lock | SELECT count(*) AS count FROM public.complaint`.

It was still there while the lock was held and ends some time after (not measured). No `pg_dump` is left and nothing in the folder, so AC-07 holds.

**M2. `prune` does not say that the checked backup is damaged.**
1. Copy the prepared folder; `check --set 20261226T133357Z` (passes).
2. Change one byte of a stored file.
3. `prune`: it keeps all four sets (correct), but prints "no newer backup has passed the check" and exits 0.

The operator saw that set pass, and is not told that it is now damaged. The advice given (create, check, prune) still leads out of it.

Cosmetic: "older than 1 days".

## Spec issues

None.

## Not checked

- AC-03, AC-08, AC-NFR-01, AC-NFR-02 (not assigned). I only noticed that the `pg_dump` arguments carry no password or address.
- AC-06 (c), (e), full disk, default folder with `BACKUP_DIR` unset.
- AC-07 SIGKILL cases.
- AC-01 with an unprocessed upload present.
- The recorded recovery run on the Kyiv map.

## State left behind

The databases of `msrp-bktest-acc-a-pg` are now empty (used for the "nothing to check" case). The `.env` of the copy is as before. My folders are in `/private/tmp/claude-501/s/779546237886/scratchpad/acc-a/own`. No other containers were changed by me.
