# Test plan: stage2-reference-match

All criteria are `automated`. E2E budget: 0. New files are in `apps/service-portal/src/statistics/reference/`, except the stories.

| AC | Layer | Test |
|---|---|---|
| AC-01 | unit | `files.spec.ts`: 6 periods × 2 languages × 3 formats; the values of the criterion typed by hand |
| AC-02 | unit | `files.spec.ts`: 2 months × 6 filters, and 2 months × 8 pairs × 3 formats; the values of the criterion typed by hand |
| AC-03 | Storybook | `apps/service-portal/src/statistics-reference.stories.tsx`: the six periods; March 2026 with South; the three files of March 2026 |
| AC-04 | API (existing) | `analytics-statistics.spec.ts`, `analytics-breakdown.spec.ts`; run, not changed |
| AC-05 | unit | `dataset.spec.ts`: values typed by hand, a missing table, row or cell; deliberate changes by the developer |

Each test also checks how many values it compared, so that an empty comparison cannot pass.

**Run during the work:** the new unit tests and stories. **Before the review:** lint, types, all unit tests, the statistics stories in both languages, the two API files. **Before the sign-off:** the full Storybook run, if anything outside the new files changed. **Not run:** integration tests, browser journeys, `test:look`, `test:speed`; contract tests, because no contract changes.

No specialist pass: no product code, permission, personal data or migration changes, and the data of the document is invented.
