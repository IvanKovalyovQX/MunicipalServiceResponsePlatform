# Acceptance: stage1-media, round 1 (2026-12-25)

| Pass | Copy | Result | Report |
|---|---|---|---|
| Tester A, part 1 (AC-01 to AC-29, AC-67) | a | 29 PASS, 1 PARTLY | `test-a1.stage1-media.md` |
| Tester A, part 2 (AC-30 to AC-62, AC-66, AC-NFR-04) | d | 35 PASS | `test-a2.stage1-media.md` |
| Tester B (whole stories, regression) | b | ACCEPTED, no defect | `test-b.stage1-media.md` |
| Security | c | ACCEPTED, 3 low findings | `nfr-security.stage1-media.md` |
| Performance (AC-NFR-01, AC-NFR-02, AC-NFR-05) | c | ACCEPTED, no finding | `nfr-performance.stage1-media.md` |

Tester A was split in two to save time. All four ran at the same moment on copies of their own. AC-NFR-03 was proved by the security pass, AC-65 by the API suite.

## Not a plain PASS

| Item | State |
|---|---|
| AC-15 PARTLY | Playing the videos in a browser and looking at HDR video of a real phone is left to the human |
| AC-28, fourth video | Refused (`TOO_LONG`) when only the header lies. With an edit list that trims it to 100 s it becomes `READY` with exactly those 100 s. The tester judged PASS; the human should know, because the criterion only names the header |
| AC-37, 43, 44, 60, 62 | Outages were simulated by restarting the service of one copy with other addresses. The integration suite breaks real connections |

## Findings after triage

| ID | Finding | Decision |
|---|---|---|
| SEC-1 low | A folder locked by a decoder that was taken over could not be removed and would stop every later start | Reproduced (`EACCES`) and fixed: `application/work-folder.ts`, and the start goes on when a removal fails. Tests: `work-folder.spec.ts` (red with plain `rm`), `isolation.spec.ts` |
| SEC-3 low | No limit on the whole output | Fixed as far as a bind mount allows: `infrastructure/output-limit.ts` looks twice a second and stops a job with more than 10 files, 1 GiB, a folder or a link. A fast writer can still exceed it for a moment. A hard limit stays with the production adapter |
| SEC-2 low | `ffprobe` has no list of decoders | Known deviation: with a list it refuses every video with sound |
| Found while fixing | A stopped job could end before its container was gone | Fixed in `container-tools.ts`; test in `isolation.spec.ts` (red before) |
| U-1 medium | No list of the own unattached files: an application that lost the IDs cannot free their places for up to 24 hours | For the human, before the upload screen (step 5) |
| U-2 medium | No public answer names the size limits of a city | For the human, before the upload screen (step 5) |
| U-3, U-4 low | `429` and `TOO_LARGE` do not say everything a person may want to know | For the texts of the upload screen |

These fixes were reviewed in code review round 3 (PASS, 3 minor findings, fixed afterwards).

## Checks by the orchestrator (2026-12-25)

- **AC-64:** 3 invented rows, 5 objects and a stopped container of port 3006 were put into the development data. After `pnpm test:api` (581 pass) and `pnpm test:integration` (399 pass) their fingerprint was the same. With a bucket name equal to the development one `pnpm test:api` stops with an error. The same half for `pnpm test:integration` cannot be set up as worded (SPEC-ISSUE): that suite invents its bucket names. The invented data was removed.
- **AC-63:** upgrade from `90e55c6` on a copy with its own data: units, assignments, requests and the session unchanged; the waiting email arrived once; a photo `READY`, kept after a second start; buckets private; tiles load; no queue errors. `pnpm env:start` ran twice on the real installation: an invented resident uploaded a photo (`READY`), which the second start kept; both buckets private; no queue errors. The account was deleted afterwards.
- **AC-NFR-01:** worst 95th percentile 49 ms on an idle copy; the performance pass measured 65 ms at most, during a 4K conversion.
