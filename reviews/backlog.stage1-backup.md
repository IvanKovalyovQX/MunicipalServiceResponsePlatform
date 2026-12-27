# Backlog: stage1-backup (slice 9a)

Minors of code review round 1. Details and places: `reviews/code-review.stage1-backup.md`. None blocks the slice.

| # | Remark |
|---|---|
| 1 | If the last flush of a folder fails after the rename, `undo` deletes stored files of a set that looks finished |
| 2 | **Fixed in 9b-1.** `git` is started with the whole environment, including `BACKUP_KEY` |
| 3 | **Fixed in 9b-1.** After a crash, a reused process ID can block the folder; `BACKUP.md` names no way out |
| 4 | The lock needs hard links, which exFAT and FAT do not have, while `BACKUP.md` suggests an external disk |
| 5 | **Fixed in acceptance round 1.** A copied backup folder keeps its ID, so checks of copy and original at the same time can remove each other's container |
| 6 | An interrupted `prune` says "Nothing was finished", although some sets may be gone |
| 7 | The first run does not flush the backup folder itself |
| 8 | No test makes Rows or Migrations fail; the trigger of `staff_audit_log` is not covered |
| 9 | "Never more than seven connections" is counted only while a dump is held (the new test with seven free connections covers the whole run) |
| 10 | **Fixed in 9b-1.** (Round 2) A failed test can leave the tool running: stop every started child when the `World` closes |
| 11 | (Round 2) The sample of 8 connections has a second possible cause: parallel workers of PostgreSQL during `count(*)`, which are no client connections. The cause stays unconfirmed; the wait for `pg_dump` is safe and stays |
| 12 | (Tester A) After an interruption while rows are counted behind a table lock, the server session of the count stays until the lock is released |
| 13 | (Tester A) When the newest checked backup was damaged later, `prune` rightly keeps everything, but says only "no newer backup has passed the check" and exits 0; it should name the damaged backup |
| 14 | (Tester A) The message can read "older than 1 days" |
| 15 | **Fixed in 9b-1.** (Security F2) A malformed database address with an unencoded `/` in the password shows the tail of the password in the `Source:` line and as an argument of `psql` |
| 16 | (Security F3) `/System/Volumes/Data/…` as `BACKUP_DIR` (another macOS path of the same folder) passes the check "inside the repository" |
| 17 | (Security F5) The own lock file is written through a planted link. It needs write access to the folder of the owner |
| 18 | (Security F6) With too little memory the check sometimes says only `exit code 1`, not the advice about `BACKUP_CHECK_MEMORY_MB` that `BACKUP.md` promises |
| 19 | (Security F7) Existing `files/` and `sets/` that others can write to are accepted |
| 20 | **Fixed in acceptance round 1.** (Security, from reading) `prune` ignores a set folder with a changed name, so it can remove stored files that only this set lists |
| 21 | **Fixed after the acceptance.** (Tester B D-3) Without `.env` the check stops with `TOTP_KEY_ID is not set`; `BACKUP.md` does not say that a person should keep this ID too (`1` today) |
| 22 | (Tester B D-4) A wrong `TOTP_KEY_ID` with the right key is reported as a wrong key |
| 23 | (Tester B D-7) `prune` with a wrong key advises `create`; an unreadable set makes it exit 1 without advice |
| 24 | **Fixed after the acceptance.** (Round 3, R-3, and tester B, round 2; **do first**) The advice of `prune` for an unknown link can mislead: "move it out" removes the link of a moved backup, and the next `prune` deletes its files. Better: "If it is a backup that was renamed or moved, put it back under its old name. Remove it only if it is not a backup" |
| 25 | **Fixed after the acceptance.** (Round 3, R-1; **do first**) Strange files in `files/` are now tested only in a run that deletes nothing. Add them to the first AC-09 test |
| 26 | (Round 3, R-2) Sets and unknown folders are listed at different moments. A set renamed back in between is in neither list. List them again just before deleting |
| 27 | (Round 3, R-4) A check container left by a kill is not found again after the backup folder was moved |
| 28 | **Fixed after the acceptance.** (Round 3, R-5, R-6) Record the rule on unknown folders in `spec.md` 4.6 "As built"; say in `BACKUP.md` that `prune` then exits 1 |

Tester B also confirmed 3 (the lock after a crash) and 12 (the count that waits on the server).

Security also confirmed 2 (`git` and the keys) and 5 (a copied folder has the same ID) as minor.
