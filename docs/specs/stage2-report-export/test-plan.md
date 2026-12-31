# Test plan: stage2-report-export (slice 11f)

Base `f50444f`. Inputs: `spec.md`, `acceptance-criteria.md` (12), `risk.md`. Layers: unit, contract, API, Storybook only. **No integration test is written or run at any stage**, no browser journey, no browser tester, no CI. E2E budget 0. No suite was run for this plan; statements about the code come from reading it.

Short paths: `SP` = `apps/service-portal/src`, `EX` = `SP/statistics/export`. `ex.stories` = the new `SP/statistics-export.stories.tsx`; `exs.stories` = the new `SP/statistics-export-states.stories.tsx`. New titles start with `stage2-report-export AC-NN` and the requirement IDs. Names of new modules, keys and props are proposals.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Lines and table of the report, `en` and `uk`, no alerts | unit; storybook support | Pure function of the answer; only the page shows parity with the table | new `EX/report.spec.ts`, `EX/csv.spec.ts`; `ex.stories`: `JanuaryFile` | automated |
| AC-02 | Filters North, North and Roads, no department | unit; storybook support (b) | Pure function | `EX/report.spec.ts`; `ex.stories`: `FilteredFile` | automated |
| AC-03 | Empty against zero, differences of shown values, under one hour | unit | Arithmetic | `EX/report.spec.ts`; `packages/contracts/src/statistics.spec.ts` | automated |
| AC-04 | Warnings, unavailable names, failed re-read, unfinished period | unit; storybook (e)(f) | Model rules; (e)(f) come from page state | `EX/report.spec.ts`; `ex.stories`: `CityListFailed`, `AfterFailedRefresh` | automated |
| AC-05 | CSV bytes: mark, CRLF, `;`, comma, minus | unit | Bytes | `EX/csv.spec.ts` | automated |
| AC-06 | Hostile names in both files | unit | Pure writers | `EX/csv.spec.ts`, `EX/xlsx.spec.ts` | automated |
| AC-07 | ZIP and cells of the XLSX | unit | Bytes read back | `EX/xlsx.spec.ts` | automated |
| AC-08 | File names, types, nothing personal, five parts | unit; storybook (name, type, the signed-in person) | Only the page has `me` | `EX/report.spec.ts`, `EX/xlsx.spec.ts`; `ex.stories`: `JanuaryFile` | automated |
| AC-09 | Buttons in each state of spec 4.1 | storybook | Page states | `exs.stories`; `ex.stories`: `NewPeriod` | automated |
| AC-10 | Press, keys, twice, no request, failure | storybook | Browser behaviour | `ex.stories`: `Presses`, `FailedAndGood`, `FailureGoneWithPeriod` | automated |
| AC-NFR-01 | Widths, axe, wrap, Tab order, names | storybook | The runner checks these | `exs.stories`: `Buttons`, `FailedShown` | automated |
| AC-NFR-02 | Both files in real Excel | acceptance-only | No automated layer has Excel | none; section 8 | owner, by hand |

## 2. Test data and hand-made values

### 2.1. Recalculated from the reference dataset

Seconds divided by 3600, half up; shares in tenths, half up; differences from the rounded values.

| Figure | Calculation | Value |
|---|---|---|
| City average, Jan / Dec | 6652829 / 3 / 3600 = 616.00; 1425599 / 3 / 3600 = 132.00 | 616; 132; difference 484 |
| City shares, Jan / Dec | rejected 1/4, 1/4; on time 1/3, 3/3; reopened 0/3, 2/3 | 25.0, 25.0; 33.3, 100.0; 0.0, 66.7; differences 0.0, -66.7, -66.7 |
| North, Jan / Dec average | 1209630 / 3600 = 336.0; 216000 / 3600 = 60.0 | 336; 60; difference 276 |
| South, Lighting, Roads average, Jan | 5443199 / 2 / 3600 = 756.0; 4838400 / 3600 = 1344; 1814429 / 2 / 3600 = 252.0 | 756; 1344; 252 |
| Overdue now | city 3/10, North 2/4, South 1/6, Lighting 1/4, Roads 1/5, no department 1/1 (C18) | 30.0, 50.0, 16.7, 25.0, 20.0, 100.0 |
| Q3 2025 average | 4881599 / 3600 = 1355.999 | 1356 |
| North with Roads, Jan / Dec | C11 / C07; closings 1 / 2; C09 has no unit, so rejected 0 of 2 | the three rows of AC-02 (b) |
| North departments, Jan | Roads: C11, C11.1, active C21; Lighting: C13, active C15 and C22; no department: active and overdue C18 | the rows of AC-02 (a) |
| Times | 12:00Z and 12:05Z on 30 March 2026, Kyiv UTC+3 | 15:00; 15:05 |

**Result: no mismatch.** Every number of spec 4.8 and of AC-01, AC-02 (a)(b), AC-03, AC-05 agrees with the dataset sections 5.3 and 5.8 (Q3 2025 with 5.4; Q2 2025 is all zeros, read from the event list, which has no event of the city between April and June). Order in `en` and `uk` agrees with the collation of the names. AC-02 (c) states no numbers; the test checks its lines and which rows exist.

### 2.2. Fixtures

- New `EX/report-fixtures.ts`, typed by hand from section 2.1: City A as `Kyiv` / `Київ`, `Europe/Kyiv`, `me`-free `ReportInput`s for January, North, North and Roads, no department, `2025-Q3`, March, no complaints. Do not import `statistics/story-data.ts` into a unit test: it pulls in React and Storybook. `t` comes from `createI18n(locale)`.
- Made values: AC-03 (b) 2 closed and 1 rejected against 5 and 1 (33.3, 16.7, 16.6); (c) one closing of 3599 s and of 3600 s; (d) all zeros.
- Hostile names: AC-06 list, plus one each starting with tab and CR, `a=1` (no prefix), `a_x0041_b` (written `a_x005F_x0041_b` in XML), U+0001 (XLSX: U+FFFD).
- Stories: the present `january`, `inNorth`, `roadsInNorth` of `statistics/story-data.ts`. They already hold the dataset figures and alerts. The city there is `Test City` / `Тестове місто` (`controller.city`), not `Kyiv`. For AC-08 the story signs in `{ ...controller, name: 'Olena Test', email: 'olena@example.test' }` (section 9, 1).

## 3. Unit tests (15 new; a `test.each` counts as one)

| # | Where | What |
|---|---|---|
| 1 | `packages/contracts/src/statistics.spec.ts`, new test AC-03 | Numbers: 1/3 is 33.3, 1/400 0.3, 3/2000 0.2; average 3599 s 0, 3600 s 1, 5399 s 1, 5400 s 2; `null` without a whole or a resolution |
| 2 | same, new test AC-03 | Differences from the shown values: 16.6, -66.7, 0 (not -0), 484; `null` when either side is `null` |
| 3 | new `packages/i18n/src/statistics-export.spec.ts` | `statistics.export` in both languages equals the texts of spec 4.2, 4.4, 4.5, 4.6, typed literally (section 9, 3) |
| 4 | `EX/report.spec.ts` AC-01 | `en` and `uk` model: every line, column and row. Presence first: the input holds two alerts; no "threshold" or "поріг" in the output |
| 5 | same, AC-02 | (a), (b), (c) |
| 6 | same, AC-03 | (a) to (d); no cell starts with `+` |
| 7 | same, AC-04 | (a) to (g); warnings in order; `Name unavailable`, never "All …" or an ID |
| 8 | same, AC-08 | Names for `2026-01`, `2026-Q1`, `2026`; both types; presence first: the input holds UUIDs; no cell does. `fileNameOf` is a pure export of `download.ts` |
| 9 | `EX/csv.spec.ts` AC-01 | The whole `en` file of spec 4.8 as one string (`¶` as an empty line), compared with the bytes |
| 10 | same, AC-05 | `uk` January and North: first three bytes `EF BB BF`; every `\n` follows `\r`; empty lines; the two lines of AC-05; no quote or `'` before a number |
| 11 | same, AC-06 | Each hostile name is one cell with the exact text of AC-06 |
| 12 | `EX/xlsx.spec.ts` AC-07 | ZIP read by its directory: end record, method 0, sizes, offsets, CRC-32, date 1980-01-01, local header equal to central entry. Ukrainian content, so bytes differ from characters |
| 13 | same, AC-07 | Cells by reference equal the CSV cells of the same model, `uk` January and North: types, `25`, `-66.7`, no cell for empty, skipped row numbers, sheet name in both languages, no styles |
| 14 | same, AC-06 | Hostile names: inline text equal to the page name, escapes, `_x005F_`, U+FFFD, no `<f`, every part well-formed |
| 15 | same, AC-08 | Exactly the five parts, no `docProps`, no UUID or `@` in any part |

The CSV expectations are typed strings, never built by the writer. `uk` numbers use a decimal comma in CSV and a point in XML.

### 3.1. Reading the XLSX back without a new library

- **No library is available to import.** `service-portal` has no unzip and no XML parser. `fflate` is in the store only under `pmtiles`, and `xmlbuilder` only writes; pnpm does not let the portal import either.
- **ZIP:** a test-only reader `EX/zip-reader.ts` (about 50 lines, `DataView`) reads the end record, the central directory and the local headers. Entries are stored, so content is a slice. CRC-32 is checked with `crc32` of `node:zlib`, which is independent of the writer's own.
- **Outside check:** the same bytes are written to a temporary directory and checked with `unzip -tq` and, for each part, `xmllint --noout`, through `execFileSync`. Both are system programs of this Mac (`/usr/bin`), not dependencies. A machine without them fails the test; it is not skipped.
- **Cells:** a strict regular expression over `sheetData`. After removing every matched row and cell nothing may remain, so no unread element can hide. Presence first: the expected number of rows is asserted.
- Storybook does not read the XLSX. `DOMParser` there would be a second XML parser and is not needed.

## 4. Storybook (19 new stories, each played in `uk` and `en`)

### 4.1. Capturing the download

A helper `SP/statistics/export-story-kit.tsx`, set up in `beforeEach` and restored after it:

- `spyOn(URL, 'createObjectURL')`, calling through, keeps each `Blob`; `spyOn(URL, 'revokeObjectURL')` keeps each URL.
- `spyOn(HTMLAnchorElement.prototype, 'click')` records `download`, `href` and whether the URL was already revoked, and saves nothing. So `download.ts` must use `link.click()`.
- The bytes are read with `blob.arrayBuffer()` (never `fetch`, which the portal mock takes over) and decoded with `ignoreBOM: true`; the mark is asserted from the bytes.
- **Presence before absence:** 0 downloads before the press, then exactly 1; the URL not revoked at the click, then `waitFor` revoke with that URL; the summary request is in `asked()` before "no new request" is asserted on `requested.length`; an alert is seen before it is asserted gone; a button is found before it is asserted absent.

### 4.2. Comparing the file with the table shown

Read the screen first, then press. A converter in the helper makes the 12 cells C to N from the shown texts: a count as it is; `33.3% (1 of 3)` or `33,3% (1 з 3)` gives the share `33,3` and the counts 1 and 3 (so E, H, J, M, L and D + E are all checked); `25 d 16 h` / `дн`, `год` gives 616; "less than an hour" gives 0; the dash gives an empty cell; `pp` / `в. п.` and U+2212 give the difference. Compared: the three figure rows (the difference of E, H, J is computed from the two rows; L to N of the first row come from "Overdue now"), every row of both part tables with its name and order, the "Data as of" text of the status region, and the note. The number of compared rows is asserted. "File created" must equal `formatTime` of the moment just before or just after the press.

### 4.3. Stories

`ex.stories` (8):

| Story | Proves |
|---|---|
| `JanuaryFile` | Signed in as `Olena Test`, name seen on the page. CSV equals the tables; no alert, unit or threshold line; both names and types of AC-08; neither file has the name or email (XLSX searched as bytes: entries are stored) |
| `FilteredFile` | North and Roads: heading lines, three rows only, equal to the table |
| `NewPeriod` | Buttons shown; period changed with the answer held: absent; released: present; the new file has the new name and period line |
| `CityListFailed` | Platform admin: `City;Name unavailable`, buttons present (PATIENCE) |
| `AfterFailedRefresh` | Page alert seen; file has the failed-refresh line and the earlier data time |
| `Presses` | Click, Enter, Space, two presses: one download each, no request, focus on the button, no `aria-busy` |
| `FailedAndGood` | `createObjectURL` throws once: the alert text, above the row, figures and focus stay; a second failure is a new element; a good press removes it |
| `FailureGoneWithPeriod` | Alert seen, another period: gone |

`exs.stories` (11):

| Story | State |
|---|---|
| `CityListLoading` | Platform admin, `/cities` held: figures and "Refresh", no buttons; released: both |
| `FilterLoading` | Both seen, then a changed district with no answer: none |
| `Preparing` | None; the preparing text seen first |
| `ErrorWithoutFigures` | 503: the alert seen, none |
| `WithoutCity` | Platform admin: "choose a city" seen, none |
| `Executor` | "No access" seen, none |
| `LateIncompleteUnknown`, `WithoutBreakdown`, `AllZeros` | Both, after "Refresh" |
| `Buttons` | Order "Refresh", CSV, XLSX; visible text is the name; Tab with visible focus; wraps at 320 |
| `FailedShown` | The row alone, starting with the error: checked at every width in both languages |

- **Known trap.** The runner repeats `beforeEach` but not `play` at a change of language, so it cannot see in English an error made by a press. `report-actions.tsx` therefore renders a presentational row that takes the error as a prop; `FailedShown` renders that row (as `LongNamesExpanded` did in 11e-1).
- Parameters: `LOOK` (`forced`, `windows: [[320, 800]]`, `axeAt: [320]`) on both files; 360 and 1280 are taken by the runner. `Buttons` also `focusAt: [[360, 800], [1024, 768]]` and, for the 320 and 360 wrap, the sideways scroll check of the runner.

## 5. Present tests and stories

### Change by design (extend, never loosen)

| File | Change |
|---|---|
| `SP/statistics-states.stories.tsx`, `Keyboard`, `KeyboardOnPhone` | 11 stops become 13. "Refresh" is no longer the last: walk to it, assert focus, Enter and the refetch as today, then Tab to CSV and XLSX |
| `SP/statistics-breakdown-states.stories.tsx`, `Keyboard` | 7 buttons become 9; same split before `expect(refresh).toHaveFocus()` |
| same, `KeyboardUnavailable` | Add the two stops after "Refresh" |
| `SP/statistics-breakdown.stories.tsx`, `expectChoices` (used by `SpecialRows`, `SpecialRowsPhone`) | The exact button list ends with "Refresh", CSV, XLSX |
| `packages/contracts/src/statistics.spec.ts` | New tests only; every present line unchanged |
| `packages/ui/.storybook/test-runner.ts` | `Olena Test` added to `TYPED_DATA` (section 9, 1) |

### Must stay unchanged

All present assertions of `statistics.spec.ts` (page texts keep their results after the new numeric functions); `statistics-pages.stories.tsx` (the buttons have no icon, so the one-picture assertion of `January` stays); `statistics-alerts*.stories.tsx`; `SP/statistics/alert-order.spec.ts`, `periods.spec.ts`; the story kits and `story-data.ts`; `packages/i18n` `complaint-texts.spec.ts` and `index.spec.ts`; all pacts, `tests/api`, every service test, `scripts/*.spec.mjs`. `breakdown.tsx`, `figures.tsx`, `statistics-page.tsx` and `alerts.tsx` change only where `nameOf`, `METRICS`, `measuresOf` and `noticesOf` move to `parts.ts`; a red page story after that move is a finding, not an edit.

## 6. Deliberate breaks

Each made once by hand, seen red, reverted.

| AC | Break | Red in |
|---|---|---|
| AC-01, 02 | Fill L to N for the period before; keep district rows under a district filter | `report.spec` 4, 5; `JanuaryFile`, `FilteredFile` |
| AC-03 | `33.3 - 16.7` in floats or unrounded difference; `0` for an empty share; `NO_FIGURE` in the file | contracts 2; `report.spec` 6 |
| AC-04 | "All districts" when the chosen district has no name; drop the failed-refresh line | `report.spec` 7; `AfterFailedRefresh` |
| AC-05 | Drop the mark; `\n` only; decimal point | `csv.spec` 10 |
| AC-06 | No formula guard; guard applied to numbers; guard before "(inactive)" or after quoting; `&` not escaped | `csv.spec` 11, `xlsx.spec` 14 |
| AC-07 | Sizes or offsets in characters; wrong CRC; percent value divided by 100 | `xlsx.spec` 12, 13 |
| AC-08 | Add `docProps/core.xml`; file name from the address | `xlsx.spec` 15; `NewPeriod` or `report.spec` 8 |
| AC-09 | Buttons outside the loaded figures or in `PREPARING`; shown while the city list loads | `exs.stories` |
| AC-10 | Revoke the URL before the click; a request on press; `pending` from "Refresh" removes focus; same alert element on a second failure | `Presses`, `FailedAndGood` |
| R-7 | The report built without the choice (always "All …") | `FilteredFile` |

## 7. Not proven

- That Excel opens either file, and what it does with them: only AC-NFR-02.
- LibreOffice, Numbers, Google Sheets; saving in real Safari, Firefox, Chrome and on a phone (the story replaces the click, so no file reaches a disk); a download blocked by the browser.
- Page and real server together: the answers are typed. `AC-04` (d) exists only in the model, not on a real server.
- Screen reader speech, 200% zoom. The export error at 320 px in English only through the row alone.
- Names with a lone surrogate, and very large numbers of departments.

## 8. AC-NFR-02: the owner's check (before the sign-off)

On the local stack, language `uk`, Excel with a Ukrainian region. Add a department named `=1+1;"x"` in the admin panel and give it a unit so that it gets a row (not checked for this plan whether a department without a unit is listed); a district name with `&` and `<` is useful. Download one CSV and one XLSX, open each by double click: no repair or warning; Cyrillic readable; own columns; `SUM` over a column of counts and a share column; no formula runs (the CSV shows `'`); file properties hold no person's name. Repeat after any change of a writer.

## 9. Problems in the spec and criteria

| # | SPEC-ISSUE | Planned handling |
|---|---|---|
| 1 | AC-08 names `Olena Test`. The page shows the name, and the Ukrainian language check of the runner rejects two Latin words. Spec section 2 allows only one export line in `packages/ui` | One entry in `TYPED_DATA` of the runner. It is test data, not a weaker check |
| 2 | AC-NFR-01 asks for the error state in `uk` and `en` at three widths. A story of the page cannot give the runner that state in English | The row alone (section 4.3). Needs the presentational split, which spec 5.1 does not name |
| 3 | The text tables of spec 4.4 to 4.6 do not have the form that `complaint-texts.spec.ts` reads, and spec 4.2 names no keys for the two buttons and the error | A literal test (unit 3); keys `statistics.export.downloadCsv`, `downloadXlsx`, `failed` |
| 4 | Spec 5.5 says "exact Tab checks may be extended" but not that "Refresh" stops being the last button, which three present assertions rely on | Section 5 |

None changes a criterion or a number.

## 10. Regression scope and commands

Mains power, `caffeinate -u -i -s`. No service needs to run.

Build loop, narrowest first:

```bash
pnpm --filter @msrp/contracts test:unit
pnpm --filter @msrp/i18n test:unit
pnpm --filter service-portal test:unit
pnpm --filter service-portal typecheck
pnpm test:storybook statistics
```

Gate, once before acceptance and again only if code changed:

```bash
pnpm lint
pnpm typecheck
pnpm test:unit          # includes node --test scripts/*.spec.mjs
pnpm --filter @msrp/contracts check:generated
pnpm --filter service-portal build
pnpm test:storybook
```

`pnpm test:contract` and `pnpm test:api` are **not needed**: no service, gateway, OpenAPI file, event, client call, permission or migration changes, and no pact or API test reads the portal's export or the new texts. The only shared code a service also imports is `packages/contracts/src/statistics.ts` (`analytics-service`, `notification-service`); it only gains exports, and `pnpm test:unit` and `typecheck` cover both. If the build touches a service, a route, the portal API client or an OpenAPI file, raise the tier (`risk.md`) and run both.

Not run, to name in the hand-off: `test:contract`, `test:api`, `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 11. Counts

- New tests: unit 15, contract 0, API 0, Storybook 19 stories; integration 0, E2E 0.
- Primary layer per AC (12): unit 8 (AC-01 to AC-08), storybook 3 (AC-09, AC-10, AC-NFR-01), acceptance-only 1 (AC-NFR-02).
- Acceptance check: `ui` 0; `automated` 11; owner by hand 1.
- **E2E budget: 0.** Nothing for the Playwright agents.
