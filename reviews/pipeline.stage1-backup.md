# Pipeline log: stage1-backup (slice 9a)

## Current state

Stage: S9, accepted by the human on 2026-12-27
Open blocking: none
Next action: none; 9b only with the human's approval
Waiting for human: no

## Log

- **Intake (2026-12-27).** Tier: **Critical**, because backups hold all personal data. Analysis and Gate 1 are those of slice 9: `ba-business.stage1-check.md`, `ba-technical.stage1-check.md`, `reconcile.stage1-check.md` (D-1 to D-6, D-12). Restoring into a working system is 9b.
- **S3 (2026-12-27).** Specification with 12 criteria and 9 proposals; risk: security and performance passes mandatory, no accessibility pass. Changed when comparing both: P-6 (a missing file no longer stops the backup), the setting for the container, ending `pg_dump`, `NOTHING TO CHECK`, tests on throwaway containers.
- **S4 (2026-12-27).** Test plan: unit and integration, E2E budget 0, 12 deliberate breaks. Its 12 SPEC-ISSUEs were applied before the approval.
- **Gate 2 (2026-12-27).** The human: "yep" to the criteria, the plan, the risks and P-1 to P-9. Criteria locked.
- **S5 (2026-12-27).** Built `tools/backup` with 96 unit and 91 integration tests, `BACKUP.md`, the CI job and the testers' stack. Regression green: install with the frozen lockfile, lint, typecheck, `test:unit` (19 packages), all integration files of `backup`, compose `config` shows the pinned digest. The digest is a manifest list with `amd64` and `arm64`.
  - **Found while building:** a helper process of the tool, orphaned in the container of the server, was adopted by PostgreSQL (process 1). When it ended by a signal, PostgreSQL took it for a crash and restarted, which breaks every connection. Seen only on throwaway servers. Fixed: both processes are waited for, the helper ends with 0. Every integration file fails when the server log shows such a restart.
  - **Deliberate breaks:** the 12 of the plan and break 13 (the orphaned helper), each on a copy of the tree: all caught by the planned tests. Break 8 was done twice, because the first form failed for a trivial reason.
  - Difference from the plan: the header tests are in `crypto.spec.ts`; the tests of an interrupted `check` are in `check.spec.ts`.
- **S6, round 1 (2026-12-27).** CHANGES REQUESTED: 0 blockers, 2 majors, 9 minors (in `backlog.stage1-backup.md`). Fixed in one batch:
  - M-1, a failed restore of a large dump reported as `EPIPE`: the exit code of the program decides now. Test: `docker-input.spec.ts`; also `check-fails.spec.ts` with 190 MB in a check of 512 MB, which passes without the fix too, because the real `docker` mostly hides the broken pipe.
  - M-2, Evidence failed for file rows without a complaint. Test: `changes.spec.ts`, fails without the fix.
  - Own finding: one coarse sample of 159 showed 8 connections, the limit is 7. Not seen in about 28,000 close samples of 6 other runs. By elimination a `pg_dump` connection that was still closing. The tool now waits for it to leave. **It cannot be forced, so no test fails without this fix;** the test with exactly seven free connections is a guard.
- **Recorded recovery test (2026-12-27),** on a disposable system with the Kyiv map, alone on the computer: create 45 s, check 12 s, all eight proofs, memory of the tool 222 MB, at most 7 connections, check container about 500 MB, second run 9 to 11 s, 1.7 GB. In `BACKUP.md`.
- **S6, round 2 (2026-12-27).** PASS: 0 blockers, 0 majors, 2 new minors (backlog 10, 11). Correction to the entry above: the cause of the sample of 8 connections is **not established**; parallel workers of PostgreSQL are the other candidate.
- **Regression before acceptance (2026-12-27).** After the fixes: install with the frozen lockfile, lint, typecheck, `test:unit`, all 96 integration tests of `backup`, all exit 0. Not run, as the plan says: API, contract, Storybook and integration tests of the services.
- **S7, how.** The type `tester-a` has no command line, and this slice has only one. A general agent with the rules of tester A (no code, diff or reviews) does its work instead.
- **S7, round 1 (2026-12-27).** Performance ACCEPTED, security ACCEPTED (7 minors), tester A ACCEPTED (3 minors), tester B REJECTED: D-1 (blocker, `prune` deleted files of a renamed or linked set) and D-2 (major, the check of a copied folder ended the check of the original). Both had been seen before as minors: D-2 by the review and security, D-1 by security from reading. Tester B's severity was taken.
  - Fixed in one batch. An unknown folder or link in `sets/` counts like a set that cannot be read: no stored file goes, exit 1. Containers carry a second label with a hash of the real path. Three new tests, each fails without its fix (breaks 17, 18). The own link test changed from exit 0 to exit 1, as spec 4.6 asks.
- **S6, round 3 (2026-12-27).** PASS on the fixes, 6 new minors (backlog 24 to 28).
- **Regression after the fixes (2026-12-27).** Install, lint, typecheck, `test:unit`, all 99 integration tests of `backup`: exit 0.
- **S7, round 2 (2026-12-27).** Tester B ACCEPTED: D-1 and D-2 fixed, 1 minor (the same as backlog 24). Security and performance were not repeated: the fixes touch only `prune` and the labels of the check container.
- **S8.** `acceptance.stage1-backup.md` and `human-review.stage1-backup.md` written. Stopped for the sign-off.
- **S8 (2026-12-27).** The human: "accepted", in answer to accepting 9a with the three small fixes, the documents and the status `done`.
- **After the acceptance.** Backlog 21 (`TOTP_KEY_ID` in the instruction), 24 (advice of `prune`), 25 (its lost test, fails without the filter: break 19) and 28 (documents) fixed. Run: typecheck and eslint of `tools/backup`, its 96 unit tests, `prune.spec.ts` (8 tests), a check without `.env` as the instruction says: exit 0. The other integration files were not repeated: only one message of `prune` changed.
- **S9.** `spec.md` section 8, `traceability.md`, `SLICES.md`, `docs/PROJECT-SPECIFICATION.md`.
