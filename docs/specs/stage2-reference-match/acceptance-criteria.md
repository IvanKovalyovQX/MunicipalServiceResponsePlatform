# Acceptance criteria: stage2-reference-match

Locked once the human approves. "Document", "O-" and section numbers refer to [spec.md](spec.md). Proven by unit, Storybook and existing API tests. No integration test or browser journey.

**AC-01** (P1) ← ANL-01, ANL-02, ANL-06, LIF-11
- Given the answer built from the document for each of the six periods, without a filter, in `en` and in `uk`
- When CSV, XLSX and PDF are made
- Then every compared value of section 3 in each file equals the one worked out from the document. For Q1 2026 in `en` the PDF has: Submitted `14`, `6`, `+8`; Resolved `5`, `4`, `+1`; Rejected, % `28.6% (2 of 7)`, `33.3% (2 of 6)`, `−4.7 pp`; Average resolution time `25 d 22 h`, `4 d 9 h`, `+21 d 13 h`; Resolved on time, % `40.0% (2 of 5)`, `100.0% (4 of 4)`, `−60.0 pp`; Reopened, % `20.0% (1 of 5)`, `25.0% (1 of 4)`, `−5.0 pp`; Overdue now `30.0% (3 of 10)`. CSV and XLSX have the same shares as `28.6`, `33.3`, `-4.7` (with a decimal comma in CSV) and the averages `622`, `105`, `517`.
- Observed by: unit.

**AC-02** (P1) ← ANL-01, ANL-06
- Given January and March 2026 with one filter (North, South, Roads, Lighting, Parks, No department), and with both filters for each pair
- When CSV, XLSX and PDF are made
- Then the values equal the document: with one filter both periods, the difference, "Overdue now" and the rows of the other list; with both filters the selected period and "Overdue now" (O-1, O-2). For South with Lighting in March 2026: Submitted `1`, Resolved `1`, Rejected, % `0.0% (0 of 1)`, Average resolution time `50 d`, Resolved on time, % `0.0% (0 of 1)`, Reopened, % `100.0% (1 of 1)`, Overdue now `0.0% (0 of 2)`.
- Observed by: unit.

**AC-03** (P1) ← ANL-01, ANL-02, LIF-11
- Given the staff portal with the answers of AC-01
- When a controller opens each of the six periods, and March 2026 with the filter South
- Then the page shows every compared value of the document; and the three files saved from the page for March 2026 have the same figures as the page.
- Observed by: Storybook, in `en` and in `uk`.

**AC-04** (P1) ← ANL-01, ANL-02, ANL-03
- Given the services with the events of the document
- When the statistics of the six periods are read, without a filter, with one filter, and in January and March 2026 with both
- Then the answers have the figures of the document. This is what `analytics-statistics.spec.ts` and `analytics-breakdown.spec.ts` already check; both pass on the version that closes this slice.
- Observed by: API.

**AC-05** (P2) ← "Done when" of stage 2
- Given the tests of AC-01 to AC-03
- When one figure of the document changes, a row or table of it is missing, or the product rounds, orders or places a value differently
- Then a test fails. Tried by deliberate changes that are taken back: at least a changed count, a changed number of seconds, a removed row, rounding down instead of half up, a difference taken from unrounded values, two swapped columns in each file format, and a period before that is not the one of the document.
- Observed by: the developer, recorded in `reviews/pipeline.stage2-reference-match.md`; code review.
