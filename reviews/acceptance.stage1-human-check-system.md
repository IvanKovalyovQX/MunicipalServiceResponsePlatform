# Acceptance: stage1-human-check-system (slice 9e-1), round 1

| Check                  | Verdict                             |
| ---------------------- | ----------------------------------- |
| Security pass          | PASS, 1 minor                       |
| Tester                 | ACCEPTED, 8 minors                  |
| The person, 2026-12-28 | AC-02 and AC-04 (b) done, no defect |

| AC                    | Result             | Evidence                                                                                                                                                                                                        |
| --------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 (P1)            | PASS               | `checks` R-1; tester                                                                                                                                                                                            |
| AC-02 (P1, person)    | PASS, with remarks | The person: Safari and Firefox without a warning, map drawn, video played, Google Authenticator took the picture code and a typed key. In the system: 2FA enrolled, codes accepted, 3 complaints, 4 files ready |
| AC-03 (P2)            | PASS               | `checks` R-2, 27 checks                                                                                                                                                                                         |
| AC-04 (P1; b: person) | PASS               | (a), (c) `REMOVED`; (b) from outside after the person; (d) `NOT CLEAN`                                                                                                                                          |
| AC-05 (P2)            | PASS               | `checks` R-5 a to e                                                                                                                                                                                             |
| AC-06 (P2)            | PASS               | Tester's walk; `files`: HEIC with location, JPEG without. The wording found by the tester is repaired                                                                                                           |
| AC-NFR-01 (P2)        | PASS               | `checks` R-3; security pass; outputs of `start` and `remove` searched                                                                                                                                           |
| AC-NFR-02 (P1)        | PASS               | `safety.spec.ts`, 9 tests; settings of the running programs; security pass                                                                                                                                      |

**Remarks on AC-02.** The criterion names the resident and, in Safari, one complaint with a photo and a video. The person used the Google resident there, and sent the picture and the video in two complaints. In Safari the staff member was the new executor, as the criterion says. Results of an earlier message that the system did not show were not counted.

**Not tried by the person:** recovery codes (A3, A4), registration (B1), taking and resolving (B3 to B6, C3 to C5). They are not part of a criterion of this slice; they stay for 9e-2.
