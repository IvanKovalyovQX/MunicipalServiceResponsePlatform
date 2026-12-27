# Acceptance: stage1-rollback (slice 9b-2)

| Criterion  | Result                                                | Evidence                                                                                      |
| ---------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| AC-01 (P1) | PASS                                                  | The trial; tester B by the records. `steps.log`, `compare-S1-S2.txt`, `backup-while-back.txt` |
| AC-02 (P2) | PASS                                                  | Tester A in the browser; the present sessions by the trial (`reload-*.png`)                   |
| AC-03 (P1) | PASS                                                  | The trial; tester B recomputed the comparisons. Containers and volumes of others are the same |
| AC-04 (P2) | PASS by tester B; one exception accepted by the human | See below                                                                                     |

Evidence is in `reviews/acceptance-state/stage1-rollback/` (not committed). Round 1: tester B rejected (D-1, the command of section 2 printed nothing; D-2, no kept output of the proofs). Round 2: both fixed, accepted.

**SPEC-ISSUE, AC-04.** It says that no command of the instruction is `infra:up`. The review found that without it nobody can go forward after a restart of the computer (M-2). The instruction now has it once, only on the current version and only after stopped containers. The human on 2026-12-27: "accept 9b-2, keep the infra:up step as an exception". The criteria stay as they were locked.

Not checked independently: the git steps (run by the orchestrator in a throwaway clone; the testers may not run them).
