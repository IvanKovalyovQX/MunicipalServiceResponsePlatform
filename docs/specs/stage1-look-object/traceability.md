# Traceability: stage1-look-object

| Criterion | Priority | Requirement                                    | Result              | Evidence                                                                                                                                                |
| --------- | -------- | ---------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | MAP-06, MAP-07, NFR-02, NFR-03                 | passed              | Testers A and B; remark D1 in the backlog                                                                                                               |
| AC-02     | P1       | MAP-04, AUTH-05, NFR-02, D-7                   | passed              | Testers A and B; `map-object.spec.ts` in Chromium and WebKit                                                                                            |
| AC-03     | P2       | MAP-04, NFR-02, D-4                            | passed              | Testers A and B; remark B-2 in the backlog                                                                                                              |
| AC-04     | P2       | MAP-04, MAP-07, CMP-01, HIS-02, HIS-04, HIS-05 | passed              | Testers A and B                                                                                                                                         |
| AC-05     | P1       | CMP-02, CMP-05, CMP-07, CMP-08, NFR-02, D-7    | passed              | Testers A and B; `submit-complaint.spec.ts` in Chromium and WebKit                                                                                      |
| AC-06     | P1       | CMP-02, CMP-03, CMP-04, CMP-09, CMP-10, CMP-11 | passed              | Testers A and B; remark r-2 in the backlog                                                                                                              |
| AC-07     | P2       | NFR-03, MAP-07                                 | passed in round 2   | Accessibility pass. Round 1 failed with two majors, see Defects; checks in `look-checks.ts`, story `ShowMore`                                           |
| AC-08     | P1       | CMP-01, HIS-06, AUTH-05, NFR-01                | passed              | Testers A and B for the actions; comparison of 654 stories with `4777589` (B1) for the look; two staff pages pixel for pixel                            |
| AC-NFR-01 | P2       | NFR-03                                         | passed              | Tester A, accessibility pass                                                                                                                            |
| AC-NFR-02 | P1       | NFR-03, MAP-04, MAP-07                         | passed, speech open | Tester A, accessibility pass; `keyboard-object.spec.ts`. Spoken output is heard by a person in 9e-2                                                     |
| AC-NFR-03 | P2       | NFR-02, NFR-03                                 | passed              | Tester A, accessibility pass                                                                                                                            |
| AC-NFR-04 | P2       | NFR-05                                         | passed              | Weight +1434, +759, +520 bytes of gzip (limit 10000), measured before the last repair of one CSS rule and one selector; no new origin; no library added |

**Automated, on the final code:** 686 of 686 stories in `uk` and in `en`; lint and types; three journeys in Chromium; all journeys in WebKit. Speed of the map (`pnpm test:speed --only map`): 1.81 to 2.11 s (limit 3.0), measured before the last repair, which changes no map code.

**Defects found and repaired:** review M-1 and M-2 (an object chosen in a list, or shown again after "Back", stayed under the window); accessibility M-1 (the focus frame of the window was off the screen of a phone) and M-2 (after the last "Show more" the focus went to an old entry).

**Not covered here:** real Safari, a real phone, spoken output of a screen reader (9e-2, after 10d).
