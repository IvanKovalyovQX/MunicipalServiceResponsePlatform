# Traceability: stage1-missed-checks

The result of every single check, with its evidence, is in `reviews/checks.stage1-missed-checks.md`. Below are the criteria and the automated tests this slice added.

| Criterion | Priority | Requirement                                               | Result              | Evidence                                                                                                                               |
| --------- | -------- | --------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | PRV-04, ROLE-02, HIS-04                                   | passed              | Record, 3 checks                                                                                                                       |
| AC-02     | P1       | PRV-02, PRV-04, PRV-06, LIF-09, HIS-04, HIS-07            | passed              | Record, 6 checks                                                                                                                       |
| AC-03     | P2       | LIF-09, LIF-10, HIS-05, HIS-07                            | passed              | Record, 5 checks                                                                                                                       |
| AC-04     | P2       | DOC-02, DOC-03, DOC-05                                    | passed              | Record, 6 checks                                                                                                                       |
| AC-05     | P1       | PRV-01 to PRV-04, PRV-06, LIF-07, LIF-09, HIS-07, ROLE-02 | passed              | Record, 3 checks                                                                                                                       |
| AC-06     | P1       | PRV-02, PRV-04, PRV-06, HIS-07                            | repaired (D-09)     | Record, 3 checks; `services/media-service/test/integration/links.spec.ts`, "stage1-missed-checks AC-06 D-09 PRV-06"                    |
| AC-07     | P1       | ADM-08, ROLE-01, ROLE-02, LIF-07, NOT-03                  | passed              | Record, 3 checks                                                                                                                       |
| AC-08     | P2       | ADM-08, ADM-10, LIF-07, NOT-03, HIS-06, HIS-07            | passed              | Record, 6 checks                                                                                                                       |
| AC-09     | P2       | NFR-01, NFR-02, NFR-03, PRV-02                            | passed              | The record, checked by a script: 45 results and one exception, repairs with test and recheck, backlog IDs, no secrets                  |
| AC-NFR-01 | P1       | NFR-03                                                    | repaired (A-1, A-2) | Record, 8 checks; stories `SessionEndsAtReopening` (`complaint-wiring.stories.tsx`) and `FocusIsVisible` (`complaint-map.stories.tsx`) |
| AC-NFR-02 | P2       | NFR-02, NFR-03                                            | passed              | Record, 1 check                                                                                                                        |
| AC-NFR-03 | P2       | NFR-01, NFR-02, NFR-03                                    | repaired (A-4)      | Record, 1 check; stories `ListFailsUnderDialog`, `ListFailsAfterDialog` (`reasons.stories.tsx`)                                        |

**Not covered here:** Firefox and Safari (9d-2), a real phone and 6b AC-NFR-04 (9e), a real screen reader, real 200% browser zoom.
