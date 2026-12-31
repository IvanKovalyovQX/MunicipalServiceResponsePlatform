# Specification: stage2-report-pdf (slice 11g)

Stage 2, the statistics page is downloaded as PDF. Base: commit `5bf4941`. Sources: `reviews/reconcile.stage2-report-pdf.md` (P-1 to P-10; it wins over both analyses), `reviews/ba-business.stage2-report-pdf.md`, `reviews/ba-technical.stage2-report-pdf.md`, `REQUIREMENTS.md`, [the specification of 11f](../stage2-report-export/spec.md) ("11f spec"), the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`SP` is `apps/service-portal`, `ST` is `SP/src/statistics`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A controller, portal admin or platform admin takes the statistics on the screen as a finished PDF, to print it, attach it to a letter or keep the state of a day. A reader without the portal understands it from the paper alone: city, period, filters, data time, warnings, meaning of the metrics and page number (ANL-06 for PDF, ANL-07).

## 2. Scope

**In scope:** a third download button on `/statistics`; the PDF content; an own PDF writer in the portal; a cut Roboto Regular with its licence; new texts in `uk` and `en`. `SP` and `packages/i18n`.

**Out of scope:** the alert list and thresholds (P-6); a help article, pictures of `test:look`, timing, comparison of the page with all three files (11h); any service, gateway, API, event, permission, migration or setting change; a library; a print view; a choice of paper size or orientation; PDF/UA; a log of exports.

## 3. Decisions

All accepted by the owner on 2026-12-31.

| ID | Source | Decision |
|---|---|---|
| D-01 | P-1 | "Download PDF", one press, own small writer in the portal, no library |
| D-02 | P-2 | Roboto Regular cut to Latin and Cyrillic, committed with its licence after the licence is confirmed; loaded at the first press only |
| D-03 | P-3 | Texts and tables of the page; rows, order and filters of 11f; a dash for no figure |
| D-04 | P-4 | A4 landscape, column names on each page, no cut rows, foot with city, period and "Page 2 of 3" |
| D-05 | P-5 | The present sentences that explain the metrics are in the PDF |
| D-06 | P-6 | Units above their threshold are left out |
| D-07 | P-7 | While the file is made only the PDF button is busy; a second press does nothing; a failure shows the present message; no file of an old choice |
| D-08 | P-8 | Real text, title, language, marked headings and tables; no claim of PDF/UA |
| D-09 | P-9 | A letter that the font lacks becomes a visible replacement sign |
| D-10 | P-10 | The owner opens, searches and looks at the print preview of one Ukrainian PDF of several pages; help stays in 11h |

Licence, checked on 2026-12-31 (`reviews/pipeline.stage2-report-pdf.md`): SIL Open Font License 1.1, "Copyright 2011 The Roboto Project Authors", no reserved font name.

## 4. Functional behavior

### 4.1. Button, states, roles

- "Download PDF" / "Завантажити PDF", a secondary `Button`, after "Download XLSX" in the same row. The row wraps at 360 px and 320 px.
- No new right. It is shown exactly when the CSV and XLSX buttons are shown (11f spec 4.1): figures shown, also late, incomplete, unknown time, without a breakdown, all zeros, after a failed re-read, or for a platform admin whose city list failed. It is absent while statistics are being prepared, while the first reading or a changed choice loads, on an error without figures, for a platform admin without a city or with the city list still loading. Executor, guest and resident see no figures.
- CSV and XLSX stay as in 11f: made within the press, no request, never busy.

### 4.2. The press

1. The press fixes the content: the figures, choice, city name, language, warnings and file creation time of that moment. A re-read of the same choice that arrives later does not change the file.
2. The PDF button becomes `pending` (`aria-busy`, `aria-disabled`, focus stays). Its name does not change. A screen reader is told by an `Announcement` (`role="status"`, always on the page, visually hidden) that holds "The PDF is being made." / "PDF-файл створюється." while pending and is empty otherwise.
3. A further press of the PDF button does nothing. CSV, XLSX and "Refresh" keep working.
4. At the first press the font file is requested (one static file, no data request). Once read, it is kept in memory: later presses request nothing. A failed or wrong answer is not kept.
5. The file is saved, the button and the announcement return to rest. There is no success message.

**Cancelled making.** If the period, city, district or department changes, or the person leaves the page, before the file is saved, no file is saved and no failure is shown. The button of the new choice is at rest and can be pressed at once, also after changing back.

**Failure.** The one message of 11f for all three formats: "The file could not be made. Try again." / "Не вдалося створити файл. Спробуйте ще раз." (`statistics.export.failed`), an `Alert` of kind `error` above the row. It is removed at the next press of any download button and when the choice changes; a repeated failure is read out again. Causes: the font request fails (no network, status not 2xx), takes longer than 30 seconds, returns something that is not the font (such as the start page after a new release), or making or saving throws. The next press really tries again, with a new request. After a new release of the portal the old file name is gone, so only a reload helps (known limit).

### 4.3. File

- Name `msrp-statistics-<period>.pdf`, `<period>` as in 11f (`2026-01`, `2026-Q1`, `2026`). Type `application/pdf`.
- Properties: **title** `<Statistics> — <city>, <period name>`, for example `Statistics — Kyiv, January 2026` / `Статистика — Київ, січень 2026 р.`, shown by viewers as the window title (`DisplayDocTitle`); **language** `en` or `uk`. Nothing else: no author, creator, producer, subject, keywords, creation or change date, XMP or document ID.
- The creation time is only the visible line "File created …", taken from `ReportInput.createdAt`. The writer reads no clock: the same input and font give the same bytes.
- No name, email, ID of a person or complaint, address or host anywhere in the file (ANL-07). No link, script, action, form, annotation or attachment.

### 4.4. Content, top to bottom

All in the language of the page. "Existing" keys are under `statistics.`. City, periods, filters, times, unavailable names, warnings and their order are those of `reportOf` (11f spec 4.4 and 4.5).

| No. | Block | Tag | Content (`en` shown) | Texts |
|---|---|---|---|---|
| 1 | Title | H1 | `Statistics` / `Статистика` | existing `title` |
| 2 | Heading lines, each a line, label and value joined by `: ` | P | `City: Kyiv`; `Selected period: January 2026 (1 January 2026 – 31 January 2026)`; `Period before: …`; `District: All districts`; `Department: All departments`; `Data as of …` (absent without a time); `File created …` | existing |
| 3 | Warnings, each a paragraph, only when they apply | P | the five of 11f spec 4.5 | existing |
| 4 | Section `Figures` / `Показники` | H2, Table | columns `Metric`, `Selected period`, `Period before`, `Difference`; six rows. The first cell holds the metric name and, under it, its explanation (`about.*`) | existing |
| 5 | Section `Overdue now` / `Прострочені зараз` | H2, P, P | on its own line the share, such as `30.0% (3 of 10)`; under it `about.overdue` | existing |
| 6 | Note, when the answer has a breakdown | P | `transferred` | existing |
| 7 | Section `By district` / `За районами` | H2, Table | columns `District`, then `Submitted`, `Resolved`, `Rejected, %`, `Average resolution time`, `Resolved on time, %`, `Reopened, %`, `Overdue now` (8) | existing |
| 8 | Section `By department` / `За службами` | H2, Table | as 7, first column `Department` | existing |
| foot | every page | artifact | left `Kyiv · January 2026` (city and period name), right `Page 1 of 2` / `Сторінка 1 з 2` | new `export.page` |

- Blocks 7 and 8 follow the filters and breakdown as the page does (11f spec 4.6): a chosen district removes block 7, a chosen department removes block 8, without a breakdown there are neither (and no note, but the warning of block 3). Names, "(inactive)", "No department", "Unknown …" and order as on the page.
- Values are the page's texts, from the page's own functions: `33.3% (1 of 3)`, `25 d 16 h`, `less than an hour`, `+1`, `0.0 pp`, `−66.7 pp` (U+2212); in `uk` `33,3% (1 з 3)`, `25 дн 16 год`, `менше години`, `−66,7 в. п.`.
- No figure is the page's dash `—` (U+2014), never an empty cell or `0`. The dash has no hidden "no data" text in the file.
- Not in the file: the line "… compared with …" of the page (block 2 holds both periods), the alert list, thresholds, the sentence that thresholds are unknown, buttons.

**New texts** (`statistics.export.`):

| Key | `en` | `uk` |
|---|---|---|
| `downloadPdf` | Download PDF | Завантажити PDF |
| `preparingPdf` | The PDF is being made. | PDF-файл створюється. |
| `page` | Page {{page}} of {{pages}} | Сторінка {{page}} з {{pages}} |

### 4.5. Paper and layout

| Item | Value |
|---|---|
| Page | A4 landscape, 841.89 × 595.28 pt |
| Margins | 30 pt on each side; all text, the foot too, is inside them |
| Type sizes | title 16, section heading 12, heading lines, warnings, note and table cells 9, explanations and foot 8. **Smallest: 8 pt** |
| Font and colour | Roboto Regular only, black on white, thin grey rules between rows; nothing is told by colour |
| `Figures` widths | 392, 130, 130, 130 pt |
| District and department widths | 124 pt, then 7 × 94 pt |
| Cell padding | 4 pt left and right |

- Text wraps at spaces. No-break spaces (U+00A0, U+202F) are drawn as spaces and are not broken at. A word wider than its column is broken between characters. No text is cut off, shortened, shrunk or overlapping.
- A table that continues repeats its column row on the next page (as an artifact, so it is read once).
- A row is not divided between pages. Only a row taller than the free space of an empty page is divided between its lines; the column row is repeated.
- A section heading, its column row and the first data row are on one page. Block 5 is not divided.
- The foot names the city and period on every page; the page count is that of the whole file. A long foot text wraps and the content area gets smaller.

### 4.6. Letters and hostile names

- Every text is first normalised to NFC, so a letter typed as two signs (`и` + U+0306) is joined to `й`.
- Tab, CR and LF are drawn as a space. Every other code point without a glyph in the font (emoji, other scripts, control and invisible characters, U+FFFE, a combining mark that did not join) becomes one `U+FFFD` sign, which copies as `U+FFFD`.
- Names are drawn as written: no `'` in front, no escaping visible. Text goes into the file as glyph numbers in hexadecimal, the title as UTF-16BE in hexadecimal, so a name cannot become PDF syntax.

## 5. Technical design

One application, no contract, data or permission change. The application-architect view: the boundaries do not move; the new part is a pure writer inside the export folder of `SP`.

### 5.1. Modules

```mermaid
flowchart LR
  actions[export/report-actions.tsx] --> font[pdf/load-font.ts]
  actions --> doc[pdf/document.ts] --> report[export/report.ts]
  doc --> parts[parts.ts]
  page[figures.tsx, breakdown.tsx] --> parts
  actions --> write[pdf/write.ts]
  write --> layout[pdf/layout.ts] --> text[pdf/text.ts] --> ttf[pdf/ttf.ts]
  write --> objects[pdf/objects.ts]
  write --> tags[pdf/tags.ts]
  actions --> download[export/download.ts]
```

| Module (`ST/export/pdf/`) | One responsibility |
|---|---|
| `document.ts` | `ReportInput` to blocks of section 4.4 (headings, paragraphs, tables, foot). No PDF knowledge |
| `ttf.ts` | Read the committed TrueType file: `head`, `hhea`, `maxp`, `hmtx`, `cmap` (format 4), `OS/2`; glyph number and width of a code point. Throws on anything else |
| `text.ts` | NFC, replacement sign, measuring and wrapping |
| `layout.ts` | Blocks to pages of placed lines and rules (4.5) |
| `objects.ts` | PDF syntax: objects, streams, cross-reference table, strings |
| `tags.ts` | Structure tree, parent tree, marked content, artifacts |
| `write.ts` | `toPdf(document, fontBytes): Uint8Array`, pure and synchronous; runs in Node too |
| `load-font.ts` | Fetch with a 30 s limit, check, keep a good answer; tests can clear it |

- **Sharing the row texts.** `valuesOf` and the row texts of `figures.tsx` (current, previous, difference) and of `breakdown.tsx` (the seven values of a part) move to `ST/parts.ts`, without React. Page and PDF call the same functions. No page text or markup changes; the dash keeps its spoken words on the page.
- `report.ts` and the CSV and XLSX writers do not change behaviour. The PDF takes title parts, heading lines, warnings and note from `reportOf`, not its 14 columns. `download.ts` gets `pdf: 'application/pdf'`. `report-actions.tsx` keeps `WRITERS` for the two synchronous formats.
- **Cancelling.** Any change of the period, city, district or department ends the making for good, also when the person changes back (4.2, AC-10); so does leaving the page. This is checked after the wait; a cached answer of the new choice may keep the row mounted.
- The writer code is in the main script (expected under 10 KB gzip; not measured). Only the font is loaded later, as a file of its own, so a failed load can really be tried again (a failed `import()` is kept by some browsers).
- Each file stays within 150 to 300 lines; none is split to reach a number.

### 5.2. PDF format

- PDF 1.7. One embedded font for all text: `Type0` with `Identity-H`, `CIDFontType2`, `FontFile2` (the whole committed file, no cutting at run time), widths, font descriptor, and a `ToUnicode` map, so that select, search and copy give the letters. One code point is one glyph; no kerning or ligatures.
- **No compression.** `CompressionStream` is in current browsers and would make the file smaller, but it is not needed at this size, adds a browser condition, and plain streams let a test read the file.
- Marked structure: `MarkInfo /Marked true`; `Document` with `H1`, `H2`, `P`, `Table`, `TR`, `TH` (with `Scope` column or row), `TD`. Every drawn text is marked content of one element or an artifact. No PDF/UA identifier.
- Test helper `ST/export/pdf/pdf-reader.ts` (as `zip-reader.ts`): page size, text by page with positions, structure tree, title, language. It reads only what this writer writes. 11h uses it.

### 5.3. Font

In `ST/export/pdf/font/`:

| File | Content |
|---|---|
| `Roboto-Regular-cut.ttf` | Static Regular, TrueType outlines, at most 100 KB. Code points U+0020–007E, U+00A0–017F, U+02BC, U+0400–04FF, U+2013, U+2014, U+2018, U+2019, U+201C–201E, U+2022, U+2026, U+2116, U+2212, U+FFFD, where the source has them. The copyright and licence records of the font stay |
| `OFL.txt` | The licence text with the copyright line |
| `README.md` | How to make it again: source address at a fixed commit or release, its SHA-256, tool and version (`fonttools`: fix the instance if the source is variable, then `pyftsubset`), the exact commands, the SHA-256 of the result |

`fonttools` is run by hand and is not a dependency of the repository. A unit test checks that the file has every letter that the fixed texts of `uk` and `en` statistics use, `ґҐєЄіІїЇ`, `’`, `ʼ`, `—`, `–`, `−` and U+FFFD. If the source has no U+FFFD glyph, the build stops and asks.

### 5.4. Compatibility and documents

A rollback of the portal removes the button. Older servers work. Criteria that grow, all additions: 11f AC-09 and AC-NFR-01 (third button; Tab order Refresh, CSV, XLSX, PDF); `stage2-city-statistics` AC-08, AC-10, AC-NFR-02 and `stage2-statistics-breakdown` AC-08 (the same). 11f AC-10 stays as written for CSV and XLSX. 11f spec 5.1 ("11g writes the same model as PDF") holds for heading, warnings and note only (D-03). Exact Tab checks may be extended, not loosened.

Applied by the build; this specification edits none.

- **`ARCHITECTURE.md`**, paragraph "Export": "**Export** (ANL-06). The CSV, XLSX and PDF files of the statistics page are made in the staff portal from the answer of `GET /staff/analytics/summary` that the page shows. There is no export route, job or stored file. The PDF is made by the portal's own writer with a committed font (Roboto Regular, cut, OFL-1.1), which the portal loads at the first press."
- **`TESTING.md`**, row API-17: "| API-17 | Not an API test: the CSV, XLSX and PDF export is made in the staff portal. Unit and Storybook tests of `service-portal` prove that each file matches the page and holds no resident data; the access and content tests of the summary stay | ANL-06, ANL-07 |"
- **`SLICES.md`**: 11g `done` when accepted; S2-5 answer "XLSX: own writer (11f). PDF: own writer, no library (11g)"; row 11h: "Closing: dashboard and all exports (CSV, XLSX, PDF) match on the reference dataset (the files hold no alert list and no thresholds, which is not a mismatch); help articles, also on the downloads; pictures, speed, recovery and rollback with the new service; release page".
- **Other:** the comment on `TYPES` in `download.ts`; `docs/PROJECT-SPECIFICATION.md` through `ba-spec-update`.

**Left for 11h:** the help article (recorded exception to DOC-05 and the definition of done, D-10); pictures; the comparison of page, CSV, XLSX and PDF on the reference dataset, for which the text of the PDF is read by `pdf-reader.ts`.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Privacy, security | No person, ID, address or active content; a name stays text | AC-03, AC-05 |
| Size and loading | Reference PDF at most 300 KB; font not requested before the first PDF press; font file at most 100 KB | AC-03, AC-08 |
| Performance | 100 districts and 50 departments: made within 2 s once the font is there, at most 1 MB (risk.md N-2) | AC-03 |
| Main script | Grows by at most 10 KB gzip; read from the build output by the developer and reviewer | none (O-6) |
| Accessibility of the file | Real text, title, language, tagged headings and tables | AC-06 |
| Accessibility of the page (NFR-02, NFR-03) | No violation; 320 px and 360 px; keyboard | AC-NFR-01 |
| Real viewer and print | Opens, searches, previews | AC-NFR-02 |

**Tests:** unit (document, text, font, layout, writer; known letters against glyph numbers and widths typed by hand from the committed font, because a reader of the same author can share a mistake of the writer) and Storybook (button, states, captured file against the tables shown, axe). No new contract or API test: no request to a service changes. No integration test, browser journey or CI.

**Known limits, not proven:** real Safari may refuse a download that starts after a wait; phones, Acrobat, a screen reader, a real printer and a PDF/UA check are not tested. A4 landscape needs zoom on a phone. The file name does not tell cities or filters apart; the heading does.

## 7. Open points

Choices that the owner did not make. The text and criteria are written for them.

| ID | Choice made | Reason |
|---|---|---|
| O-1 | The note on transferred complaints stands before the district table, not under the tables as in CSV and XLSX | P-3 asks for the page's layout |
| O-2 | Sizes, margins and column widths of 4.5; smallest type 8 pt | Eight columns fit A4 landscape at 9 pt |
| O-3 | Title `Statistics — <city>, <period>`; no creation time or program name in the properties | Smallest, and nothing about the person or computer |
| O-4 | Busy state is also announced by a new hidden sentence; no success message. [risk.md](risk.md) section 2 recommends no new live message | `aria-busy` alone is mostly not read out |
| O-5 | The font request gives up after 30 s | Otherwise a hanging request leaves the button busy for ever |
| O-6 | Writer code in the main script (at most 10 KB gzip more), only the font loaded later. [risk.md](risk.md) N-1 proposes to load the writer with `import()` too (main script at most 5 KB more) | A failed load can be tried again in every browser; the owner asked for late loading of the font only |
| O-7 | No compression | Simplest; readable by a test; size stays small |
| O-8 | A language switch during the making does not cancel: the file has the language of the press | It changes no figure or filter |
| O-9 | The dash has no spoken "no data" inside the PDF | P-8 asks for headings and tables only |
| O-10 | Replacement sign is U+FFFD; combining marks that do not join are replaced | One visible sign, no placing of marks |

## 8. As built

Accepted by the owner on 2026-12-31. Built as specified; O-1 to O-10 were approved.

- Main script 230,746 to 235,580 bytes gzip (+4.9 KB, limit 10 KB). Font 44,392 bytes (limit 100 KB).
- After the review: a divided row starts on a new page when not even its first line fits; combining marks that do not join are replaced also when the font has them; the document title is normalised like the other texts.
- Known limit, backlog B-1: a new press after an abandoned one shares what is left of the 30 seconds.
- [Traceability](traceability.md).
