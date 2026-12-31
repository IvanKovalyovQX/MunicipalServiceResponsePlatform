# Specification: stage2-reference-match (slice 11h-1)

Base: commit `d76620c`. Tier: fast, tests only, one application. It proves the "Done when" of stage 2: dashboard and export figures match on the [reference dataset](../stage2-facts/reference-dataset.md) ("the document").

## 1. What is proven today, and the gap

| Link | Today |
|---|---|
| Document to the answer of the server | Proven by API tests for six periods, each district and department, and all pairs in two months (`analytics-statistics.spec.ts`, `analytics-breakdown.spec.ts`) |
| Answer to the page and the files | Stories compare each file with the page, for January 2026 |
| **Document to the page and the files** | **Missing.** The portal uses answers typed by hand, mostly January 2026. No test there reads the document |

## 2. Scope

**In scope:** tests in `apps/service-portal` that build the answer from the document and compare the page, CSV, XLSX and PDF with it; one fresh run of the two API test files above.

**Out of scope:** any change of the product, the document, the API or existing criteria; alerts and thresholds (not in the files, which is not a mismatch); city B (its time zone is proven by the API tests); layout of the files (11f, 11g); help, pictures, speed, recovery (11h-2 to 11h-5).

## 3. What "match" means

- **Same figure:** each value on the page and in each file equals the value worked out from the counts and seconds of the document with the approved rules: share with one decimal, half up; average to the nearest hour; a difference is taken from the rounded values; no whole means no figure (a dash on the page and in the PDF, an empty cell in CSV and XLSX).
- **Compared values:** the six metrics of the selected period, of the period before and their difference; "Overdue now"; every row of districts and departments. In CSV and XLSX also the counts behind each share.
- **Periods:** January 2026, Q4 2025, year 2025, March 2026, Q1 2026 and year 2026, each with the period before that the document names. The last three are unfinished.

## 4. Design

- A reader in the portal's tests takes the text of the document and gives the rows of sections 5.3 to 5.9. It fails on a missing table, row or cell; it never fills in a value, except the zeros that the document states in words (Parks; pairs that it says have nothing).
- Expected texts are worked out in the test code from these rows. That code does not use the rounding or format functions of the product, so a fault there is seen.
- The reader is a second one beside that of `analytics-service`, because an application does not depend on a service. Values typed by hand from the criteria guard both.
- Files are read back with the readers of 11f and 11g. The stories take the document as text, as the help articles are taken.
- A mismatch is a defect. If its cause is in the portal, it is repaired in this slice with its test; if it is in the document or a service, the work stops and the human is asked. An expected value is never changed to fit.

## 5. Open points

| ID | Choice made | Reason |
|---|---|---|
| O-1 | With one filter, only January and March 2026 are compared | Only for them has the document the rows of a district by department |
| O-2 | With both filters, the period before and the difference are not compared | The document has no such figures, and they are not invented |
| O-3 | The proof has two halves that meet at the answer of the server, not one run from the database to a file | One run would need a browser journey, which the owner excluded |

## 6. As built

- Tests only; no product file changed and no figure differs from the document.
- The reader also refuses other columns, and figures of districts, departments and pairs that do not add up, so that one changed figure cannot pass unseen.
- The document has no exact half. That halves are rounded up is therefore proven by `packages/contracts/src/statistics.spec.ts`, not here.
- [Traceability](traceability.md).
