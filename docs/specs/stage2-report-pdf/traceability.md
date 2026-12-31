# Traceability: stage2-report-pdf (11g)

All results are of 2026-12-31: unit 24/24 tasks, full Storybook 1016/1016 in each language, lint, type check and build clean. Contract and API tests were not run, because no service changed. Integration tests were not run (owner's rule). Files are in `apps/service-portal/src`; `PDF` is `statistics/export/pdf`.

| Requirement | AC | Evidence | Result |
|---|---|---|---|
| ANL-06, D-01, D-03, D-05, D-06 | AC-01 | `PDF/document.spec.ts`, `PDF/write.spec.ts`; story `PdfFile` | pass |
| ANL-06, D-03 | AC-02 | `PDF/document.spec.ts`; `PdfFilteredFile` | pass |
| ANL-07, ROLE-01, D-08 | AC-03 | `PDF/write.spec.ts`, `export/report.spec.ts`; `PdfFile` | pass |
| D-04 | AC-04 | `PDF/pages.spec.ts` | pass |
| ANL-06, D-09 | AC-05 | `PDF/text.spec.ts`, `PDF/write.spec.ts`, `PDF/pages.spec.ts` | pass |
| D-08 | AC-06 | `PDF/font.spec.ts`, `PDF/write.spec.ts` | pass |
| D-01, ROLE-02 | AC-07 | `statistics-export-states.stories.tsx` | pass |
| ANL-06, D-02, D-07 | AC-08 | `PdfPress`, `PdfKeepsPressFigures`; `PDF/load-font.spec.ts` | pass |
| D-07 | AC-09 | `PdfFailures`; `PDF/load-font.spec.ts` | pass |
| D-07 | AC-10 | `CancelledByPeriod`, `CancelledByFilter`, `CancelledByCity`, `CancelledByLeaving` | pass |
| NFR-01, NFR-02, NFR-03 | AC-NFR-01 | `Buttons`, `PreparingShown`, `FailedShown`; `Keyboard` stories of the page | pass |
| D-10, ANL-06 | AC-NFR-02 | the owner, by hand, 2026-12-31, on a Ukrainian PDF of the portal's writer with 60 departments (test data) | pass |

Code review PASS (round 1).
