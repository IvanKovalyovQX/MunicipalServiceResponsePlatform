# Acceptance test A: stage1-restore, round 1

Black box, disposable system `msrp-bktest-acca` (`copy-acca`, `st-acca`), invented data. Criteria checked: AC-10, AC-01, AC-02 (a, b, c, f, g), AC-04, AC-09 (SIGINT). No source, tests, spec, test plan or other report was read.

## Verdict: NOT ACCEPTED

No blocker and no major. AC-10 (P3) fails on one minor defect: step 8 of the guide, followed literally, does not work (D-1).

| Criterion | Result |
|---|---|
| AC-10 (P3) | FAIL (D-1). Section 6, restore, start and verify pass. Two sub-clauses NOT RUN |
| AC-01 (P1) | PASS |
| AC-02 a, b, c, f, g (P1) | PASS. d, e, h, i not assigned |
| AC-04 (P1) | PASS. The "one migration behind" precondition of case (b) NOT verified |
| AC-09, SIGINT (P2) | PASS. SIGTERM and SIGKILL cases not assigned |

Sets used: S = `20261227T163525Z`; older `20261225T163511Z`; made during the run `20261227T164421Z` (checked), `...164437Z`, `...164907Z`, `...164940Z`.
Every restore printed target `msrp-bktest-acca-pg`, ports 49253 and 49238. The name was typed only after that line was checked.

## AC-01 PASS

`pnpm backup:restore --set 20261227T163525Z`, name typed: exit 0.

- Before asking: container, six databases, storage host, three buckets, set, `data time 2026-12-27 16:35:25 UTC`, `Everything after ... will be lost`.
- After: `is restored in 4 s`, four next steps. `test:stack start`, then `backup:verify`: `Verified: 1 deleted accounts are unlinked, no file hangs`, exit 0, within 10 s.
- Map (`tilesUrl`, no credential): 200 `application/vnd.pmtiles`, range 206 with the matching slice.
- Photo, video, previews, evidence through signed links: 200 and 206, `image/jpeg` / `video/mp4`, slice equal. The same URL without signature: 403.
- The same after more than 40 s of clean-up runs (`MEDIA_CLEANUP_SECONDS=1`).
- Resident B signs in (200). Executor, platform admin (2FA step tested with the second executor and the portal admin too) sign in with password and code (200, 200).
- New complaint with a photo: number 110005, moderated, taken, evidence uploaded, closed (all 200/201). Public view `CLOSED`, evidence 1. Mail stub got "received" and "resolved" emails for 110005.
- "Same bytes as before": the `src-*` buckets of the old system are empty, so no pre-backup bytes were available. Evidence instead: the tool's `PASS Files`, and public content hashes identical after a second, independent restore of the older set.

## AC-02 PASS

Each run: exit 2; database table counts, bucket object counts and queues unchanged.

| Case | Output |
|---|---|
| a, table in `dst_geo` | `Refused: the target is not empty (dst_geo). A restore needs an empty system: after pnpm infra:up only` |
| b, one object in `dst-media` | `Refused: the target is not empty (dst-media)...` |
| c, only `complaint-service` running | `Refused: the platform is running (2 connections to dst_complaint, 1 consumers on ..., port 50338). Stop every service` |
| f, typed `yes` | `Nothing was changed: the name does not match` |
| g, no `--set` | usage text |

`--lost-2fa-key` changes neither the "running" nor the "not empty" refusal. The wording of spec 4.2 was not compared (spec not read); messages were judged against the table of BACKUP.md.

## AC-04 PASS

Case (a), set S. Before start: `verify` exit 1, `Not finished: 1 accounts still linked, 0 files still processing...`; dumps of all six databases identical before and after it. After start: `Verified`, exit 0.

- A cannot sign in (401). A's address is in no database; A's old ID only in `identity` (the anonymised row and the deletion event).
- A's complaint 100004 is still public, `author_id` empty. `complaint_subscriber` has no row for A. No email to A after the restore.
- A registered again, confirmed and signed in (202, 200, 200).

Case (b). After restoring S, A registered again; `third-ccc@example.test` (C) registered, confirmed, deleted (204); `backup:create` made a newer set. Then the older set `20261225T163511Z` was restored, where A is live (complaint 100004 and a subscription still linked).

- Output: `Deleted accounts are taken from 20261227T164437Z`, `WARNING: there is a newer backup`, `2 on the list, 1 erased again, 1 unknown to this backup`.
- `verify` before start exit 1; after start `Verified: 2 deleted accounts are unlinked`, exit 0.
- A: deletion time `2026-12-27 16:35:23.067`, equal to the original. C: a row with ID and `deleted_at 16:44:06.991` (the original) and every other column empty.
- A: sign-in 401, address in no database, public complaints identical, subscription gone, no email; registered again afterwards (200).
- `pnpm db:migrate` afterwards applied nothing (migration counts unchanged).
- NOT verified: that the older set was really one migration behind. Its restore reports the same 18 migrations and prints nothing about upgrading; no such set could be made without reading the code.

## AC-09 (SIGINT) PASS

Ctrl+C sent through a terminal to `pnpm backup:restore --set 20261227T163525Z`.

| Interrupted at | Exit | State | Same command again |
|---|---|---|---|
| reading the list of deleted accounts (before any write) | 1, `Nothing was finished` | target empty, connectable | 0, equal |
| restoring `catalog` | 1, `The restore is not finished. Run the same command again` | all six refuse connections; `db:migrate` exit 1 | 0, equal (only generated event IDs differed; the first comparison baseline lacked the tiles bucket) |
| copying the files | 1, same message | same | 0, equal |
| counting the restored rows | 1, same | same | 0, equal |
| bringing `complaint` to the version of the code | 1, same | same | 0, equal |
| checking that nothing was started meanwhile | 1, same | same | 0, equal |

"Equal" = normalised rows of the six databases and hashes of all bucket objects equal to an uninterrupted restore. No `msrp_restore*` database, `bin.mjs` or `pg_restore` process or check container of this system remained. With an object not listed by the set put into `dst-media` before the repeat: exit 2 "not empty (dst-media)", the object stayed; after removing it the repeat exited 0.

Note on method: in the first case `db:migrate` was run on the untouched, empty target and the repeat then answered "not empty". That is expected, and the case was rerun without it.

## AC-10 FAIL (D-1)

Followed: `backup:create` on a damaged copy (one photo removed: exit 1, names the file, as section 2 says), section 6, restore of `20261227T164421Z`, start, `verify`, `create`, `check`, `prune`.

- Section 1 key lines work in zsh and bash, nothing echoed.
- Section 6: the copy loop with `msrp-bktest-acca` volume names printed `SAME` twice (265M, 2.4M); `docker volume rm` of the two volumes exit 0.
- Restore with only `BACKUP_KEY` in the terminal: exit 0. `Verified`, exit 0. The complaint made before is there, `CLOSED`.
- Step 8: `backup:create` exit 0, **`backup:check` exit 2, `TOTP_ENCRYPTION_KEY is not set in the environment of this command`**. After exporting it: all eight proofs PASS, exit 0; `prune` exit 0.
- Old data is in the kept volumes: a temporary PostgreSQL on a copy showed 4 complaints (max 100004) and the six `src_*` databases; 11 media objects (12 minus the removed one).
- Section 12 has restores with date, set, data, age, duration and result of `verify`.

Not run as written: `pnpm infra:down` (replaced by `docker stop` and `docker rm` of the own `-pg` and `-s3`), `pnpm infra:up` (containers recreated with the same image and ports, then `empty-target.mjs`), `pnpm dev` (`test:stack`, no web applications), removal of the broker volume (the broker's vhost was reset instead), `pnpm install` run with `--offline`, removal of the `_old_` volumes.

NOT RUN: "the text covers sections A to F of spec 5.8" and the sentences of spec 5.7 in `ARCHITECTURE.md`, `app.md`, `REQUIREMENTS.md` (spec and these files are outside what this tester may read).

## Defects

**D-1, minor (fails AC-10, P3). Step 8 does not work as written.**
Steps: after a loss, start at section 5; at step 6 set `BACKUP_KEY` ("The 2FA key comes from `.env` this time"); step 8 "Run `pnpm backup:create` and `pnpm backup:check` at once".
Expected: both succeed.
Actual: `backup:check` exit 2, `TOTP_ENCRYPTION_KEY is not set in the environment of this command`. Section 1 explains it, but step 8 does not say to set the 2FA key in the terminal too. Until the check passes the new backup cannot be restored.

**D-2, minor. A proof line is printed twice.** Every restore prints `PASS Evidence (1 closed complaints)` again after `PASS 2FA key`. An operator may wonder which of the two counts.

**D-3, minor (guide). No way back from the kept copy.** Section 6 says how to keep old data aside but not how to use it again, for example if the restored state turns out to be the wrong one.

**D-4, minor (guide, not executed). A computer without `.env`.** Step 4 says to put the two 2FA lines "into `.env`" and fill in the rest, but not that the file has to be created, or how (section 9 mentions `.env.example` only for comparison).

Trivial: section 6 writes `msrp_postgres_old_<day>`, while the names also hold the time (`-HHMM`).

## Left on the system

Services stopped. Containers `msrp-bktest-acca-*` run; `-pg` and `-s3` were recreated on new volumes (section 6). The `src_*` databases are no longer in the live `-pg`; they are in `msrp-bktest-acca_postgres_old_20261227-1849`, kept with `msrp-bktest-acca_minio_old_20261227-1849`. Helpers are in the scratchpad folder `acca-work`; nothing else in the repository was changed besides this report.

# Round 2

Narrow retest of AC-10 only, black box, system `msrp-bktest-acca`, invented data. Backups: newest `20261227T173848Z`, older `20261225T173834Z`; made in this round `20261227T174216Z` (checked). Every restore printed container `msrp-bktest-acca-pg`, storage port 51205; the name was typed only after that line was checked.

## Verdict: AC-10 PASS (with minor remarks and two sub-clauses not run)

| Item | Result |
|---|---|
| D-1 (step 8) | FIXED |
| D-3 (way back to the old data) | FIXED. Worked, data exactly equal; wording gaps R2-1 to R2-4 |
| D-4 (computer without `.env`) | FIXED as far as it can be judged without `infra:up`; wording remarks R2-5, R2-6 |
| Names of the kept volumes | FIXED: `msrp_postgres_old_<day>-<time>` matches what was created |

No blocker, no major.

## Section 5, steps 1 to 8, newest backup: PASS

- Step 2 and 3 not applicable (empty target, `.env` points to it). `pnpm install` exit 0 (`--offline`). `.env` already holds the kept 2FA key.
- Restore with only `BACKUP_KEY` in the terminal: exit 0. Start, `backup:verify`: `Verified`, exit 0.
- Step 8 with both keys set as the text says: `backup:create` exit 0 (`20261227T174216Z`), `backup:check` exit 0, all eight proofs PASS. D-1 FIXED.

## New computer `.env`: judged, not run

A separate folder got a `.env` with `TOTP_ENCRYPTION_KEY=` and `TOTP_KEY_ID=1` (deleted afterwards). A person can write it from step 4, section 1 and section 9, and `.env.example` states that `infra:up` adds what is missing. NOT CHECKED: that `infra:up` really fills in the rest, keeps the two lines, and that the platform starts from such a file.

## Section 6 and the way back: PASS

1. Present data: the restored newest backup plus a complaint made afterwards (110005). Fingerprint: every row of the six databases (291) and every stored object.
2. Section 6: two `SAME` (265M, 768K), volumes `..._old_20261227-1944`; volumes removed.
3. Older backup restored (`WARNING: there is a newer backup`, 1 account erased again), `Verified`. Data differs: the new complaint answers 404, 72 row lines differ.
4. Way back: `infra:down` stand-in, step 2 again (`..._old_20261227-1945`, two `SAME`), step 3, `docker volume create`, copy from the **1944** volumes, broker emptied, `infra:up` stand-in.
5. Before the start: all 291 rows and all objects identical to the fingerprint of item 1.
6. After the start: complaint 110005 and the closed one answer 200, resident and platform admin (with 2FA) sign in, the deleted account gets 401, all queues empty. Row differences come only from these sign-ins and normal service runs. No password or broker error from the services.

## Remarks

**R2-1, minor (guide). The way back gives no copy command.** "Copy from the old volumes into them" leaves the operator to reverse the `cp -a` line of step 2 (mounts, direction, and `IMAGE`, which a new terminal no longer has). I derived it. In the `cp` line of step 2 the `_old_` volume is writable, so a wrong direction would write into the kept copy.

**R2-2, minor (guide). Which old volumes.** After "keep the present data aside with steps 2 and 3" there are two pairs of `_old_` volumes, differing only in the time. The text does not say to note the names, or that the earlier pair is the one to copy from. A wrong pick brings back the wrong state (nothing is lost, both pairs stay).

**R2-3, minor (guide). Step 3 contradicts the way back.** Step 3 ends with "Then go on with step 4 of section 5", which starts `infra:up` and a restore. In the way back the operator must not do that; `infra:up` before the copy would start PostgreSQL on an empty volume. The paragraph also ends at the copy: it does not say to run `pnpm infra:up` and `pnpm dev`, and names `infra:down` without "stop `pnpm dev`".

**R2-4, minor (guide, from reading; not executed). Broker messages.** Step 3 removes `msrp_rabbitmq`, which is not copied, so messages waiting there at the time of keeping aside do not come back with the old data. Section 6 does not say so. In this run the queues were empty. Also not checked: how `pnpm infra:up` (compose) treats volumes made by hand with `docker volume create`.

**R2-5, minor (guide). "With only these lines".** In step 4 it can mean the two 2FA lines, or those and the section 9 values of "the rest". It would also exclude `BACKUP_DIR`, needed when the backup folder is not `~/msrp-backups` and not set in the terminal (by the text, the command then does not find the backup; no data is changed).

**R2-6, minor (guide). Section 9.** `*_PUBLIC*_URL` does not match `S3_PUBLIC_ENDPOINT` (the address browsers use for files); only "every other value that you have changed" covers it.

**D-2 (round 1), still present.** `PASS Evidence` is printed twice by every restore.

Sections 5 to 8 and 11 showed no other contradiction with each other or with what was seen.

## Not run

- Stand-ins: `pnpm infra:down` (`docker stop` and `rm` of own `-pg`, `-s3`), `pnpm infra:up` (containers recreated, `empty-target.mjs` after section 6 step 3), `pnpm dev` (`test:stack`, no web applications), `msrp_rabbitmq` removal (broker vhost reset), `pnpm install --offline`, removal of `_old_` volumes.
- AC-10 sub-clauses "sections A to F of spec 5.8" and the sentences of spec 5.7 in other documents: outside what this tester may read.

## Left on the system

Services stopped. Containers run; `-pg` and `-s3` hold the data of item 1 (plus the sign-ins of item 6). Four volumes `msrp-bktest-acca_{postgres,minio}_old_20261227-{1944,1945}` remain. The `src_*` databases are in the live `-pg`. One unfinished upload of mine stays in `dst_media`. Helpers: scratchpad `acca-work/r2`; files holding passwords or the key were deleted.
