# Traceability: stage2-reference-match (11h-1)

Results of 2026-12-31. Unit and story files are in `apps/service-portal/src`; `REF` is `statistics/reference`. Integration tests and browser journeys were not run (owner's rule); contract tests were not run, because no contract changed.

| Requirement | AC | Evidence | Result |
|---|---|---|---|
| ANL-01, ANL-02, ANL-06, LIF-11 | AC-01 | `REF/files.spec.ts` | pass |
| ANL-01, ANL-06 | AC-02 | `REF/files.spec.ts` | pass |
| ANL-01, ANL-02, LIF-11 | AC-03 | `statistics-reference.stories.tsx`, 7 stories in each language; full Storybook 1023 of 1023 in each | pass |
| ANL-01, ANL-02, ANL-03 | AC-04 | `tests/api/src/analytics-breakdown.spec.ts`, `analytics-statistics.spec.ts`: 15 of 15 with the setup | pass |
| "Done when" of stage 2 | AC-05 | `REF/dataset.spec.ts`; deliberate changes in the pipeline log | pass |

Code review PASS (round 1, 2 minors: one repaired, one explained in the specification).
