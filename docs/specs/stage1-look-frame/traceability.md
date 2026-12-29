# Traceability: stage1-look-frame

| Criterion | Priority | Requirement                    | Result              | Evidence                                                                                                                                                                              |
| --------- | -------- | ------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | NFR-02, ROLE-02                | passed              | Tester A; `frame.stories.tsx`: ColumnOf*; `side-frame.stories.tsx`                                                                                                                    |
| AC-02     | P2       | NFR-02                         | passed              | Tester A; Short*                                                                                                                                                                      |
| AC-03     | P1       | NFR-02, NFR-03                 | passed              | Tester A; `MenuOnPhone`, `MenuOnFilteredList`, `LanguageInOpenMenu`, `MenuByMouse` (Chromium and WebKit)                                                                              |
| AC-04     | P1       | ROLE-01, ROLE-02               | passed              | Tester A; `header.stories.tsx`, Lacking*                                                                                                                                              |
| AC-05     | P2       | DOC-01, STF-04                 | passed              | Tester A; `Checking`, `CheckFailed`, UnknownAddress*, `OtherPersonInOtherTab`                                                                                                         |
| AC-06     | P2       | ROLE-03, STF-04                | passed              | Tester A; `frame-pages.stories.tsx`: Profile*; `home.stories.tsx`                                                                                                                     |
| AC-07     | P2       | DOC-01 to DOC-04               | passed              | Tester A; HelpList*, Article*; `help-pages.stories.tsx`                                                                                                                               |
| AC-08     | P1       | PRT-01, PRT-03, STF-04, NFR-05 | passed              | Tester B; `BesideTheMenu` (closing, moderation), `TypedTextStays`, `WindowOverTheMenu`; 726 old stories compared with `9b57cd7`; weight +284, +1374, +364 bytes of gzip (limit 10 kB) |
| AC-NFR-01 | P1       | NFR-03                         | passed, speech open | Accessibility pass; WarningOverMenu, WarningAnswered. Spoken output is heard by a person in 9e-2                                                                                      |
| AC-NFR-02 | P1       | NFR-02, NFR-03                 | passed              | Accessibility pass; LongNames*, `PersonInLowColumn`, `OverTheWidth`, `OpenOverTheWidth`                                                                                               |
| AC-NFR-03 | P2       | NFR-02, NFR-03                 | passed              | 20 seeded faults, all caught, see the pipeline report                                                                                                                                 |
| AC-NFR-04 | P2       | NFR-01, NFR-02, NFR-03         | passed              | Accessibility pass; `look-checks.ts`; `tokens.spec.ts`                                                                                                                                |

**Automated, on the final code, local (no CI):** 773 of 773 stories in `uk` and in `en`; frame stories in WebKit 45 of 45 (`uk`); 18 of 18 journeys in Chromium and in WebKit; lint, types, unit tests, build.

**Defects found and repaired:** code review M-1 (Safari's mouse press, see `spec.md` section 8). None at acceptance.

**Not covered here:** real Safari, a real phone, spoken output of a screen reader (9e-2, after 10d).
