# Risk triage: stage2-report-pdf (11g)

2026-12-31. **Tier: Standard, confirmed.** The staff portal makes a PDF of the figures that are on the screen (P-1), with its own writer and a cut font (P-2). No service, route, contract, migration, stored state, access rule or library changes.

**Raise to Critical** if the build changes who may read the statistics, puts into the file anything that the page or the files of 11f do not hold (except the explanations of P-5 and the page foot), or changes a service, route or contract. A PDF library (second choice of P-1) keeps the tier, but the human sees it first (S2-5).

No suite was run. Findings come from reading code, the reports and the decisions. Points marked "not checked" are general knowledge.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no | No new request for data. The server has checked role and city for the figures on the screen |
| `pii` | no, to be kept so | The writer gets what `ReportInput` gets: totals, IDs, catalog names. `me` (name, email) is in `statistics-page.tsx` and must not reach it. PDF properties are a new place where it could |
| `money` | no | Nothing of the kind |
| `data-integrity` | no stored data | The risk is a wrong or missing number or letter on paper (R-1 to R-4) |
| `external-input` | yes | Names of cities, districts and departments are free text and go into the PDF |
| `perf` | yes, small | No query. A new load at the press, work on the main thread, a size that grows with districts and departments |
| `ui` | yes | A third download button with a busy state on `statistics-page.tsx` (P-7) |
| `public-contract` | no | No API or event. No program reads the file |

## 2. Specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | no | `external-input`, covered below | Own text is written as glyph numbers and the title as hexadecimal, so a name cannot become PDF syntax. No link, script or form. Unit tests (R-7) and code review prove it |
| performance | no | `perf`, covered below | No server load. N-1 is a look at the build output, N-2 one unit test |
| accessibility | no | `ui`, covered below | One `Button` of `packages/ui` in the existing row. Stories and axe prove the page; unit tests prove the marks in the file. **Change to yes** (Storybook only) if the build adds a new component, menu or dialog, or changes `Button` or another part of `packages/ui` |

No pass may use a browser tester: the owner allows unit, contract, API and Storybook tests and one check by hand.

**The busy state and its announcement are new, and the spec must decide the announcement.** `Button pending` sets `aria-busy` and `aria-disabled`, dims the button and shows a progress cursor; the text does not change. Screen readers mostly do not announce `aria-busy` on a button (not checked). Recommended: no new live message, because the wait is short and ends with the browser's download or the existing alert. A story proves the two attributes, the kept focus, the ignored second press and that the state always ends. If the spec wants a spoken "preparing", it is a new text in `uk` and `en` and is proven by a story; no screen reader result is then claimed.

**For code review:** the writer and the font are reached only through `import()` and a file URL; the writer takes no `me`; properties are title and language only; the font has its licence text beside it; the page still shows the same texts after the row texts were moved out of the components; `pnpm --filter service-portal build` for N-1.

## 3. Main risks and the cheapest test layer

| ID | Risk | Cheapest proof | Stays unproven |
|---|---|---|---|
| R-1 | **The text is right, the picture is not.** The writer has two maps (letter to shape, shape to letter). A wrong shape, width or a cut letter made of parts (`ї`, `й`) can pass a test that reads the text back | Unit: known letters against glyph numbers and widths typed by hand from the committed font; every part of a composite glyph is in the file | **Only eyes** (charter 1). A test reader by the same author can share the writer's mistake |
| R-2 | **A sign of our own is missing** and prints as the replacement sign: `’`, `ʼ` (U+02BC, common in Ukrainian names, outside the Latin and Cyrillic blocks), `–`, `—`, `−`, `№`, `«»`, no-break spaces of dates | Unit: every text of the report in `uk` and `en`, the dataset and these signs give no replacement; `и` + breve becomes `й`; an emoji gives one sign, not two | Rare scripts (P-9, accepted) |
| R-3 | **The tables differ from the page**, or the move of the row texts changes the page | Unit: the PDF model against texts typed by hand for dataset 5.3, unfiltered and with each filter; dash, signs, "less than an hour". Existing stories and specs of the page unchanged | - |
| R-4 | **Pages lose or repeat rows**, cut a row, leave a heading alone, count "Page 2 of 3" wrong; a very long name or a word wider than its column loops or runs over the next cell; 8 columns in Ukrainian break inside a heading word | Unit with many parts: every row once and in order, headings on each page, foot on each, all text inside the margins and its column; a 500-letter word ends; 0 and 1 part | Overlap and readability as a person sees them (charter 1) |
| R-5 | **The file does not open** or cannot be searched: wrong byte offsets, lengths counted in letters, broken letter map, broken tags | Unit: read the file back by its own table of offsets; extract Ukrainian text through the letter map; structure tree holds headings, table and header cells, and every marked piece is in it | Preview, Acrobat, browser viewers, print (charter 1) |
| R-6 | **A file of an old choice, or two files.** With a cached choice the row stays on the page, so a slow load can save the figures that were left. It can also save after leaving the page. CSV and XLSX must stay at once | Story with a held load: second press, then change to a cached choice, then leave: no file. Figures and times are of the press (11f AC-10 kept) | - |
| R-7 | **A hostile name** breaks the file or the title | Unit: the names of 11f AC-06, `)`, `(`, `\`, `>>`, a control character, right-to-left marks; they come out as plain text and no `'` is added | Right-to-left marks may reorder the look |
| R-8 | **The load fails.** Offline, or after a new release, when the old address can answer with the page and status 200, not the font. A failed `import()` can stay failed in some browsers until reload (not checked), so "try again" may not help | Unit: a failed load, then success on the next call (no kept rejected promise); HTML given as the font fails and saves nothing. Story: alert, button free again | A real release and real offline (charter 3) |
| R-9 | **The download is refused after the wait** (Safari, phones), or the portal grows for everyone | Story: a blob of the PDF type with the file name. Build output for N-1 | Safari and phones (charter 3) |
| R-10 | **The new button disturbs the page**: Tab order, 320 px and 360 px, unclear name | Story: accessible name in `uk` and `en`, keyboard, no sideways scroll, axe. Exact Tab checks of 11f extended, not loosened | - |

## 4. NFR criteria needed

The limits are proposals; the spec may change the numbers but should keep a number.

- **N-1. The portal does not grow for those who make no PDF.** The writer and the font are loaded only at the first press of "Download PDF" and are not in the main script, which grows by at most 5 KB gzip over `5bf4941` (about 231 KB then). What the first press loads is at most 80 KB gzip.
- **N-2. A large city stays quick and small.** For 100 districts and 50 departments with long Ukrainian names, the file is made in at most 2 seconds after loading (unit test) and is at most 1 MB.
- **N-3. Nothing personal.** Pages, file name, properties and tags hold no name, email or ID of a person or complaint; the properties are the title and the language only, with no author, creator or producer.

**Record as "not in this slice"**

- No help article (11h, second exception to DOC-05), no alert list (P-6), no PDF/UA claim and no checker run (P-8), no server export.
- `ARCHITECTURE.md` line 230 and API-17 in `TESTING.md` change with the slice.
- The licence check covers Roboto under OFL-1.1: a fixed Regular must be committed with its licence text, and the licence records inside the font are kept when it is cut.

**Not proven by any allowed check:** how the file looks in Acrobat, browser viewers and phones, a real printer, a screen reader on the file or on the busy button, saving in Safari and Firefox.

## 5. Charters for the owner's hand check

By hand on the local stack. Charter 1 is the check of P-10; the others are optional. Repeat charter 1 after any change of the writer or the font.

1. **The file itself (required).** Explore one Ukrainian PDF of several pages, with a district named `Пʼятихатки (ї, й, ґ) & <1>` and one very long name, in Preview and in the print preview, to discover wrong or missing letters, overlapping text, a cut row, a heading alone at the bottom or print too small to read. Search for a word with `к` and `ї`, copy it out, and look at the file properties.
2. **Paper beside the page.** Explore one sheet on its own (quarter with a negative difference, unfinished period, one filter) to discover a number, "now" figure or missing line that a manager would read wrongly.
3. **The press.** Explore the first press in Safari with a slowed network, then offline, then pressing twice and changing the period at once, to discover nothing saved, a file of the wrong choice, a button that stays busy or "try again" that never works.
4. **Another reader.** Explore the same file in Chrome's viewer or on one phone to discover boxes instead of letters or a file that does not open.
