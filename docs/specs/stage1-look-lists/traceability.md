# Traceability: stage1-look-lists

| Criterion | Priority | Requirement            | Result                                                        | Evidence                                                                                                |
| --------- | -------- | ---------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | PRT-01                 | passed; the waiting list has no "resolved date" (`spec.md` 8) | Tester A; `list-layout.stories.tsx`: Columns*; `waiting-list.stories.tsx`: `Waiting`, `WaitingLook`     |
| AC-02     | P2       | PRT-01, NFR-02         | passed                                                        | Tester A; Cards*, `WaitingPhone`                                                                        |
| AC-03     | P1       | PRT-01, PRT-02         | passed                                                        | Testers A and B; `RowPress`, `complaints.stories.tsx`, `list-checks.ts`                                 |
| AC-04     | P2       | PRT-02, NFR-02         | passed                                                        | Tester A; `list-layout.stories.tsx`                                                                     |
| AC-05     | P2       | PRT-02                 | passed                                                        | Tester A; `hidden-filters.spec.ts`, `ClosedOnOtherList`                                                 |
| AC-06     | P1       | SLA-02                 | passed                                                        | Tester B; `lateness.spec.ts`, `overdue-texts.spec.ts`, `list-late.stories.tsx`                          |
| AC-07     | P2       | SLA-02                 | passed                                                        | Tester B; `list-late.stories.tsx`                                                                       |
| AC-08     | P3       | DOC-05                 | passed                                                        | Tester A; `scripts/help.spec.mjs`                                                                       |
| AC-NFR-01 | P1       | NFR-03                 | passed in round 2, speech open                                | Accessibility pass (Chromium and the tree of WebKit); `UI/Data list`                                    |
| AC-NFR-02 | P2       | NFR-02, NFR-03         | passed                                                        | Accessibility pass; `list-layout.stories.tsx`, `checkHalfTyped`                                         |
| AC-NFR-03 | P2       | NFR-02, NFR-03, NFR-05 | passed                                                        | 19 seeded faults caught; weight +2030, +327, +915 bytes before the last two lines changed (limit 10 kB) |

**Automated, on the final code, local (no CI):** 805 of 805 stories in `uk` and in `en`; list and frame stories in WebKit 85 of 85; 18 of 18 journeys in Chromium and in WebKit; lint, types, unit, contract.

**Defects found and repaired:** two missing tests (code review); the list role in Safari and the number on two lines (acceptance).

**Not covered here:** real Safari with a screen reader, a real phone (9e-2).
