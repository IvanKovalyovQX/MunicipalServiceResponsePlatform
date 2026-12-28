# Reconciliation: stage1-speed (slice 9c)

Both analyses of 2026-12-27: MINOR QUESTIONS. One slice, 11 criteria. No product code has to change to measure.

## Agreed

- The contract has 38 `GET` operations. 36 count; the two redirects to Google do not. 18 are measured by a script, 5 were measured by hand, 13 never.
- The measurement runs in its own disposable system, with the parts of the test system of `tools/backup`. `media-reads.mjs` writes into the shared database today, and the check in `complaint-data.mjs` looks only at the name of the database: both must be made safe first.
- The map script hides a slow load, passes without districts or loads, and uses any old build. It has to build the application itself and refuse an empty run.
- Measurements run one after another; only the preparation runs side by side.
- NFR-06: enough evidence for email (halves); analytics comes in stage 2. The gap API-16 is noted for 9f.

## Only one analysis

- Technical: all services together may open 105 connections to PostgreSQL, which allows 100. PERF-4 concerns `notification-service`, which no read reaches. The mix has to make the pools of catalog (admin), complaint and identity queue.
- Business: `REQUIREMENTS.md` 11 asks for load measurements before launch; a result of this computer must not be read as that. `TESTING.md` 7 names no command, person or record, and not NFR-05.

## Contradictions

| Point                                    | Business      | Technical                      | Result                                                                                                               |
| ---------------------------------------- | ------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Transfer read as the resident (PRT-04)   | No test found | `staff-actions.spec.ts`, AC-20 | The test reads the new category as the resident, not the status. Missing: the status after take, return and transfer |
| "Existing scripts" (D-8) and "all reads" | Do not fit    | 18 reads to add                | The scripts are extended                                                                                             |

## Decisions

| ID  | Question                 | Options                                                                                                                                    | Recommended | Human answer   |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | -------------- |
| S-1 | Limit and mix            | Each kind of read on its own at 10 at a time, and 30 at a time in the mix, 500 ms for both; all requests together; the mix without a limit | First       | as recommended |
| S-2 | District map             | Five loads in each of the ten Kyiv districts, the middle one within 3 s, the slowest recorded; every load within 3 s; three loads as today | First       | as recommended |
| S-3 | A limit is missed        | The command fails; a small repair in one service or the resident application in this slice, anything larger to the human; only record      | First       | as recommended |
| S-4 | When and who             | By hand before each release, by the person who prepares it, one record page; in CI                                                         | First       | as recommended |
| S-5 | PRT-04                   | Trace, and one short test for take, return and transfer; trace only                                                                        | First       | as recommended |
| S-6 | 105 possible connections | Measure and record the highest number, decide before launch; change the configuration now                                                  | First       | as recommended |

Defaults: "interactive" as accepted in step 2 (shapes are drawn and the first tap moves the map), window 360 × 740; the raw map files come from `.cache/osm/kyiv`, and if they are missing the command stops and names them; NFR-06 is only traced; the waiting list keeps its hardest case (all 100,000 waiting); battery and load of the computer are recorded; the command makes its own data and never touches working data.

Answered by the human on 2026-12-27: "agree with all six recommendations and the defaults".
