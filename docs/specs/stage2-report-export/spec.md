# Specification: stage2-report-export (slice 11f)

Stage 2, the statistics page is downloaded as CSV and XLSX. Base: commit `f50444f`. Sources: `reviews/reconcile.stage2-report-export.md` (E-1 to E-9; it wins over both analyses), `reviews/ba-business.stage2-report-export.md`, `reviews/ba-technical.stage2-report-export.md`, [risk.md](risk.md), `REQUIREMENTS.md`, `ARCHITECTURE.md`, `TESTING.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`SP` is `apps/service-portal`. "11b spec" is [the specification of the city statistics](../stage2-city-statistics/spec.md), "11c spec" [that of the districts and departments](../stage2-statistics-breakdown/spec.md). Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A controller or portal admin of a city, or a platform admin who chose one, takes the statistics on the screen into a spreadsheet, to calculate with them and to pass them on. The file says what the screen says, with the same numbers, and says of which city, period, filters and moment it is (ANL-06 for CSV and XLSX, ANL-07).

## 2. Scope

**In scope:** two download buttons on `/statistics`; the report model; a CSV writer; an XLSX writer with its own ZIP container; numeric rounding functions in `packages/contracts`; new texts in `uk` and `en`. `SP`, `packages/contracts/src/statistics.ts`, `packages/i18n`, one export line in `packages/ui/package.json`.

**Out of scope:** PDF (11g); the list of units above their threshold and any threshold (E-7); a help article (11h, E-8); pictures of `test:look` and timing (11h); any service, gateway, API, event, permission, migration or setting change; a stored export job; a library (E-2); lists of complaints; a choice of language or separator; a log of exports.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | E-1, human, 2026-12-31 | The staff portal makes the file from the `AnalyticsSummary` now on the screen. No service, contract or gateway change |
| D-02 | E-2, human | No library: an own small XLSX writer (stored ZIP, CRC-32) |
| D-03 | E-3, human | Heading lines, then one table with a section column: period, period before, difference, districts, departments. The same cells in CSV and XLSX |
| D-04 | E-4, human | No figure is an empty cell, never a dash |
| D-05 | E-5, human | CSV always `;`, decimal comma, UTF-8 mark, CRLF |
| D-06 | E-6, human | Late, incomplete or unknown update time, and unavailable names: export what the screen shows, with its warning in the file |
| D-07 | E-7, human | The alert list is not in the file |
| D-08 | E-8, human | The help article comes in 11h. A recorded exception to DOC-05 and the definition of done |
| D-09 | E-9, human | The owner opens one CSV and one XLSX in real Excel before the sign-off |
| A-1 | agreed by both | The report is the statistics page. Access is that of viewing it |
| A-2 | agreed by both | Numbers are real numbers with the page's rounding; the average is in whole hours |
| A-3 | agreed by both | The file name is Latin, with the period |
| A-4 | agreed by both | The file states its data time and every warning of the page |
| A-5 | agreed by both | No export while the statistics are being prepared |
| A-6 | agreed by both | CSV has a UTF-8 mark; a name never runs as a formula; no personal data, also not in file properties |
| A-7 | task | No export while a new choice loads or before a platform admin has chosen a city. Language of the file is that of the page |

## 4. Functional behavior

### 4.1. Who and when

No new right: whoever sees the figures can export them (controller and portal admin their city, platform admin the chosen one). Executor, guest and resident see no figures and so no button.

| State of the page | Buttons |
|---|---|
| Figures shown (also late, incomplete, unknown time, without a breakdown, all zeros) | both |
| A failed "Refresh" or re-read with the earlier figures still shown | both |
| `history` `PREPARING` | none |
| First reading, or a changed choice loading | none |
| Error without figures (400, 404, 503) | none |
| Platform admin without a city | none |
| Platform admin, figures shown, the city list still loading for the first time | none |
| Platform admin, figures shown, the city list failed | both (4.4, O-2) |

The page reads again when its window gets the focus. The file is made from the figures on the screen at the moment of the press.

### 4.2. On the page

- In the row of buttons at the bottom of the figures, after "Refresh": "Download CSV" / "Завантажити CSV", then "Download XLSX" / "Завантажити XLSX". Both are secondary `Button`s of `packages/ui`. The row wraps at 360 px and 320 px; no menu, dialog or new component.
- The file is made in the browser within the press. No request is sent. So there is no busy state, no `pending` on these buttons and no success message (O-5). "Refresh" pending does not disable them.
- Focus stays on the pressed button. A second press downloads again.
- If making or saving the file throws, an `Alert` of kind `error` stands directly above the row: "The file could not be made. Try again." / "Не вдалося створити файл. Спробуйте ще раз." Figures and focus stay. It is removed at the next press and when the choice changes. A repeated failure is read out again (a new element). A download that the browser blocks without an error cannot be detected.
- A session that has ended does not matter to the press, because nothing is requested; the page's own next reading leads to sign-in as today.

### 4.3. File name and type

`msrp-statistics-<period>.csv` or `.xlsx`. `<period>` is `period.id` of the answer: `2026-01`, `2026-Q1`, `2026`. Not from the address. The same for every city, filter and language; the browser may add `(1)`.

Types: `text/csv;charset=utf-8` and `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.

### 4.4. Heading lines

In this order. "Cells" shows the columns of one line. All texts in the language of the page.

| No. | Cells | `en` | `uk` | Key |
|---|---|---|---|---|
| 1 | title | Statistics | Статистика | `statistics.title` |
| 2 | label, city name | City | Місто | `statistics.city` |
| 3 | label, period | Selected period | Вибраний період | `statistics.current` |
| 4 | label, period | Period before | Попередній період | `statistics.previous` |
| 5 | label, district | District | Район | `statistics.district` |
| 6 | label, department | Department | Служба | `statistics.department` |
| 7 | one cell; absent when `upToDateAt` is null | Data as of {time} | Дані станом на {time} | `statistics.asOf` |
| 8 | one cell | File created {time} | Файл створено {time} | new `statistics.export.createdAt` |
| 9+ | one cell for each warning (4.5) | | | |

- **Period value**, one cell: `<name> (<from> – <to>)`, name as `periodName`, dates as `formatDay` in UTC, the dash U+2013. Examples: `January 2026 (1 January 2026 – 31 January 2026)`; `січень 2026 р. (1 січня 2026 р. – 31 січня 2026 р.)`. Name and dates come from `period` and `previousPeriod` of the answer. One cell, so that a spreadsheet does not turn a month into a date.
- **Times** as on the page (`formatTime`, city time zone): `30 March 2026 at 15:05`, `30 березня 2026 р. о 15:05`.
- **City:** the name in the page language; `me.city` for city staff, the city list for a platform admin.
- **District and department:** `All districts` / `Усі райони` and `All departments` / `Усі служби` without that filter. With it, the name as the page writes it (`nameOf`): with "(inactive)", or `No department` / `Без служби`.
- **A name that is not known** is written `Name unavailable` / `Назва недоступна` (new `statistics.export.nameUnavailable`): the city of line 2 when the city list failed or lacks the city, and a **chosen** district or department when the answer has no breakdown or no row for it. Never "All …", never an ID, never an empty cell. With the present server the second case cannot happen (a filter without a structure is 503); the model still handles it.

### 4.5. Warnings

Each on its own line, in this order, only when it applies.

| Condition | `en` | `uk` | Key |
|---|---|---|---|
| `upToDateAt` null | Update time is unknown. The figures may be out of date. | Час оновлення невідомий. Дані можуть бути застарілими. | `statistics.unknownTime` |
| `upToDateAt` not null and `isLate` | The figures may be out of date. | Дані можуть бути застарілими. | `statistics.late` |
| `history` `INCOMPLETE` | Some data are missing. The figures may be incomplete. | Частини даних бракує. Показники можуть бути неповними. | `statistics.incomplete` |
| `breakdown` null | Districts and departments are temporarily unavailable. | Райони та служби тимчасово недоступні. | `statistics.partsUnavailable` |
| The page shows the alert of a failed re-read | The latest refresh failed. These figures were read before it. | Останнє оновлення не вдалося. Ці показники прочитано раніше. | new `statistics.export.refreshFailed` |

The sentence that overdue thresholds are unavailable is not written: the file has no alerts (D-07).

### 4.6. Table

One empty line after the heading, then the column row and the rows.

| Col | `en` | `uk` | Key | Value |
|---|---|---|---|---|
| A | Section | Розділ | new `export.section` | text |
| B | Name | Назва | new `export.name` | text |
| C | Submitted | Подано | `name.submitted` | `submitted` |
| D | Resolved | Вирішено | `name.resolved` | `closed` |
| E | Rejected | Відхилено | new `export.rejected` | `rejected` |
| F | Rejected, % | Відхилено, % | `name.rejected` | `rejected` of `closed + rejected` |
| G | Average resolution time, hours | Середній час вирішення, год | new `export.averageHours` | `resolutionSeconds` / `closed`, whole hours |
| H | Resolved on time | Вирішено вчасно | new `export.onTime` | `onTime` |
| I | Resolved on time, % | Вирішено вчасно, % | `name.onTime` | `onTime` of `closed` |
| J | Reopened | Повторно відкрито | new `export.reopened` | `reopened` |
| K | Reopened, % | Повторно відкрито, % | `name.reopened` | `reopened` of `closed` |
| L | Active now | Активні зараз | new `export.activeNow` | `overdueNow.active` |
| M | Overdue now | Прострочені зараз | `name.overdue` | `overdueNow.overdue` |
| N | Overdue now, % | Прострочені зараз, % | new `export.overdueShare` | `overdue` of `active` |

Keys are under `statistics.`.

**Rows.**

| Section (A) | Name (B) | Rows |
|---|---|---|
| `Figures` / `Показники` (`statistics.figures`) | `Selected period`, `Period before`, `Difference` / `Різниця` | always three; L to N only in the first |
| `By district` / `За районами` | as `nameOf` | one for each row of the page's district table |
| `By department` / `За службами` | as `nameOf`, with `No department`, `Unknown department` | one for each row of the page's department table |

| Choice | Figures rows | District rows | Department rows |
|---|---|---|---|
| no filter | whole city | all | all |
| district only | the district | none | within the district |
| department only | the department | within the department | none |
| both | both together | none | none |
| no breakdown | whole city | none | none |

Order is that of the page (`inOrder`, language of the page). The overdue columns of the first row come from `overdueNow` of the answer. A row of a district or department has no period before (as on the page).

**Note under the table.** When the answer has a breakdown, an empty line and one cell with `statistics.transferred`, as on the page (O-1).

### 4.7. Numbers

- Counts are integers. A zero count is `0`, also in a city without complaints.
- Shares (F, I, K, N) are percent numbers with one decimal, half up, as `formatShare`: `25.0` means 25%. A spreadsheet percent format is not used.
- Average (G) is whole hours as the page rounds it; under one hour is `0`.
- No figure (share of a zero whole, average without a resolution) is an empty cell. `0` and empty are never mixed.
- Difference row: selected minus before, **of the shown (rounded) values**. Example: 1 of 3 and 1 of 6 give `33.3`, `16.7`, `16.6`. Shares are in percentage points. Empty when either side is empty. Differences of counts (C, D, E, H, J) are always numbers; E, H and J differences are not on the page and are plain subtraction.
- A negative number has the ASCII hyphen-minus; a positive one has no `+`.

### 4.8. Worked example

City `Kyiv`, `2026-01`, no filter, dataset section 5.3 and 5.8, data as of `2026-03-30T12:00:00Z`, file made at `12:05:00Z`, no warnings, `en`. Departments are Roads, Lighting and Parks, as in 11c. This is the CSV; `¶` marks an empty line.

```
Statistics
City;Kyiv
Selected period;January 2026 (1 January 2026 – 31 January 2026)
Period before;December 2025 (1 December 2025 – 31 December 2025)
District;All districts
Department;All departments
Data as of 30 March 2026 at 15:00
File created 30 March 2026 at 15:05
¶
Section;Name;Submitted;Resolved;Rejected;Rejected, %;Average resolution time, hours;Resolved on time;Resolved on time, %;Reopened;Reopened, %;Active now;Overdue now;Overdue now, %
Figures;Selected period;3;3;1;25,0;616;1;33,3;0;0,0;10;3;30,0
Figures;Period before;3;3;1;25,0;132;3;100,0;2;66,7;;;
Figures;Difference;0;0;0;0,0;484;-2;-66,7;-2;-66,7;;;
By district;North;2;1;0;0,0;336;0;0,0;0;0,0;4;2;50,0
By district;South;1;2;1;33,3;756;1;50,0;0;0,0;6;1;16,7
By department;Lighting;1;1;0;0,0;1344;0;0,0;0;0,0;4;1;25,0
By department;Parks;0;0;0;;;0;;0;;0;0;
By department;Roads;2;2;1;33,3;252;1;50,0;0;0,0;5;1;20,0
By department;No department;0;0;0;;;0;;0;;1;1;100,0
¶
A transferred complaint counts as submitted where it first arrived, as resolved or rejected where that was done, and as overdue where it is now.
```

In `uk` the districts are `Південний`, `Північний` and the departments `Дороги`, `Освітлення`, `Парки`, `Без служби`.

**Check of the BA examples.** The numbers of the example in the business report (section 6) were recalculated from the dataset and are correct. It shows districts in English order only (in `uk` Південний comes first) and no department rows. No business example was found wrong.

### 4.9. CSV

- Bytes begin with `EF BB BF`. UTF-8. Every line, the last too, ends with CRLF. An empty line is CRLF alone.
- Separator `;`. Lines have their own number of cells (one, two or fourteen); no padding.
- Numbers: decimal comma, F, I, K and N always with one decimal, no thousands separator, no quotes.
- A **text** cell that begins with `=`, `+`, `-`, `@`, tab or CR gets `'` in front. This is done on the finished text (with "(inactive)") of every text cell, also city, district and department, and never on a number.
- After that, a cell with `;`, `"`, CR or LF is put in quotes, with quotes doubled.

Known limits: the `'` is visible in Excel and differs from the page; Excel may still turn a name such as `1-2` into a date in CSV (not in XLSX); a computer with another region than Ukrainian may show one column (D-05: use XLSX).

### 4.10. XLSX

- Exactly five parts: `[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/worksheets/sheet1.xml`. No `docProps`, so no author, editor or company. No shared strings, styles or formulas.
- One sheet, named `Statistics` / `Статистика`.
- The same cells as the CSV, in the same rows and columns. An empty line is a skipped row number.
- Text: inline string (`t="inlineStr"`), `xml:space="preserve"`, no `'`. Escape `&`, `<`, `>`, `"`. A character that XML 1.0 does not allow becomes U+FFFD. A literal `_xHHHH_` is protected (`_x005F_` in front), so that Excel does not decode it.
- Number: a numeric cell (`<v>25</v>`). Excel shows `25` for `25,0` (O-6).
- Empty: no cell element.
- Column widths may be set for readability; it is not a criterion.
- ZIP: entries stored (method 0), CRC-32, sizes and offsets counted in bytes, a fixed entry date (1980-01-01).

## 5. Technical design

### 5.1. Modules

```mermaid
flowchart LR
  page[statistics-page.tsx] --> actions[export/report-actions.tsx]
  actions --> report[export/report.ts]
  report --> contracts["@msrp/contracts/statistics"]
  report --> parts[parts.ts]
  actions --> csv[export/csv.ts]
  actions --> xlsx[export/xlsx.ts] --> zip[export/zip.ts]
  actions --> download[export/download.ts]
```

Paths are under `SP/src/statistics/`. Files stay at or under 150 to 300 lines; none is padded or split to reach a number.

| Module | Content |
|---|---|
| `parts.ts` (new, no React) | `DIMENSIONS`, `canBeChosen`, `nameOf` moved from `breakdown.tsx`; `METRICS` and `measuresOf` from `figures.tsx`; `noticesOf(summary)` from `State` of the page. Page and report share them. No page text changes |
| `export/report.ts` (new, no React) | `reportOf(input)` returns a plain model: title, facts (heading lines), warnings, columns, rows, notes. 11g writes the same model as PDF |
| `export/csv.ts`, `xlsx.ts`, `zip.ts` | Model to bytes. Pure; they run in the browser and in Node |
| `export/download.ts` | `Blob`, object URL, a link with `download`; the URL is revoked after the click, in a later task |
| `export/report-actions.tsx` | The row with "Refresh" and the two buttons, and the error. "Refresh" stays the same element in every state |
| `statistics-page.tsx` | Passes the input; no export logic (it has 231 lines now) |

```ts
type Cell = string | { readonly value: number; readonly decimals: 0 | 1 } | null;
interface ReportInput {
  readonly summary: AnalyticsSummary;
  readonly choice: Pick<Choice, 'districtId' | 'departmentId'>;
  readonly cityName: LocalizedText | null;
  readonly isRefreshFailed: boolean;
  readonly createdAt: Date;
  readonly locale: Locale;
  readonly t: TFunction;
}
```

Nothing else reaches the writers: not `me`, not the address. The period is taken from the answer, the filters from the choice that the answer was read for.

`formatDay` and `formatTime` are used without React: `packages/ui/package.json` gets `"./dates": "./src/complaints/dates.ts"`.

### 5.2. Rounding

In `packages/contracts/src/statistics.ts`, beside the present functions, numbers or `null` are exported: share in percent with one decimal, average in whole hours, and the differences of both from the rounded values. They use the present `shareOf` and `averageOf`; the difference of shares is taken in tenths and then divided, never `33.3 - 16.7`. The `format…` functions keep their results; `statistics.spec.ts` stays unchanged and gets new cases for the numbers.

### 5.3. Contracts, data, compatibility

No API, event, gateway, database, permission, setting or migration change. No new dependency. The permission matrix gets no entry: there is no endpoint. Older servers work with the new portal. A rollback of the portal removes the buttons.

### 5.4. Changes in documents

Applied by the build; this specification edits none.

**`ARCHITECTURE.md`**

- Row of `analytics-service`: "Metrics, state of the overdue alerts".
- Remove the data line `export_job` and the two routes `POST /staff/analytics/exports` and `GET /staff/analytics/exports/{id}`.
- Add to `analytics-service`: "**Export** (ANL-06). The CSV and XLSX files of the statistics page are made in the staff portal from the answer of `GET /staff/analytics/summary` that the page shows. There is no export route, job or stored file. Where the PDF is made is decided in slice 11g."

**`TESTING.md`**, row API-17: "| API-17 | Not an API test: the CSV and XLSX export is made in the staff portal. Unit and Storybook tests of `service-portal` prove that the file matches the page and holds no resident data; the access and content tests of the summary stay | ANL-06, ANL-07 |"

**Other:** `docs/PROJECT-SPECIFICATION.md` (3.16 "Export is not built", the "Not built" list, "Not yet enforceable: export of statistics") through `ba-spec-update`; `SLICES.md` status of 11f, and for 11h: the files hold no alert list and no thresholds, which is not a mismatch. `REQUIREMENTS.md`: no change. Help: none until 11h (D-08).

### 5.5. What earlier criteria change

All are additions.

- `stage2-city-statistics` AC-08 and AC-10: the page with figures also has the two buttons; after a failed export also its alert.
- `stage2-city-statistics` AC-NFR-02: the two buttons are part of the keyboard walk.
- `stage2-statistics-breakdown` AC-08: the same two buttons.

Everything else stays. Existing exact Tab checks may be extended, not loosened.

## 6. Non-functional requirements

| Area | Target |
|---|---|
| Security | No name runs as a formula or breaks a file (4.9, 4.10): proven with hostile names |
| Privacy | No name, email or ID of a person or complaint in cells, file name or file parts (ANL-07) |
| Accessibility | No violation in Storybook; 320 px and 360 px without sideways scrolling; keyboard only |
| Compatibility | Both files open in Excel with a Ukrainian region (D-09). LibreOffice, Numbers, Google Sheets, real Safari and phones are not proven |
| Performance | No target: no request is made, and the size grows with districts and departments only |

**Tests:** unit (model, CSV, XLSX, rounding) and Storybook (buttons, states, captured file compared with the table shown, axe). No new contract or API test, because no request changes. No integration test, browser journey or CI. A test reads the CSV mark from the bytes, because `Blob.text()` removes it.

## 7. Open items

None blocks the build if the human accepts the recommendations at GATE 2. The text above and the criteria are written for them.

| ID | Question | Recommended (written above) | Other choice |
|---|---|---|---|
| O-1 | The sentence about transferred complaints (business report Q-2; no E decision names it) | In the file under the table, when the page shows it | Leave it out |
| O-2 | Platform admin, the city list failed, so the page has no city name | Export, the city line says "Name unavailable" (follows D-06). The file name does not tell cities apart either | No buttons until the name is there |
| O-3 | A chosen district or department without a name | "Name unavailable", as O-2. Cannot happen with the present server | No export |
| O-4 | A failed re-read: figures stay, with an error that is not one of the four warnings | The file names it (4.5), because the screen shows it (follows D-06) | Only "Data as of" and "File created" |
| O-5 | Busy state and success message | Neither: the file is made at once and the browser shows its downloads | A status message after each download |
| O-6 | XLSX has no number format, so `25,0` shows as `25` | Accept; values are equal | Add a styles part with one format `0.0` |
| O-7 | Limits of CSV (visible `'`; a name like `1-2` may become a date; other regions) | Accept as known limits; XLSX has none of them | A different guard or separator, which reopens D-05 |

## 8. As built

Accepted on 2026-12-31. Built as specified, with these points:

- The city name is taken only when its ID is the one in the answer, for city staff too. A member of staff who was moved to another city since the sign-in gets "Name unavailable" instead of the old name (code review CR-01).
- A city list that failed once and is read again does not take the buttons away.
- `ActionRow` in `report-actions.tsx` shows the row alone, for the story of the error.
- The owner opened one CSV and one XLSX in Excel. This check is repeated after any change of `csv.ts`, `xlsx.ts` or `zip.ts`.
