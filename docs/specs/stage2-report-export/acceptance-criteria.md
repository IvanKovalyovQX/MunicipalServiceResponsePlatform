# Acceptance criteria: stage2-report-export (slice 11f)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "A-", "O-" and section numbers refer to `spec.md`, "N-" and "R-" to `risk.md`; "dataset" is [the reference dataset](../stage2-facts/reference-dataset.md). Proven by unit or Storybook tests, and AC-NFR-02 by the owner by hand; no integration test, browser journey or CI. No new contract or API test: no request changes.

## What replaces earlier criteria

All are additions: `stage2-city-statistics` AC-08, AC-10 and AC-NFR-02, and `stage2-statistics-breakdown` AC-08, also cover the two download buttons and the export error. Everything they list stays.

## Test conditions

City A of the dataset, named `Kyiv` / `Київ`, time zone `Europe/Kyiv`, with the districts North and South and the departments Roads, Lighting and Parks. Data as of `2026-03-30T12:00:00Z`, not late, `COMPLETE`; the file is made at `2026-03-30T12:05:00Z`. A table row is written as columns C to N of spec 4.6: Submitted, Resolved, Rejected, Rejected %, Average hours, On time, On time %, Reopened, Reopened %, Active, Overdue, Overdue %. `–` in a row below stands for an empty cell.

## Criteria

**AC-01** (P1) ← ANL-06, D-01, D-03, D-07, A-1, A-2, O-1, N-2
- Given the answer for `2026-01` without a filter, with the alerts of the dataset in `breakdown.alerts`
- When the report is made in `en` and in `uk`
- Then in `en` the lines are exactly those of spec 4.8 in that order; in `uk` the texts are those of spec 4.4 and 4.6, the period reads `січень 2026 р. (1 січня 2026 р. – 31 січня 2026 р.)`, the districts `Південний`, `Північний` and the departments `Дороги`, `Освітлення`, `Парки`, `Без служби`. There is no alert, threshold or unit anywhere. Each share and average equals that of the page's table for the same answer.
- Observed by: unit; Storybook (the captured file against the table shown).

**AC-02** (P1) ← ANL-06, D-03, N-2
- Given the answers for `2026-01` filtered by (a) North, (b) North and Roads, (c) `departmentId=none`
- When each is exported
- Then (a) the District line is `North`, Department `All departments`; the three figure rows are `2,1,0,0.0,336,0,0.0,0,0.0,4,2,50.0`, `2,2,1,33.3,60,2,100.0,1,50.0,–,–,–`, `0,-1,-1,-33.3,276,-2,-100.0,-1,-50.0,–,–,–`; there is no `By district` row; `By department` has Lighting `1,0,0,–,–,0,–,0,–,2,1,50.0`, Parks `0,0,0,–,–,0,–,0,–,0,0,–`, Roads `1,1,0,0.0,336,0,0.0,0,0.0,1,0,0.0`, No department `0,0,0,–,–,0,–,0,–,1,1,100.0`. (b) the lines read `North` and `Roads`; only the three figure rows: `1,1,0,0.0,336,0,0.0,0,0.0,1,0,0.0`, `1,2,0,0.0,60,2,100.0,1,50.0,–,–,–`, `0,-1,0,0.0,276,-2,-100.0,-1,-50.0,–,–,–`; the note stays. (c) the Department line is `No department`, District `All districts`, there are `By district` rows and no `By department` row.
- Observed by: unit; Storybook (b, the captured file against the table shown).

**AC-03** (P2) ← D-04, A-2, N-2, R-1
- Given (a) `2025-Q3`; (b) made figures with 2 resolved and 1 rejected now against 5 and 1 before; (c) one resolution of 3599 s, then of 3600 s; (d) a city without complaints
- When each is exported
- Then (a) the three rows are `1,1,0,0.0,1356,0,0.0,1,100.0,10,3,30.0`, `0,0,0,–,–,0,–,0,–,–,–,–`, `1,1,0,–,–,0,–,1,–,–,–,–`, and no number has a `+`; (b) Rejected % is `33.3`, `16.7`, difference `16.6`; (c) the average is `0`, then `1`; (d) counts are `0` and every share and average is empty.
- Observed by: unit.

**AC-04** (P2) ← D-06, A-4, O-2, O-3, O-4, N-2, R-2, R-6
- Given answers with: (a) `upToDateAt` null and `history` `INCOMPLETE`; (b) `isLate` true; (c) `breakdown` null without a filter; (d) `breakdown` null with a district chosen; (e) a platform admin whose city list failed; (f) a failed re-read with the figures still shown; (g) `period` `2026-03` unfinished
- When each is exported in `en`
- Then (a) there is no "Data as of" line, "File created 30 March 2026 at 15:05" stays, and the two warnings of spec 4.5 follow it in that order; (b) "Data as of …" and "The figures may be out of date."; (c) "Districts and departments are temporarily unavailable.", three figure rows only, no note, and nothing about thresholds; (d) the District line is `Name unavailable`, never `All districts` or an ID; (e) the City line is `Name unavailable`; (f) "The latest refresh failed. These figures were read before it." and the earlier data time; (g) `March 2026 (1 March 2026 – 30 March 2026)` and `February 2026 (1 February 2026 – 28 February 2026)`, taken from the answer.
- Observed by: unit (all); Storybook (e, f).

**AC-05** (P2) ← D-05, A-6, R-5
- Given the `uk` report of AC-01 and that of AC-02 (a)
- When the CSV bytes are read
- Then they begin with `EF BB BF`; every line ends with CRLF, the empty ones are CRLF alone; the separator is `;`; the first figure row is `Показники;Вибраний період;3;3;1;25,0;616;1;33,3;0;0,0;10;3;30,0` and the difference `Показники;Різниця;0;0;0;0,0;484;-2;-66,7;-2;-66,7;;;` with the ASCII minus; no number is quoted or prefixed.
- Observed by: unit.

**AC-06** (P1) ← A-6, D-05, N-1, R-3
- Given a city named `=Kyiv`, a district `A & <B>`, departments named `=1+1;"x"`, `+48`, `@home` and a deleted one `-Snow`, a name with U+FFFE, and a negative difference
- When both files are made in `en`
- Then in the CSV each name is one cell: `'=Kyiv`, `"'=1+1;""x"""`, `'+48`, `'@home`, `'-Snow (inactive)`, and negative numbers stay without `'`; in the XLSX each name is an inline text cell equal to the name on the page (U+FFFE as U+FFFD), with `&`, `<`, `>` and `"` escaped, every part is well-formed XML, no `<f>` exists, and negative numbers are numeric cells.
- Observed by: unit.

**AC-07** (P1) ← ANL-06, D-02, D-03, D-04, R-4
- Given the reports of AC-01 in `uk` and AC-02 (a)
- When the XLSX is made and read back by the ZIP directory
- Then every entry is stored, its size, offset and CRC-32 agree with the bytes; there is one sheet, `Статистика` (`Statistics` in `en`); each row and column holds the same value as the CSV: text as inline string, numbers as numeric cells (`25`, `-66.7`), an empty value as no cell, an empty line as a skipped row; there is no percent format.
- Observed by: unit.

**AC-08** (P1) ← ANL-07, ROLE-01, D-07, A-3, A-6, N-3
- Given a controller named `Olena Test` with the email `olena@example.test`, and the answer of AC-01, which holds city, district and department IDs
- When both files are downloaded
- Then they are named `msrp-statistics-2026-01.csv` and `.xlsx` (`2026-Q1` and `2026` for those periods), with the types of spec 4.3; no cell or XML part holds her name or email or any UUID; the XLSX has exactly the five parts of spec 4.10 and no `docProps`.
- Observed by: unit; Storybook (name and type of the download).

**AC-09** (P2) ← A-5, A-7, D-06, ROLE-02
- Given the statistics page
- When it is in each state of spec 4.1
- Then "Download CSV" and "Download XLSX" (`Завантажити CSV`, `Завантажити XLSX`) stand after "Refresh" exactly in the states with "both", and in no other; an executor gets "No access" with neither. After a change of period the buttons are absent until the new figures show, and the file then has the new period.
- Observed by: Storybook.

**AC-10** (P2) ← D-01, spec 4.2, R-7, R-8
- Given the page with figures of `2026-01`
- When a button is pressed by click, Enter or Space, pressed twice, and pressed while making the file throws
- Then each good press downloads one file, sends no request, and the focus stays on the button with no busy state; on the throw "The file could not be made. Try again." / "Не вдалося створити файл. Спробуйте ще раз." stands as an alert above the buttons, the figures and focus stay, and the alert is gone after the next good press and after a change of period.
- Observed by: Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, R-8
- Given the page with figures, and with the export error, in `uk` and `en`
- When it is shown at 320 px, 360 px and a wide width, checked for accessibility and used with the keyboard only
- Then the accessibility check of Storybook reports no violation; nothing needs sideways scrolling; the buttons wrap; Tab reaches "Refresh", CSV, XLSX in that order with visible focus; each button has its visible text as its name.
- Observed by: Storybook.

**AC-NFR-02** (P1) ← D-09, ANL-06, R-4, R-5
- Given Excel on a computer with a Ukrainian region, and from the local stack one CSV and one XLSX in `uk` of a filtered or unfiltered period, one of them with a department named `=1+1;"x"`
- When the owner opens each by double click
- Then neither asks to repair or warns of a broken file; Cyrillic is readable; values stand in their own columns; `SUM` over a column of counts and a share column works with numbers; no name runs as a formula; the file properties show no person's name. A change of a writer after this check repeats it.
- Observed by: the owner, by hand, before the sign-off.
