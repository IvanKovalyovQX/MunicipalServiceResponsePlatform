# Traceability: stage1-look-admin

| Criterion | Priority | Requirement                                     | Result                            | Evidence (stories)                                                                                |
| --------- | -------- | ----------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | NFR-02, ADM-06                                  | automated tests passed; no tester | `city-tabs`: Tabs1280, Tabs1024, Tabs1920, TypedValue, RoutesOfAnotherCity, SettingsOfAnotherCity |
| AC-02     | P2       | NFR-02                                          | automated tests passed; no tester | `city-tabs`: Tabs360, Tabs1023                                                                    |
| AC-03     | P3       | ADM-01, NFR-02                                  | automated tests passed; no tester | `cities`: Several, SeveralOnComputer, None, Failed, Loading                                       |
| AC-04     | P2       | ADM-08, NFR-02                                  | automated tests passed; no tester | `settings`: Shown, ShownOnPhone, Saved, WrongValues, NotSaved                                     |
| AC-05     | P1       | ADM-06, ADM-07, NFR-03                          | automated tests passed; no tester | `routing`: List, ListOnComputer, Filtered, Saved                                                  |
| AC-06     | P2       | DOC-01, DOC-02, DOC-03, NFR-02                  | automated tests passed; no tester | `help-pages`: HelpList*, HelpArticle*, HelpMissing                                                |
| AC-07     | P1       | ADM-01, ADM-06, ADM-07, ADM-08, ROLE-02, NFR-02 | automated tests passed; no tester | the existing stories; `card: false` on loading and unknown address                                |
| AC-NFR-01 | P1       | NFR-03                                          | automated tests passed; no tester | Tab walk and axe of the runner on every page of the slice                                         |
| AC-NFR-02 | P2       | NFR-02, NFR-03                                  | automated tests passed; no tester | LongNames, LongTexts, AcrossWidths; runner T1                                                     |
| AC-NFR-03 | P2       | NFR-02, NFR-03, NFR-05                          | automated part passed             | 14 seeded faults caught, and the missing `key` twice                                              |

**Code review:** round 2 PASS; 1 missing test added, 5 minors in the backlog.

**Weight of 10c-3, 10c-4 and 10d-1 together, gzip:** residents +147 bytes, staff portal +578, admin panel +355 (limit 10 kB).

**Not checked, by decision of the human on 2026-12-30** ("run only unit/contract/api/storybook test for all tasks", "safari tests out of scope"): journeys in the browser, Safari (WebKit), black-box testers, a real screen reader. The parts of AC-NFR-03 that name them are not run.

**On the final code, local (no CI):** 883 of 883 stories in `uk` and in `en` (Chromium), unit, contract, lint, types, format. API: 1100 of 1100.

**Status:** accepted by the human on 2026-12-30.
