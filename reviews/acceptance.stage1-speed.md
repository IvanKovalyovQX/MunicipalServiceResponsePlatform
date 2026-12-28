# Acceptance: stage1-speed (slice 9c)

Evidence for the criteria marked `automated` in the test plan. All of it is of 2026-12-28, on the finished code.

| Evidence                                                                                                                                                                                                                                               | Result                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| A. Full run, `GATEWAY_URL=http://localhost:3000 TOTAL=10 pnpm test:speed`, development system running, no `pnpm dev`, mains power; record in `docs/app-core/SPEED.md` section 3                                                                        | `SPEED: PASSED`, exit 0, 100,000 and 100,004 complaints                                                           |
| B. Development data before and after A: rows of every table of 7 databases, list of the 6,749 files in the storage, checksums of `apps/citizen-web/dist`, all containers with their state, all volumes                                                 | identical                                                                                                         |
| C. `pnpm --filter perf-tests test:unit`                                                                                                                                                                                                                | 94 passed                                                                                                         |
| D. `pnpm --filter perf-tests test:browser`                                                                                                                                                                                                             | 6 passed                                                                                                          |
| E. Live cases with Docker: refusal beside a running `msrp-bktest-other-x`, not beside a stopped one; Ctrl+C while containers start, in the import (3 times), in `data` (2), in `mix`, in the district maps; `--only map`, `reads` and `mix` to the end | exit 1, 130 and 2 as specified; no container, volume, process or temporary folder left; those of others unchanged |
| F. `pnpm --filter api-tests test:api status-seen`                                                                                                                                                                                                      | passed                                                                                                            |
| G. Regression: backup 236 integration and 20 system, `scanner-*` 5, typecheck, ESLint, Prettier                                                                                                                                                        | passed                                                                                                            |

| Criterion | Evidence                                   | Result |
| --------- | ------------------------------------------ | ------ |
| AC-01     | A, C (`verdict`, `run`)                    | PASS   |
| AC-02     | A, B, C (`safety`)                         | PASS   |
| AC-03     | C (`judge`, `run`, `build`)                | PASS   |
| AC-04     | C (`contract-list`)                        | PASS   |
| AC-05     | A, C (`verdict`, `build`, `run`), D        | PASS   |
| AC-06     | A, C (`lifecycle`), E                      | PASS   |
| AC-07     | C (`cli`, `safety`, `run`), E              | PASS   |
| AC-08     | C (`report`); documents: tester B          | PASS   |
| AC-09     | F; `traceability.md`: tester B             | PASS   |
| AC-NFR-01 | A: highest p95 311.2 ms; C                 | PASS   |
| AC-NFR-02 | A: highest p95 354.7 ms, 76 connections; C | PASS   |
| AC-NFR-03 | A: highest median 2.18 s; C                | PASS   |

## Round 1

- **Tester A:** rejected. AC-08 not run, because the guard does not let this role read the documents (a wrong assignment, no right was changed); A-01 (major): `traceability.md` named no test titles. Fixed.
- **Tester B** (targeted rerun of the part not run): accepted, 7 minors.
- **Performance audit:** AC-NFR-01 to 03 pass; F-1 (major, AC-05): nothing checked that the map takes its tiles over the slowed line. Fixed in `map-measure.mjs` with a test in `map.browser.spec.ts` that fails without the check; 7 minors.
- A measuring file had changed, so a second full run was made (08:27 UTC): `SPEED: PASSED`, development data again identical. Evidence A and B above are of this run. The first run (08:17 UTC) passed as well.

## Round 2

Performance retest: accepted, F-1 closed, no new finding.
