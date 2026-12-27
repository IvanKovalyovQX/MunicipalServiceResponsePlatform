# Acceptance report B (validation and impact): stage1-backup, slice 9a, round 1

Latest verdict: round 2, **ACCEPTED** (see "Round 2" at the end). The text below up to that section is the round 1 report.

Verdict: **REJECTED**. 1 blocker, 1 major, 5 minor.

The normal daily journey works. The rejection is about two realistic side paths: tidying or keeping a set folder, and checking a copy of the backup folder.

## 1. Environment under test

- Working-tree code, copied to `$S/copy-acc-b` (`tools/backup/src` is identical to the repository). `S=/private/tmp/claude-501/s/779546237886/scratchpad`.
- Disposable PostgreSQL and storage `msrp-bktest-acc-b-pg` / `-s3`. The first `backup:create` printed `msrp-bktest-acc-b-pg` as its source.
- Check memory 1024 MB (4096 MB default in the disaster run).
- No shared `msrp-*-1` container and no repository `.env` was used.

## 2. Validation (operator journeys)

| Journey | Completed | Notes |
|---|---|---|
| Daily use: create, check, prune, with files and rows changed between runs | Yes | Every set kept by prune passed its own check, except one made while my own fixture was inconsistent. That one was correctly reported as missing files and never passed. |
| Damage: altered manifest, altered dump, swapped dumps, set renamed to another time, altered stored file | Yes | Refused each time with the set name, and no container left. The next `create` copied the damaged stored file again and the new set passed. |
| Ctrl+C and SIGTERM through `pnpm` | Yes, with D-5 | Exit 1, no lock, no `.partial`, no check container, no new dangling volume, no `pg_dump`. The next command worked. |
| `prune`: note, link, `.partial`, retention 0 / abc / 3651 / 1, wrong key | Yes, except D-1 | Foreign notes and links stayed. A wrong key removed nothing and exited 1. |
| Disaster: backup folder and two keys, no source | Yes, after adding `TOTP_KEY_ID=1` (D-3) | All eight proofs passed, both with the variable in the environment and with a `.env` holding only that line. |

## 3. Impact regression

| Area | Result |
|---|---|
| Root scripts `backup:*` through `pnpm` | Exit codes 0, 1, 2 and signals pass through |
| Root `test:integration` chain and CI change (dry run of turbo) | `backup` is excluded from the grouped run and runs once on its own. The other packages are still selected. |
| `typecheck` and `test:unit` tasks for `backup` | Picked up by turbo (dry run) |
| `docker compose ... config` with `.env.example` | Exit 0. The pinned digest equals the local `imresamu/postgis:18-3.6` (arm64 locally; the multi-platform index was not checked). |
| `pnpm install --frozen-lockfile --lockfile-only` (in the copy) | Passed |

No regression found. No test suite was run.

## 4. AC cross-check (only what the journeys touched)

| AC | Result | Evidence |
|---|---|---|
| AC-01 | PASS (partial) | Sets written, unchanged files reused |
| AC-02 | PASS (partial) | Eight PASS lines, `checked.enc` |
| AC-04 | PASS (b, c, e, f) | `Refused:` messages with the set name |
| AC-05 | PASS (retention value, missing `TOTP_KEY_ID` only) | Exit 2, setting named |
| AC-07 | FAIL for a copied folder (D-2). Signal parts PASS. | See D-2 |
| AC-09 | PASS as written. See D-1 and SPEC-ISSUE-1. | Retention rule behaved as stated |
| AC-10 | PASS on the normal path. Disaster gap D-3. | |

## 5. Defects

### D-1 (blocker: data loss): `prune` deletes the files of a set whose folder was renamed or linked

Workflow: prune; charter 5. Exit 0, no warning, default retention, nothing expired.

Steps:
1. Have set `A` holding a file that newer sets no longer list (here: an owner removed a photo after `A`), and a newer set `B`.
2. Keep `A` aside under a label: rename `sets/A` to `sets/A-before-update` (the same with `sets/A copy`).
3. Run `pnpm backup:prune`. Output: `Backups removed 0, kept 1. Stored files removed 2`.
4. Give the folder its old name again and run `pnpm backup:check --set A`.

Actual: `Refused: the backup is incomplete (<hex>.enc). Set A`. The whole set can no longer be checked and its files are gone for good.

The same happens when `sets/A` is moved to another place and replaced by a symbolic link (observed: `Stored files removed 2`).

Expected: a good backup is never lost silently. For example, `prune` removes no stored file while `sets/` holds anything it does not recognise, and names it.

Why it matters: labelling a set before an update is a natural action. `BACKUP.md` forbids deleting or moving single files, not renaming a set folder. A renamed set does not open under its new name, so the operator gets no hint until `prune` has already run. The orchestrator may judge the trigger rare enough to call this major; by the given scale it is data loss.

### D-2 (major): a check of a copied backup folder kills the check running on the original

Workflow: create and check, then "copy the whole folder to another place" (`BACKUP.md` section 3). The copy has the same folder ID, but its own lock.

Steps:
1. Copy the backup folder with `cp -R`.
2. Start `pnpm backup:check` on the original.
3. About 3 s later start `pnpm backup:check` with `BACKUP_DIR` set to the copy.

Actual: the second run prints `Removed 1 containers of a check that did not end properly` and passes. The first ends with `Failed: counting the restored rows (ChildError)`, exit 1.

Expected: each run finishes, or one is told that another check is running. A check removes no container of a live run (AC-07: "removes that container and no other").

The result for a good backup is wrong and the message does not say what happened. If the kill lands during a restore, I infer from `check.ts` that it may be reported as "does not restore", which also removes `checked.enc`; I did not observe this.

### D-3 (minor): a recovery from folder and keys alone stops on a setting the instruction never names

No `.env`, `BACKUP_DIR` and both keys set: `pnpm backup:check` gives `TOTP_KEY_ID is not set`, exit 2. `BACKUP.md` does not mention `TOTP_KEY_ID`, neither as a thing to keep nor in the settings table. With `TOTP_KEY_ID=1` (the value in `.env.example`) everything passes. Suggested: one line in section 1 or 4.

### D-4 (minor): a wrong `TOTP_KEY_ID` is reported as a wrong key

`TOTP_KEY_ID=2` with the correct key gives `FAIL 2FA key: 1 of 1 secrets do not open with the given TOTP_ENCRYPTION_KEY`. The set also loses `checked.enc`. In a disaster the operator would conclude that the kept key is bad. Expected: say that the stored secrets carry another key ID.

### D-5 (minor): after Ctrl+C on a locked table, the row count stays running on the server

Steps: run `$S/acc-b/lock.sh`, then `pnpm backup:create`, then Ctrl+C while it waits. The tool exits 1 at once, but `SELECT count(*) ...` still waits on the server more than 10 s later (seen twice). It was gone after the lock was released; I expect the 60 s lock timeout to end it otherwise. No folder or container leftovers. AC-07 names only `pg_dump`, which was absent.

### D-6 (minor): a lock naming a live process ID cannot be cleared by following the instruction

`.lock` containing `1` (a stale lock after a reboot, or in a folder copied from another computer, whose PID happens to be in use) gives `Another backup command is running`, exit 2, for every command. `BACKUP.md` says only to wait, and that a crash is handled by itself. It never says that `.lock` may be deleted.

### D-7 (minor, usability): messages that lead the operator the wrong way or nowhere

- `prune` with a wrong key first says "no newer backup has passed the check ... Run: pnpm backup:create". Following it with the same wrong key makes a set under that key, and after a check the expired good sets are removed.
- `create` with a key other than the one of the existing sets says nothing about it. It silently copies every file again (`0 reused`, 420 MB here).
- A set with a damaged manifest makes every `prune` exit 1 and keep all stored files. Neither the message nor `BACKUP.md` says whether that set folder may be removed.

Severity count: 1 blocker (D-1), 1 major (D-2), 5 minor (D-3 to D-7).

## 6. SPEC-ISSUEs and concerns

- SPEC-ISSUE-1: AC-09 and spec 4.6 say that stored files listed by no set are gone, and that anything else in the folder stays. Neither says what an unrecognised or linked folder in `sets/` means for the files. The code follows the letter and loses them (D-1).
- SPEC-ISSUE-2: spec 4.3 removes leftover containers by folder ID "while holding the lock". A copied folder has the same ID and a different lock, so the lock does not protect (D-2).
- SPEC-ISSUE-3: AC-10 stops at create, check and prune on the source computer. No criterion covers proving a backup after the loss of `.env` (D-3).
- Concern: `BACKUP.md` leaves these open for a disaster: what must be installed (Node, `pnpm install`, Docker, network for the database image), that the folder must be found through `BACKUP_DIR`, and which code version to use.

## 7. NOT RUN

| Item | Reason |
|---|---|
| Full disk, read-only or repository-internal folder | Tester A scope |
| Disk without Unix permissions (exFAT) | No such disk. Such a folder may be refused as writable by others; worth a manual check, since the instruction recommends an external disk. |
| Ctrl+C in the middle of `prune` deletions | `prune` ends in well under a second here. Signals arrived only after its work. |
| SIGTERM while `pg_dump` itself waits for a lock; SIGKILL of `create` | Not reached; AC-07 is Tester A's |
| Closing the terminal (SIGHUP) | Not reached |
| Default folder `~/msrp-backups` | Not reached |
| Clean clone with image pull; the CI job on GitHub | Not available locally |
| Typing the `read -rs` key commands by hand | Keys came from `keys.sh` |
| Charter 3 (secrets in process lists) | Belongs to the security pass |

## 8. Notes on method and leftovers

- The pipeline guard blocks `mv` and `rm`. Renamed, deleted and damaged cases were therefore built as new folders with `cp`, leaving files out or changing names and bytes, all under `$S/acc-b/own`.
- My first `create` added one set (`20261227T134205Z`) to `$S/acc-b/backups`.
- My source now differs from data D: media rows `1111...` and `2222...` (with a 400 MB object) added, row `504c7787...` deleted.
- `$S/acc-b/own` holds several GB of copies and can be deleted.
- Helper script: `reviews/acceptance-state/stage1-backup/tester-b-signal.mjs`.

---

# Round 2 (narrow retest of D-1 and D-2)

Verdict: **ACCEPTED**. 0 blockers, 0 majors, 1 new minor. D-1 and D-2 are fixed.

## R2.1 Environment

- `$S/copy-acc-b2` (`tools/backup/src` identical to the repository), `msrp-bktest-acc-b2-pg` / `-s3`. The first `backup:create` printed `msrp-bktest-acc-b2-pg` as its source. Check memory 1024 MB.
- `BACKUP_DIR` was always a folder under `$S/acc-b2`. No browser.

## R2.2 D-1: fixed

Set A = `20261226T135819Z`, newer set B made after one media row was deleted from my source, so that 2 of the 8 stored files are listed by A only. `mv` is blocked, so renamed and restored states were built with `cp` into new folders (the restored folder takes the files that survived `prune`).

| `sets/` holds | `backup:prune` | Stored files | A under its old name, `check --set A` |
|---|---|---|---|
| `A-before-update` | names it, `Stored files removed 0`, exit 1 | 8 of 8 | 8 PASS, exit 0 |
| `A copy` | names it, removes 0, exit 1 | 8 of 8 | 8 PASS, exit 0 |
| link `A` to the moved set | names it, removes 0, exit 1 | 8 of 8 | 8 PASS, exit 0 |
| `A.partial` | removes 2, exit 0 (unfinished backup, as claimed) | 6 | n/a |
| `.DS_Store`, `note.txt` (plain files) | removes 2, exit 0, both files stay | 6 | n/a |

With expired sets beside an unknown folder `keep-me`: the two expired sets were removed as before, stored files removed 0, exit 1, `keep-me` stayed, and `check` (exit 0) and `create` (exit 0) still worked.

## R2.3 D-2: fixed

| Scenario | Result |
|---|---|
| Check of original, check of copy started about 1.5 s after its container appeared | Two containers with different place labels at once; both passed, exit 0 |
| Reverse order | Same: both passed, exit 0 |
| SIGKILL (137) of a check of the original, then a check of the copy | Copy passed, exit 0; the leftover container was not touched |
| Then a check of the original, `BACKUP_DIR` given through a link with a trailing slash | `Removed 1 containers of a check that did not end properly`, passed, exit 0, no container left |

## R2.4 Regression and AC

| Item | Result |
|---|---|
| AC-09, clauses 1 and 2 (45 and 40 days passed, 35 and 1 day not; then 1 day passed) | PASS. First `prune` removed only the 45-day set, with the warning, exit 0. Second removed the 40- and 35-day sets, exit 0. The 1-day set passed again. `notes.txt` and a link in the backup folder stayed. All sets listed the same files here; removal of unlisted files was seen in R2.2 (8 to 6). |
| AC-09, clause 3 (damaged manifest of a kept set) | PASS: set named, no stored file removed, exit 1 |
| AC-07, leftover container | PASS (R2.3). The other clauses of AC-07 were not rerun. |
| `BACKUP_RETENTION_DAYS=0` | Setting named, exit 2 |
| `check` with another key | `Refused: ... another key`, set named, exit 1 |
| `check --set keep-me` | `--set must be the name of a backup`, exit 2 |

## R2.5 New finding

### N-1 (minor, usability): "move it out of there" does not say that this gives up the backup

Message: `"<name>" in the folder of the backups is not known. If it is a renamed backup, give it its old name back. If not, move it out of there`.

Steps: move a renamed set `A-before-update` out of `sets/` (tried: into the backup folder itself), then `backup:prune`.
Result: `Stored files removed 2`, exit 0; with A put back, `check --set A` gives `Refused: the backup is incomplete (<hex>.enc)`, exit 1.

This follows `BACKUP.md` section 3 (do not move a single backup), so it is not a D-1 regression. But the operator may not know the old name (the label can have replaced it). For the link case the name shown is already the right one, so "give it its old name back" does not apply and "move it out" reads as the remaining choice, which then loses the files of the set behind the link. Suggested: say that moving a backup out lets `prune` remove its photos, and say "link" when it is a link.

## R2.6 Not checked

- D-3 to D-7: not retested.
- AC-07: second command while one runs, SIGTERM, SIGKILL of `create`.
- A Finder alias in `sets/` (a plain file, so by the code it would not block `prune`); a set folder moved deeper than one level or to another disk without a link.
- A backup folder that was itself moved or renamed between the SIGKILL and the next check. By the code the leftover would then not be found (the label holds the path); AC-07 speaks of the same folder.
- `prune` removal of a set through a real rename on the same folder (`mv` blocked for me, see R2.2).

## R2.7 Leftovers

`$S/acc-b2/own` (scratch copies) can be deleted. One media row (`d834b3b7...`) was deleted from my disposable source. No check container of my folders and no tool process was left. Helpers: `reviews/acceptance-state/stage1-backup/tester-b-r2-{d1,d2,reg}.sh`.
