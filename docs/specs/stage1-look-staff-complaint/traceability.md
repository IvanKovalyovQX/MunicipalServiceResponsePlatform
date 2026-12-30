# Traceability: stage1-look-staff-complaint

| Criterion | Priority | Requirement                      | Result                            | Evidence (stories)                                                                            |
| --------- | -------- | -------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------- |
| AC-01     | P1       | PRT-03                           | automated tests passed; no tester | `complaint-layout`: Waiting*, Taken*, Undecided*                                              |
| AC-02     | P2       | PRT-03, LIF-09                   | automated tests passed; no tester | `complaint-layout`: Resolved*, Rejected*, Reopened*                                           |
| AC-03     | P1       | PRT-03, PRV-03, PRV-04, PRV-06   | automated tests passed; no tester | `complaint-layout`: Facts*; `complaint-card`: Everything, offers, NoUnit, InactiveUnit        |
| AC-04     | P1       | PRT-02, LIF-03, LIF-05 to LIF-08 | automated tests passed; no tester | `complaint-actions`, `complaint-close`; RefreshKeepsTheForm                                   |
| AC-05     | P2       | LIF-04, PRT-02                   | automated tests passed; no tester | the stories of late answers in `complaint-actions` and `complaint-close`; RefreshKeepsTheForm |
| AC-06     | P2       | NFR-02                           | automated tests passed; no tester | `complaint-layout`: Column*, ConfirmReject; `complaint-map`: OnAPageWithWideButtons           |
| AC-07     | P3       | PRT-03                           | automated tests passed; no tester | `complaint-card`: PartsMissing, ObjectHidden, Loading, Failed; RefreshFails                   |
| AC-08     | P2       | PRV-04, PRV-06                   | automated tests passed; no tester | `complaint-layout`: DecisionKept, DecisionSaved                                               |
| AC-NFR-01 | P1       | NFR-03                           | automated tests passed; no tester | RefreshKeepsTheForm; Tab walk and axe of the runner                                           |
| AC-NFR-02 | P2       | NFR-01, NFR-02, NFR-03           | automated tests passed; no tester | Long*, TurnedWithDraft                                                                        |
| AC-NFR-03 | P2       | NFR-03, NFR-05, DOC-05           | automated part passed             | 6 seeded faults caught; weight, see 10d-1                                                     |

**Code review:** round 2 PASS; 3 missing assertions added, 3 minors in the backlog.

**Not checked, by decision of the human on 2026-12-30** ("run only unit/contract/api/storybook test for all tasks", "safari tests out of scope"): journeys in the browser, Safari (WebKit), black-box testers, a real screen reader. The parts of AC-NFR-03 that name them are not run.

**On the final code, local (no CI):** 883 of 883 stories in `uk` and in `en` (Chromium), unit, contract, lint, types, format. API: 1100 of 1100.

**Status:** accepted by the human on 2026-12-30.
