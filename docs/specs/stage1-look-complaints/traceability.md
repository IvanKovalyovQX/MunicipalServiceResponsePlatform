# Traceability: stage1-look-complaints

| Criterion | Priority | Requirement                                      | Result              | Evidence                                                                                                                                                                  |
| --------- | -------- | ------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | HIS-06, PRV-04, D-5, D-6                         | passed              | Testers A and B; `complaint-layout.stories.tsx`: Waiting, Taken, Rejected, Resolved, Reopened, `ResolvedTwiceInOneDay`                                                    |
| AC-02     | P1       | LIF-09, D-5                                      | passed              | Testers A and B; `reopening.stories.tsx`; `reopen-journey.spec.ts` in Chromium and WebKit. "Time ended" by story only. S-1 decided by the human, see `spec.md` section 12 |
| AC-03     | P1       | PRV-01, PRV-02, PRV-06, HIS-04, CMP-06, D-5, D-6 | passed              | Testers A and B; `complaint-layout.stories.tsx`: Guest, Author, Other, hidden evidence; remark O-1 in the backlog                                                         |
| AC-04     | P2       | HIS-07, NFR-03                                   | passed              | Testers A and B; `FollowedOnPhone`, `FollowedOnComputer`; `followed-rejected.spec.ts`                                                                                     |
| AC-05     | P2       | HIS-06, NFR-02                                   | passed              | Testers A and B; `CardsOnPhone`, `CardsOnComputer`, `LastPage`                                                                                                            |
| AC-06     | P2       | PRV-07, NFR-02, D-8                              | passed              | Testers A and B; `account.stories.tsx`: `AccountOnPhone`, `AccountOnComputer`, `DeletedAfterConfirming`                                                                   |
| AC-07     | P1       | PRV-01, HIS-06, AUTH-05, NFR-01                  | passed              | Testers A and B; comparison of 686 stories with `98693f0`: staff portal and admin panel identical, object window only the colour of one link; `FromSentToMine`            |
| AC-NFR-01 | P2       | NFR-03                                           | passed              | Tester A, accessibility pass; `tokens.spec.ts`, `look-checks.ts`                                                                                                          |
| AC-NFR-02 | P1       | NFR-03                                           | passed, speech open | Tester A, accessibility pass; `look-checks.ts`. Spoken output is heard by a person in 9e-2                                                                                |
| AC-NFR-03 | P2       | NFR-02, NFR-03                                   | passed in round 2   | Tester A, accessibility pass. Round 1 failed with one major, see Defects; Long stories, `LongReason`                                                                      |
| AC-NFR-04 | P2       | NFR-02, LIF-09                                   | passed              | Tester A, accessibility pass; `VideoGoesOn`, `look-checks.ts`                                                                                                             |
| AC-NFR-05 | P2       | NFR-05                                           | passed              | Weight +782, +314, +205 bytes of gzip (limit 10000); no new origin; no library added                                                                                      |

**Automated, on the final product code:** 725 of 725 stories in `uk` and in `en`; lint, types, unit tests; four journeys in Chromium (7 tests); all journeys in WebKit (18 tests). After that only one story (`BlocksOfAPage`) and two pairs in `tokens.spec.ts` were added and run.

**Shown to fail:** 38 of the 121 stories of these pages on the old code; seeded faults for the edge of a block, the action place made anew on turning, and a field cut off by the lower edge.

**Defects found and repaired:** acceptance D-1 = F-1 (number links on "Мої звернення" 24 px high).

**Not covered here:** real Safari, a real phone, spoken output of a screen reader (9e-2, after 10d).
