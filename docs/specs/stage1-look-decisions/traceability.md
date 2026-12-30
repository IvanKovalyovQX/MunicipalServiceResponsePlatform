# Traceability: stage1-look-decisions

| Criterion | Priority | Requirement                    | Result                            | Evidence (stories)                                                                                          |
| --------- | -------- | ------------------------------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| AC-01     | P2       | STF-01, STF-02                 | automated tests passed; no tester | `requests`: Columns*, LongData                                                                              |
| AC-02     | P1       | STF-02, STF-03, ROLE-02        | automated tests passed; no tester | `requests`: Approve*, Reject*, TurnedWithReason                                                             |
| AC-03     | P2       | STF-03, STF-06                 | automated tests passed; no tester | `staff`: List*, LongData                                                                                    |
| AC-04     | P1       | STF-06, ROLE-02                | automated tests passed; no tester | `staff`: Block, Unblock, ResetTwoFactor, ChangeRole, BlockCancelled, Blocked; `late-answer`; `work.spec.ts` |
| AC-05     | P2       | PRV-04, PRV-06                 | automated tests passed; no tester | `decision-look`: Rows*, NoPreview                                                                           |
| AC-06     | P1       | PRV-04, PRV-06, LIF-10         | automated tests passed; no tester | `decision-form`; `decision-look`: LeftAndBack                                                               |
| AC-07     | P2       | STF-03, PRV-04, DOC-04         | automated tests passed; no tester | Loading, Empty, Unavailable, UnitsNotLoaded, WithoutLinks                                                   |
| AC-NFR-01 | P1       | NFR-03                         | automated tests passed; no tester | NothingChosen; Tab walk and axe of the runner                                                               |
| AC-NFR-02 | P2       | NFR-01, NFR-02, NFR-03         | automated tests passed; no tester | LongData of the three pages; runner R1, R2                                                                  |
| AC-NFR-03 | P2       | NFR-02, NFR-03, NFR-05, DOC-05 | automated part passed             | 9 seeded faults caught; weight, see 10d-1                                                                   |

**Code review:** round 2 PASS; 1 missing assertion added, 6 minors in the backlog.

**Defects repaired:** a late answer closed the window of another person or action (red first); the focus frame of a button in a window that scrolls was cut off.

**Not checked, by decision of the human on 2026-12-30** ("run only unit/contract/api/storybook test for all tasks", "safari tests out of scope"): journeys in the browser, Safari (WebKit), black-box testers, a real screen reader. The parts of AC-NFR-03 that name them are not run.

**On the final code, local (no CI):** 883 of 883 stories in `uk` and in `en` (Chromium), unit, contract, lint, types, format. API: 1100 of 1100.

**Status:** accepted by the human on 2026-12-30.
