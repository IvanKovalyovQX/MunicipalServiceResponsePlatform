# Risk triage: stage2-report-export (11f)

2026-12-31. **Tier: Standard, confirmed.** The staff portal writes two files from the answer that is already on the screen (E-1). No service, route, contract, migration, stored state or access rule changes, and no new dependency (E-2).

**Raise to Critical** if the build changes who may read the statistics, puts into a file anything that the summary answer and the shown names do not hold, or changes a service, route or contract.

No test was run. Findings come from reading code, the reports and the decisions.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no | No new request. The server has checked role and city for the figures on the screen |
| `pii` | no, to be kept so | `AnalyticsSummary` is closed and holds totals, IDs and catalog names. `me` (name, email of the staff member) is near the page and must not reach the writer, except the city name |
| `money` | no | Nothing of the kind |
| `data-integrity` | no stored data | Nothing is written on the server. The risk is a wrong number in a file that leaves the system (R-1, R-2) |
| `external-input` | yes | Names of cities, districts and departments are free text and go into a spreadsheet (`category-texts.ts` refuses only control characters) |
| `perf` | no | No new read. The size grows with districts and departments, not with complaints |
| `ui` | yes | Two download actions on `statistics-page.tsx` |
| `public-contract` | no | No API or event. The file layout is new and no program depends on it |

## 2. Specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | no | `external-input`, covered below | One writer module and two known attacks (formula, broken XML). Unit tests with hostile names (R-3) and code review prove them. A pass adds nothing: it may not use Excel |
| performance | no | none | No request, no unbounded list |
| accessibility | no | `ui`, covered below | Two `Button`s of `packages/ui` in the existing row. Story assertions and axe prove it (R-8). **Change to yes** (Storybook only) if the build adds a menu, a dialog, a new component or a new live message |

**For code review:** the writer takes only the summary, the choice, the shown names, the language and the time; the formula guard works on the finished text of every text cell and never on a number; no `docProps` with a person; no new dependency.

## 3. Main risks and the cheap test that catches each

| ID | Risk | Cheap proof | Stays unproven |
|---|---|---|---|
| R-1 | **Wrong number that looks right.** A difference from unrounded values or from floats (`33.3 − 100`); `25` with "%" in the column name also formatted as percent (100 times wrong); rejected share out of `submitted`; "less than an hour" (0) mixed with no resolution (empty); overdue columns filled for the period before | Unit: the whole table typed by hand from dataset 5.3, with 1 of 3, a negative difference, under one hour, a zero whole. Existing `statistics.spec.ts` unchanged, so the page texts stay | - |
| R-2 | **The heading does not say what the figures are.** Filters and city are not in the answer. With `breakdown: null` a chosen district or department has no name, and the file could read "All districts". The city name of a platform admin comes from a second read that can fail. The file could also take another period than the figures | Unit of the model: both filters; a filter without names says so and never "All" or an ID; period and dates come from the answer. Story: no city name, then no export or a clear line. **The spec must decide both cases** | - |
| R-3 | **A name runs as a formula or breaks the file.** `=`, `+`, `-`, `@` first; `;=1+1` inside a name splits the cell if not quoted; `"`; `& < >` or a character that XML forbids makes Excel refuse the XLSX | Unit: these names through both writers, also with "(inactive)" added. CSV parsed back cell by cell; in XLSX every name is a text cell and no `<f>` exists | What Excel does with them (charter 1). The CSV guard shows as `'` in the name: accept and write down |
| R-4 | **The XLSX is broken** although the XML is right: sizes or offsets counted in characters, not bytes (Cyrillic), wrong CRC, a missing part or content type, wrong cell references | Unit: read the ZIP back by its directory, check every size, offset and CRC against the bytes, parse each part; Ukrainian names | **Only real Excel proves that it opens** (E-9). Make it a sign-off step, and repeat it after any change of the writer |
| R-5 | **Excel changes values of the CSV.** A period, a range or a name such as `1-2` becomes a date; `25,0` is shown as `25`; a computer with another region shows one column | Unit: BOM, `;`, decimal comma in numbers only, ASCII minus, CRLF | All of it (charter 1). Other regions are a known limit (E-5) |
| R-6 | **Stale or incomplete figures look complete.** A warning is lost; an unknown time is replaced by "now"; a page open for hours has `isLate: false`; after a failed re-read the old figures stay with an error that is not one of the four warnings | Unit: each warning, several together, `upToDateAt: null`; "Data as of" and "created" are separate lines. Story: no action while preparing or loading; old figures after a failed re-read export their own time | Whether a reader notices the lines. **The spec must say** if the file also names the failed re-read |
| R-7 | **The download fails in a real browser**: the object URL is removed too soon, the link is not used, a phone opens a preview. A story that stubs the download stays green | Storybook: a click gives a blob of the right type with a name from the period and format only; decode it and compare with the table shown, filtered too | Saving in Safari, Firefox, Chrome and on a phone (charter 3) |
| R-8 | **The new buttons disturb the page**: focus lost, "Refresh" pending state shared, a third button breaks 320 px, names that do not say what is downloaded, silence after a failure | Story: keyboard press keeps the focus, accessible names in `uk` and `en`, 320 px without sideways scroll, axe. Exact Tab stop checks extended, not loosened | Screen reader and the browser's own download notice |

Two files of one period with different filters or cities get the same name, and the browser adds `(1)`. Accepted with the file name rule; the heading tells them apart.

## 4. NFR criteria needed

- **N-1. No formula from a name.** A city, district or department name starting with `=`, `+`, `-` or `@`, or holding `;` or `"`, stays one text cell in both files; our negative numbers stay numbers.
- **N-2. Same figures, same state.** Every number equals the rounded value on the page for the same answer and filters, and the file holds "Data as of" (or that it is unknown), the time of creation and every warning of the page.
- **N-3. Nothing personal.** Cells, file name and file properties hold no name, email or ID of a person or complaint.

**Record as "not in this slice"**

- No PDF (11g), no help article, look pictures or timing (11h), no alert list in the file (E-7), no stored export job and no server export (E-1).
- `ARCHITECTURE.md` (export job and routes) and API-17 in `TESTING.md` change with the slice; API-17 is then proven at unit and Storybook level.

**Not proven anywhere in this slice:** that Excel opens the files (only the owner's check), LibreOffice, Numbers and Google Sheets, and saving on real browsers and phones.

## 5. Exploratory charters

For the owner, by hand on the local stack.

1. **Real Excel (required, E-9).** Explore one XLSX and one CSV, opened by double click in Excel with Ukrainian region, using a department named `=1+1;"x"`, a district with `&` and `<`, and a filtered and an unfiltered export, to discover a repair warning, broken Cyrillic, one-column rows, a formula that runs, a name or period turned into a date, or numbers that `SUM` ignores. Check also the file properties for your name.
2. Explore the file beside the page (quarter with a negative difference, an unfinished period, one and both filters, a platform admin in two cities) to discover a number, order, name or heading that a manager would read wrongly.
3. Explore downloading in Safari, Chrome and one phone, pressing twice and using both buttons in a row, to discover nothing saved, a preview instead of a file, or a lost page state.
4. Explore export while `catalog-service` is stopped and while events are late (`analytics-service` just restarted) to discover a file that looks complete or claims "All districts" under a filter.
