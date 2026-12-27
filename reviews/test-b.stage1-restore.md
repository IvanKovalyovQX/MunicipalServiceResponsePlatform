# Acceptance, tester B: stage1-restore (slice 9b-1)

# Round 2 (retest of B-01)

Date: 2026-12-27. **Verdict: ACCEPTED. B-01 FIXED. 0 blockers, 0 majors. 2 new minor remarks.**

## R2.1 Build and environment

- Run from `copy-accb` (`tools/backup/src` and `identity-service/src` compared equal to the repository). Containers `msrp-bktest-accb-*`, target databases `dst_*`, storage port 51223, invented data.
- Every restore printed `container msrp-bktest-accb-pg` before the name was accepted.
- The two original sets in `st-accb/backups` were not changed; all work was on copies under `st-accb/r2/`.
- One shell command of mine was blocked by the pipeline guard (`file-mutating shell commands are not allowed`; it edited my helper with `sed -i`). Nothing in it ran. The helper was then written with the Write tool to `reviews/acceptance-state/stage1-restore/test-b-r2-api.mjs`.
- Services stopped, target left empty. No test suites run, no other tester's report read.

## R2.2 B-01: FIXED

Data: old set `O` (`174404Z`) with `alive-r2` and `gone3-r2` alive. After it: `new-r2` registered; `newgone-r2` registered and deleted; `gone3-r2` deleted; set `M` (`174436Z`, the only one that knows these two deletions). Then `truncate citizen cascade` in `dst_identity`, `backup:create` gave `Z` (`174447Z`, newest, empty list).

| Run | Result | Decisive output |
|---|---|---|
| Restore the oldest set `20261225T173837Z`; folder holds all sets including `Z` and one made with another key | PASS | exit 0; `taken from 20261227T174447Z and 5 older backups`; `3 on the list, 1 erased again, 2 unknown to this backup`; `verify` before the start exit 1 `Not finished: 1 accounts still linked`; after the start exit 0 on the first try, `Verified: 3` |
| Times and data after that run | PASS | `deleted_at` equals the original for all three (17:38:59.023, 17:44:16.41, 17:44:16.334); the two unknown IDs have no address and no password; the address of the deleted account is in none of the six databases (data dumps searched) |
| Restore `O`, newest set `Z` unreadable (manifest replaced) | PASS | exit 0; `WARNING: 20261227T174447Z cannot be read...`; `taken from 20261227T174436Z and 4 older`; `gone3-r2` erased again from the middle set with its original time; `Verified: 3` |
| Restore `O`, the only set that knows the deletion damaged (identity dump of `M`) | PASS (as designed) | `WARNING: 20261227T174436Z cannot be read. Accounts that only it knows as deleted come back`, before the name; `gone3-r2` is back and signs in (200); `verify` exit 0 `Verified: 1` with the same warning by name |
| Manifest of `M` damaged; a set made with another key | PASS | Output before the question names each unreadable set; exit 2 on a wrong name, nothing changed |

## R2.3 Other checks

| Check | Result | Evidence |
|---|---|---|
| Alive in every set is not erased | PASS | `stays` signs in (200) after all runs; `alive-r2` signs in after the restores of `O` |
| Registered after the older set, not deleted | PASS | `new-r2`: no row in `citizen`, address in no database, sign-in 401 |
| Output before the question | Clear and true | Source set, count of older ones, each unreadable set by name, newer backup, lost period. `verify` uses the same source and warns about the same sets. See R2-01, R2-02 |
| After a restore: `create`, `check`, `prune` once | PASS | exit 0, 0, 0; `passed the check`; `Backups removed 0, kept 7. Stored files removed 0`; output as before. No check container left |
| AC-04 (a) | PASS | Restore `20261227T173859Z`, start, `verify` exit 0 `Verified: 1` |
| AC-04 verify, sign-in, address, complaint, subscriptions, mail | PASS | Sign-in of A 401; address registered again (202, confirm 200); complaint 100004 public (200), `author_id` null; 0 submissions, subscriptions, media and deliveries of A; no new mail to A after the restores |
| AC-04 verify before the start | PASS | exit 1 `Not finished:` (run of the oldest set); a second `verify` after the start passed |
| AC-04 (b): deletion time T, ID and time only for C, source named | PASS | See R2.2 |
| AC-04 (b): databases one migration behind the code | NOT RUN | The sets of this system are aged by date only; none has older migrations |

## R2.4 New remarks (minor)

- **R2-01.** The warning says only `cannot be read`, also for a set made with another key. The operator cannot tell a damaged set from one that would be readable with the earlier key, so deletions that could be recovered may be given up. Expected: name the cause (`made with another key` or `damaged`).
- **R2-02.** `backup:verify` prints `WARNING: <set> cannot be read` and then `Verified: <n> deleted accounts are unlinked`, exit 0. The warning there does not repeat that accounts known only to that set come back, and `Verified` covers only the readable lists. One clause in the warning would be enough.

## R2.5 Not rechecked

B-02 to B-06 and the usability notes of round 1 (outside this retest). `BACKUP.md` section 5 step 2 now says that all readable backups are used; it still does not say that a new backup needs `backup:check` before a restore.

---

# Round 1 (kept as written)

Date: 2026-12-27. **Verdict: REJECTED. 0 blockers, 1 major (B-01, needs a human decision), 5 minor.**

## 1. Build and environment

- Base `4ad9622` plus the uncommitted change. Run from the disposable copy `copy-accb` (`tools/backup/src` and `identity-service/src` compared equal to the repository). The copy has no `.git`.
- Own containers `msrp-bktest-accb-*`, databases `dst_*`, invented data. The printed target was `msrp-bktest-accb-pg`, storage port 49239, for the restores that were started.
- Deviations: (1) stopping my PostgreSQL container made Docker give it a new host port (54231). I forwarded the old port 49248 to it with a local process, now stopped. The container keeps the new port, so `.env` of `accb` no longer matches it. (2) Cases that need another 2FA key in `.env` used a helper that reads a changed `.env` from a file descriptor (`reviews/acceptance-state/stage1-restore/test-b-launch.mjs`); no `.env` was written. The services of AC-03 (e) got another random key through their environment.
- The repository's `.env` and tester A's report were not opened. No test suites were run.

## 2. Validation: operator journeys

| Journey | Completed | Friction |
|---|---|---|
| Restore newest set, start, verify, use the system, then create, check, prune | Yes. Restore exit 0 in 4 s; `verify` 1 before the start, 0 after it; resident and three staff signed in; new complaint with a photo got number 110008 and its email | None that blocks |
| Restore interrupted (Ctrl+C, SIGKILL, stopped PostgreSQL), then repeat | Yes, in every tried moment, also with another set | B-02, B-03 |
| Restore an older set, back up, restore again | Yes, but see B-01 | B-01 |
| Lost 2FA key: `--lost-2fa-key`, then `staff:reset-admin-2fa` | Yes | B-05 |

## 3. Criteria exercised

| Criterion | Result | Evidence |
|---|---|---|
| AC-03 (a) failed check, evidence row deleted | PASS | `check`: `FAIL Evidence`, `did NOT pass`; restore exit 2 `never passed the check`, before the name, databases, buckets and queues unchanged |
| AC-03 (b) one byte of a stored file changed | PASS | exit 1 `... is damaged or was altered`, nothing written. Same for a changed `complaint.dump.enc` |
| AC-03 (c) other backup key | PASS | exit 1 `made with another key` with both key IDs |
| AC-03 (d) K2 in `.env`; K2 exported | PASS | exit 2 `the 2FA key in .env is not the one of this backup`; exit 2 `... differs from .env. Run: unset ...` (also for `TOTP_KEY_ID`) |
| AC-03 (e) `--lost-2fa-key` | PASS | exit 0; old authenticator 401, no error lines in the services; recovery code works; reset, then `SETUP`, setup and confirm 200 |
| AC-03 (f) unknown migration | PASS | exit 2 `made by newer code (geo)`. The text was `Use commit that made it` because the copy has no git; naming a commit was not observed |
| AC-03 last "And" (evidence missing although the set passed) | NOT RUN | Such a set cannot be produced from the command line |
| AC-02 (d) open connection to `identity`, no port answers | PASS | exit 2 `the platform is running (1 connections to dst_identity)`, unchanged |
| AC-02 (e) one message in `media.events.dlq` | PASS | exit 2 `the queue media.events.dlq holds 1 messages`, also with `--lost-2fa-key`, unchanged |

## 4. Charters

| Charter | Result | Observed |
|---|---|---|
| 1. Almost empty system | No write that should have been refused | Stray object in the media, uploads or map bucket, a lone view, a sequence in another schema, another database for `geo`, two equal database names, unreachable server, broker down: all exit 2. An enum type and a function alone count as empty (matches the spec definition). See B-04 |
| 2. Interruptions | No half system that looks finished; every repeat ended well | Ctrl+C at the prompt (nothing done), during a database and during files; SIGKILL during files, while renaming, while opening; PostgreSQL stopped during a database. While unfinished the databases were closed (after a kill while opening, at least two) and the services did not start. A repeat naming another set after such a kill only opened the rest and said which set had been restored. Full storage volume: NOT RUN |
| 4. Older set, newer deletion and block | Deletion kept, numbers not repeated, but **B-01** | Older set: `1 erased again`, `verify` 0, deleted account and old cookie 401, next number 120009; after backup and second restore 130009. The later block is gone and that executor signs in (documented; admins block again). Newest set with damaged identity dump or manifest: `WARNING: ... cannot be read` |
| 5. Old cookies, links, codes, addresses, mail | Nothing old worked | Old resident and admin cookies 401; old second step, set-password and confirm links refused; new reset link works; old authenticators work with the kept key (expected); blocked executor refused and complaint 100003 back to `OPEN`; bookmarked public complaints and signed files 200 with range 206, unsigned 403; deleted address can register. Mail: the 23-hour closing sent once per restore, the 25-hour one not; "received" mails of recent complaints arrived a second time (allowed by D-04). Stub watched with the services running from 16:47:46 to 17:03:24 UTC: nothing after the first second; no error-level lines in the service logs |

**Regression of `create`, `check`, `prune`: PASS.** Daily run on the restored system with services running (exit 0); `check` of the older set (exit 0, age warning); `prune` with retention 1 day removed only the 2-day set; two commands at once (`Another backup command is running`); SIGINT and SIGTERM on `check` leave no container or lock; after SIGKILL the next `check` removes both and passes; a missing storage file makes `create` exit 1 naming it, `check` fail and `restore` refuse; a malformed database address is refused without printing the password; `BACKUP_KEY` in `.env` is refused.

## 5. Defects

### B-01 (major, PRV-07, intent of AC-04; also a SPEC-ISSUE): a backup of a damaged system brings deleted accounts back

The deletion list comes only from the newest readable set. A newest set taken after `identity` lost data is readable but holds no deletions, and it hides the records in older sets.

Steps:
1. Restore a set that records the deletion of `leaves-8747103815ea@example.test`.
2. Lose the identity data (I ran `truncate citizen cascade` in my `dst_identity`).
3. Do `BACKUP.md` section 5 step 2 ("run `pnpm backup:create` first, whatever is wrong with it"). A scheduled daily backup would do the same.
4. Empty the target and restore `20261225T163510Z`, made before the deletion.

Actual: `Deleted accounts are taken from 20261227T164703Z`, `Deleted accounts: 0 on the list, 0 erased again`, exit 0. `citizen` holds the address again (2 rows, 0 with `deleted_at`). The only warning is `there is a newer backup`. Other sets in the folder (`164157Z`, `164510Z`) record the deletion. Sign-in of the returned account was not tried; the rows were read in the database. `verify` was not run for this case (by design it uses the same list).

Expected: the account stays deleted, or the operator is told that other sets record deletions that this list lacks.

The behaviour follows spec 4.4 step 1, so the human decides: take the union of all readable sets (a deletion is only ID and time), or keep the rule and warn, and change step 2 of the instruction.

### Minor

- **B-02.** PostgreSQL stopped during a restore: `complaint does not restore: exit code 127`. It reads as a bad backup. Expected: the database server stopped answering. The message of the repeat while it is stopped is clear.
- **B-03.** `backup:verify` on an unfinished restore: exit 2 `container ... does not run, or it has no such database`. The container runs. Expected: the restore is not finished, run `backup:restore` again.
- **B-04.** A database name that does not exist (typo in `.env`): `the target is not empty (dst_nothing)`. `BACKUP.md` answers that message with section 6, which removes the real volumes (after copying them).
- **B-05.** The end of a `--lost-2fa-key` restore gives the usual next steps and does not say that staff codes no longer work, nor name `staff:reset-admin-2fa`.
- **B-06 (SPEC-ISSUE).** A missing set ends with exit 2; spec 4.2 says 1. `check` does the same, so the spec table is probably wrong.

## 6. Usability notes (not defects)

- `BACKUP.md` section 5 step 2 does not say that the new backup needs `backup:check` before it can be restored. The refusal does say it.
- The end of a restore does not say that later blocks are undone; it points to the admin checks, and `BACKUP.md` section 7 lists them.

## 7. Not run

- AC-03 last "And" (see above); full storage volume; charter 3 (not assigned); other criteria (tester A).
- `infra:up`, `infra:down`, `pnpm dev`, real volume names (forbidden here); web applications (command-line feature).
