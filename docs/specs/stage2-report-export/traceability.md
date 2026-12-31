# Traceability: stage2-report-export (11f)

All results are of 2026-12-31: unit 24/24 tasks, full Storybook 1004/1004 in each language and the 85 statistics stories again after the last change, lint, type check and portal build clean. Contract and API tests were not run, because no service changed. Integration tests were not run (owner's rule).

| Requirement | AC | Evidence | Result |
|---|---|---|---|
| ANL-06, D-01, D-03, D-07, A-1, A-2, O-1, N-2 | AC-01 | `report.spec.ts`, `csv.spec.ts`; stories `JanuaryFile`, `ChosenCity` | pass |
| ANL-06, D-03, N-2 | AC-02 | `report.spec.ts`; `FilteredFile` | pass |
| D-04, A-2, N-2, R-1 | AC-03 | `report.spec.ts`; `statistics.spec.ts` (contracts) | pass |
| D-06, A-4, O-2, O-3, O-4, N-2, R-2, R-6 | AC-04 | `report.spec.ts`; `CityListFailed`, `AfterFailedRefresh`, `MovedToAnotherCity` | pass |
| D-05, A-6, R-5 | AC-05 | `csv.spec.ts` | pass |
| A-6, D-05, N-1, R-3 | AC-06 | `csv.spec.ts`, `xlsx.spec.ts` | pass |
| ANL-06, D-02, D-03, D-04, R-4 | AC-07 | `xlsx.spec.ts`, also read by `unzip` and `xmllint` | pass |
| ANL-07, ROLE-01, D-07, A-3, A-6, N-3 | AC-08 | `report.spec.ts`, `xlsx.spec.ts`; `JanuaryFile` | pass |
| A-5, A-7, D-06, ROLE-02 | AC-09 | `statistics-export-states.stories.tsx`; `NewPeriod` | pass |
| D-01, spec 4.2, R-7, R-8 | AC-10 | `Presses`, `FailedAndGood`, `FailureGoneWithPeriod` | pass |
| NFR-01, NFR-02, NFR-03, R-8 | AC-NFR-01 | `Buttons`, `FailedShown`; `Keyboard` stories of the page | pass |
| D-09, ANL-06, R-4, R-5 | AC-NFR-02 | the owner, by hand, 2026-12-31: "both files open correctly" | pass |

Code review PASS (round 1).
