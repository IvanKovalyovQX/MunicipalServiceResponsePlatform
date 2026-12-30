# Traceability: stage1-look-admin-tables

Stories are in `Admin/<page>/Table` unless said otherwise. Result of every row: automated tests passed; no tester.

| Criterion | Priority | Requirement             | Evidence                                                                                                   |
| --------- | -------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| AC-01     | P1       | ADM-06, ADM-07          | Categories `Table1024`; `Admin/Categories` `List`                                                          |
| AC-02     | P2       | ADM-06, ADM-08          | Departments and Rejection reasons `Table1024`; present `List`, `Shown`                                     |
| AC-03     | P2       | NFR-02                  | `Cards360` of the three pages; 1023 px in `Extremes` and `WindowFromRow`                                   |
| AC-04     | P2       | ADM-06, ADM-08, ROLE-02 | present state stories (`None`, `Failed`, `Loading`, `NoAccess` and others); runner: a list without entries |
| AC-05     | P1       | ADM-06, ADM-07, ADM-08  | present stories of the three pages; `Cards360`; `EnablePending`                                            |
| AC-06     | P1       | NFR-02, NFR-03          | `WindowFromRow`, `EnablePending`; `across` in `Table1024` and `UI/Data list with buttons`                  |
| AC-NFR-01 | P1       | NFR-03                  | `Table1024`, `Cards360`, `Extremes`: Tab walk, roles, axe                                                  |
| AC-NFR-02 | P2       | NFR-02, NFR-03          | `Extremes`                                                                                                 |
| AC-NFR-03 | P2       | NFR-02, NFR-05          | `admin-tables.spec.ts`; all stories; comparison and weight below                                           |

**Final code, local (no CI), 2026-12-30:** 898 of 898 stories in `uk` and in `en` (Chromium); unit, types, lint, format, build exit 0. 37 of 37 seeded faults caught. API and contract tests not run: nothing that they cover changed.

**Code review:** round 1 PASS, no blockers or majors; three remarks on tests fixed, the rest in the backlog.

**Weight against `77833be`, gzip:** admin panel +1479 bytes (limit 10 kB), staff portal +155, residents +47. No new dependency.

**Comparison with `77833be`:** 883 common stories. Outside the three pages 59 pictures and 2 texts for screen readers differed at first; on a slower recheck all are the same (`City tabs` compared down to the list, which is meant to change) but one: `Admin/Routes` `Links` differs every time in 19 pixels of a card's lower edge by 1 step of 255, which cannot be seen. The cause was not looked for further.

**Not checked, by decision of the human on 2026-12-30:** journeys in the browser (`admin-categories.spec.ts` is adapted and not run), Safari, black-box testers, a real screen reader. On a phone refusals and overtaken changes are played only in part.

**Status:** accepted by the human on 2026-12-30.
