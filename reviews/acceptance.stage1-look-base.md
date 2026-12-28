# Acceptance: stage1-look-base (slice 10a)

## Verdicts

| Criterion | Priority | Result              | Evidence                                                                                                                                                                                    |
| --------- | -------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01     | P2       | passed              | Tester A; R1 on 632 stories in `uk` and `en`                                                                                                                                                |
| AC-02     | P2       | passed              | Tester A, accessibility pass; R1, R2, `controls.stories.tsx` in Chromium and WebKit                                                                                                         |
| AC-03     | P1       | passed              | Tester A, accessibility pass; `badge.stories.tsx`, `complaints.stories.tsx`, `complaint-card.stories.tsx`                                                                                   |
| AC-04     | P1       | passed              | Tester A, tester B; the three `header.stories.tsx`                                                                                                                                          |
| AC-05     | P2       | passed              | Tester A for the states reached; the other states by R3 on their stories                                                                                                                    |
| AC-06     | P2       | passed              | Tester A; `sign-in.stories.tsx` (`OrderOfTheWays`, `GoogleArrivesLate`, `WithoutGoogle`)                                                                                                    |
| AC-07     | P1       | passed              | Testers A and B; B1 (texts and roles of 614 old stories differ only on the residents' sign-in page); `look-colours.spec.mjs`; all 17 journeys in Chromium and in WebKit                     |
| AC-NFR-01 | P1       | passed              | Automated: `tokens.spec.ts` 32 of 32, axe in every story, edge of the language switch in `controls.stories.tsx`. Measured by the accessibility pass: text at least 4.5, edges at least 3.63 |
| AC-NFR-02 | P1       | passed, speech open | Keyboard, names and focus: tester A, accessibility pass, R4. The speech of VoiceOver is heard by a person after 10d                                                                         |
| AC-NFR-03 | P1       | passed              | Tester A, accessibility pass; R5                                                                                                                                                            |
| AC-NFR-04 | P2       | passed in round 2   | Round 1 failed (D1 = N-1), repaired and rechecked by tester A in `uk` and `en`, dark and light, 360 and 1280 px; R6                                                                         |
| AC-NFR-05 | P2       | passed              | Tester A for the origin; M1 against `bc5cff7`: +1450, +1412, +1461 bytes of gzip (limit 10000); no dependency added                                                                         |

## Defects

- **D1 = N-1 (major), found by tester A and by the accessibility pass:** with forced colours both tabs of the object window had a line. Repaired in `packages/ui/src/tabs.module.css`; R6 checks the line of every tab and was red before the repair. No review of its own is needed: no permission, personal data, migration or contract is touched.
- Minors: see `reviews/backlog.stage1-look-base.md`.

## Questions on the text of the criteria

- AC-03: residents have no "Priority" mark. Settled by SLA-03, which asks for it in the queue; it was the same before.
- AC-NFR-04: "a tabbed admin page". The panel has links, not tabs. The only tabs of the product are in the object window, and they were checked.
- AC-01: whether the 15 px terms ("Type", "District") count as notes. For the human (CR-5).

## Not checked

Real Safari, VoiceOver, a real phone, Windows contrast themes and real zoom: by a person after 10d (9e-2).
