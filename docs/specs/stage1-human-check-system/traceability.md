# Traceability: stage1-human-check-system

| Criterion | Priority | Requirement                             | Result              | Evidence                                                                                                                                                 |
| --------- | -------- | --------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | NFR-01, NFR-03                          | passed              | Run R-1; `lifecycle.spec.ts`, `state.spec.ts`, `front.spec.ts`                                                                                           |
| AC-02     | P1       | NFR-01, NFR-02, AUTH-01, STF-04, STF-05 | passed, by a person | `reviews/human-check.stage1-human-check.md`; traces in the system. In Safari the photo and the video went in two complaints, sent by the Google resident |
| AC-03     | P2       | CMP-03, LIF-03, LIF-05, LIF-09, STF-05  | passed              | Run R-2                                                                                                                                                  |
| AC-04     | P1       | -                                       | passed              | Runs R-3 and R-4, repeated with a clean keychain; (b) with the person; `remove.spec.ts`                                                                  |
| AC-05     | P2       | -                                       | passed              | Run R-5; `checks.spec.ts`, `lifecycle.spec.ts`                                                                                                           |
| AC-06     | P2       | CMP-03, PRV-05                          | passed              | Tester; `files.spec.ts`                                                                                                                                  |
| AC-NFR-01 | P2       | NFR-07                                  | passed              | Run R-3; security pass                                                                                                                                   |
| AC-NFR-02 | P1       | -                                       | passed              | `tools/backup/test/safety.spec.ts`; security pass                                                                                                        |

Records: `reviews/checks.stage1-human-check-system.md`, `reviews/acceptance.stage1-human-check-system.md`.
