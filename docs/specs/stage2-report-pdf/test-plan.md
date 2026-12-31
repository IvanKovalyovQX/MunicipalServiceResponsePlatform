# Test plan: stage2-report-pdf (slice 11g)

Base `5bf4941`. Inputs: `spec.md`, `acceptance-criteria.md`, all 12 criteria, `risk.md`. Layers: unit and Storybook. No contract or API test is needed. No integration test, browser journey, browser tester or CI. **E2E budget 0.** No suite or build was run for this plan; statements about the code come from reading it.

Where `risk.md` and `spec.md` differ, the spec holds: the writer is in the main script and only the font is loaded later (O-6, limit in spec section 6), and the busy state has a hidden status sentence (O-4).

Short paths: `SP` = `apps/service-portal/src`, `EX` = `SP/statistics/export`, `PDF` = `EX/pdf`. `pdf.stories` = new `SP/statistics-export-pdf.stories.tsx`; `exs.stories` = `SP/statistics-export-states.stories.tsx`. New titles start with `stage2-report-pdf AC-NN` and the requirement IDs. Names of new modules and props are proposals.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Texts and tables, `en` and `uk`, no alerts | unit; storybook support | Pure function; only the page shows parity | `PDF/document.spec.ts`, `PDF/write.spec.ts`; `pdf.stories`: `PdfFile` | automated |
| AC-02 | Filters, warnings, unavailable names | unit; storybook support (b) | Pure function | `PDF/document.spec.ts`; `pdf.stories`: `PdfFilteredFile` | automated |
| AC-03 | Name, type, properties, nothing personal, size, time | unit; storybook (name, type, signed-in person) | Bytes; only the page has `me` | `PDF/write.spec.ts`, `EX/report.spec.ts`; `PdfFile` | automated |
| AC-04 | Paper, breaks, repeated column rows, foot | unit | Layout arithmetic | `PDF/write.spec.ts`, `PDF/layout.spec.ts` | automated |
| AC-05 | Hostile names, wrapping, tall row | unit | Pure text and writer | `PDF/text.spec.ts`, `PDF/write.spec.ts`, `PDF/font.spec.ts` | automated |
| AC-06 | Real text, one font, tags, artifacts | unit | File structure | `PDF/write.spec.ts`, `PDF/font.spec.ts` | automated |
| AC-07 | Third button in each state | storybook | Page states | `exs.stories` (present stories, extended) | automated |
| AC-08 | Press, late font, one request, busy, status | storybook; unit support (kept font) | Browser behaviour | `pdf.stories`: `PdfPress`; `PDF/load-font.spec.ts` | automated |
| AC-09 | Failures, then success; 30 s | storybook; unit (30 s, wrong answers) | Alert is page state; time needs a fake clock | `pdf.stories`: `PdfFailures`; `PDF/load-font.spec.ts` | automated |
| AC-10 | No file of an old choice | storybook | Mount, cache and navigation | `pdf.stories`: four `Cancelled...` | automated |
| AC-NFR-01 | Widths, axe, wrap, Tab order, names | storybook | The runner checks these | `exs.stories`: `Buttons`, `FailedShown`, `PreparingShown` | automated |
| AC-NFR-02 | The real file in a viewer | acceptance-only | No allowed layer has a viewer | none; section 7 | owner, by hand |

## 2. The PDF reader must not repeat the writer's mistake

`PDF/pdf-reader.ts` (about 150 lines, no dependency, no `node:` import so that stories can use it). It returns page sizes, text by page with positions and sizes, the structure tree, title, language, trailer and information keys, and the raw glyph numbers of each text.

Rules for it:
- Written from the PDF format, not from the writer. It imports nothing from `PDF/*.ts`.
- It checks like `zip-reader.ts` and throws: every xref offset points at its object, every `/Length` equals the bytes, `startxref` points at the table, every text is inside marked content, every glyph has a `ToUnicode` entry, every marked piece is in the tree or is an artifact.
- Expected texts are typed strings. No expectation is built with `document.ts`, `text.ts` or `ttf.ts`.
- Lines of one cell are joined with nothing. For this the writer keeps the space of a wrap at the end of the line (it is not counted for the column edge). A word broken between characters then joins back whole.

The reader alone is not enough: it decodes through the file's own map and measures with the file's own widths. So:

1. **Glyph numbers and widths typed by hand** (`font.spec.ts`). Take them from `ttx -t cmap -t hmtx` of the committed font (`fonttools` is installed by hand anyway to cut it), never from the output of `ttf.ts`. Cross-check once with CoreText (`CTFontGetGlyphsForCharacters`, `CTFontGetAdvancesForGlyphs` in a small Swift script). Characters: space, `0`, `%`, `A`, `W`, `и`, `й`, `ї`, `ґ`, `є`, `і`, `ʼ`, `’`, `—`, `–`, `−`, U+FFFD. Type the advance in font units and the expected value in 1000 units, worked by hand.
2. **The same numbers in the file** (`write.spec.ts`): the hexadecimal glyph codes in the raw content for a known word, their `/W` entries and `ToUnicode` entries, and `FontFile2` equal byte for byte to the committed file.
3. **A second reader, by hand, not a dependency**: PDFKit, present on this Mac (`osascript -l JavaScript` with `ObjC.import('Quartz')`; checked that the class loads; `swift` 6.4.4 also works). A script kept outside the repository prints page count, page boxes, document attributes, the text of each page and the hits for `звернення`, and renders each page to PNG. The developer and the reviewer **look at the pictures**: `ї`, `й`, `ґ`, `ʼ`, `—`, `−` have the right shapes, nothing overlaps or is cut. `write.spec.ts` writes its `en`, `uk`, 60-department and hostile files to the folder in `PDF_OUT` when that is set.

PDFKit repairs some broken files and does not show tags. So offsets are proven only by the reader's checks, and tags only by our reader.

## 3. Unit tests (17 new; a `test.each` counts as one)

Fixtures: extend `EX/report-fixtures.ts` with builders for N departments and long names. AC-01 `uk` texts are typed literally.

| # | Where | What |
|---|---|---|
| 1 | `PDF/font.spec.ts` AC-03, AC-05 | Committed font: at most 100,000 bytes; copyright and licence records present; `OFL.txt` present; SHA-256 equals the one in `README.md`; a glyph for every character of the `uk` and `en` statistics texts and the signs of spec 5.3, U+FFFD included |
| 2 | `PDF/font.spec.ts` AC-06 | `ttf.ts`: glyph numbers and widths of section 2 item 1; a code point without a glyph; a non-font throws |
| 3 | `PDF/text.spec.ts` AC-05 | NFC (`и` + U+0306 is `й`); tab, CR, LF are spaces; emoji is one U+FFFD, not two; control, U+FFFE, lone combining mark |
| 4 | `PDF/text.spec.ts` AC-05 | Wrap at spaces; none at U+00A0 or U+202F (drawn as spaces); a 500-letter word ends and loses nothing |
| 5 | `PDF/document.spec.ts` AC-01 | `en` and `uk`: every block in the order of spec 4.4; input holds alerts, output has no "threshold" or "поріг"; Parks row of dashes; `uk` order of names |
| 6 | `PDF/document.spec.ts` AC-02 | (a) to (g), warnings before `Figures` |
| 7 | `PDF/write.spec.ts` AC-01 | The text read from the bytes, `en` and `uk`, equals the typed lines in order |
| 8 | `PDF/write.spec.ts` AC-06 | Section 2 item 2; one font resource; no image or XObject |
| 9 | `PDF/write.spec.ts` AC-03 | Title in both languages, `DisplayDocTitle`, `Lang`; the information dictionary has `Title` only; no `ID`, `Metadata`, date, `Annots`, `AcroForm`, `OpenAction`, `JavaScript`, `EmbeddedFiles`; input holds UUIDs, neither text nor bytes do; at most 300 KB; same bytes at two different fake system times |
| 10 | `PDF/write.spec.ts` AC-03 | 100 districts, 50 departments, 80-character Ukrainian names: font read before the clock starts; `toPdf` of the document takes under 2000 ms; at most 1 MB; every part once |
| 11 | `PDF/write.spec.ts` AC-06 | Tree: one `H1`, `H2` per section, `P`, `TR`, `TH` with `Scope`, `TD`; foot and repeated column rows are artifacts; `MarkInfo`; no PDF/UA identifier |
| 12 | `PDF/write.spec.ts` AC-04 | 60 departments, `en` and `uk`: 841.89 × 595.28; every text (left and right edge, baseline with ascent and descent) at least 30 pt inside; size at least 8; column rows on each continued page; each row once, in order, on one page; foot `Page n of m` on all. Also a both-filters input with m = 1 |
| 13 | `PDF/write.spec.ts` AC-05 | The names of AC-05 as written, no `'`; long name on several lines; each line inside its column (column edges typed from spec 4.5, padding 4); a city name of 500 letters wraps in the foot without overlap |
| 14 | `PDF/write.spec.ts` AC-05 | Name of 2000 characters: divided between lines over pages, column row repeated, the joined text equals the name |
| 15 | `PDF/layout.spec.ts` AC-04 | Hand-made blocks, filler of 0 to 60 lines before a section: heading, column row and first row always on one page; "Overdue now" never divided. Presence first: in the sweep the section moves from page 1 to page 2 |
| 16 | `PDF/load-font.spec.ts` AC-08, AC-09 | Stubbed `fetch`: rejected, 404, 200 with HTML each throw, and the next call requests again and succeeds; a good font is kept (no further call); the clear function empties it |
| 17 | `PDF/load-font.spec.ts` AC-09 | `vi.useFakeTimers()`: a fetch that ends only when aborted is pending at 29,999 ms and fails at 30,000; the same for headers that arrive with a body that never ends; after it a good call works and no timer is left |

Changed, not new: `packages/i18n/src/statistics-export.spec.ts` gets `downloadPdf`, `preparingPdf`, `page` in its typed object (it compares the whole object). `EX/report.spec.ts` AC-08 name test also covers `pdf` for `2026-01`, `2026-Q1`, `2026` and the type.

**Fake time.** `load-font.ts` must use `setTimeout` with an `AbortController`. `AbortSignal.timeout` is not driven by fake timers. Do not add a test-only shorter limit.

**Time limit without flakiness.** One fixed input, only the making is timed, the limit is the criterion's 2 s (not tighter), the test timeout is 10 s, no retry. The developer records the measured time. Above 500 ms is a finding to look at, because the margin is then small under `turbo` load.

## 4. Storybook (10 new stories, each played in `uk` and `en`)

### 4.1. The font in a story

The portal mock takes over `fetch`, so an unset font request gets an empty list with status 200. Extend `SP/statistics/export-story-kit.tsx`:

- Keep the real `fetch` in a module constant, taken before any spy. After `visit()`, set `answers.set('.ttf', ...)`; it follows one control value: `serve` (the real committed font through the kept `fetch` and its `?url`), `hold`, `offline` (rejected promise), `missing` (404), `page` (200 HTML).
- Held requests are a list of resolvers. `release()` serves all of them in order.
- `beforeEach` sets `serve`, empties the list and calls the clear function of `load-font.ts`; the cleanup does the same and never resolves a held request. The runner repeats `beforeEach` but not `play` at a language change, so nothing may depend on a value that only `play` set, and no state may stay from the story before.
- Font requests are the entries of `requested` that end in `.ttf`; statistics requests are `asked()`.
- Capture of downloads, `breakNext`, revoke checks: as they are.

The busy state and the error made by a press are gone after a language change. So their widths and axe checks use the row alone (`PreparingShown`, `FailedShown`), as in 11f.

### 4.2. Stories

`pdf.stories` (9):

| Story | Proves |
|---|---|
| `PdfFile` | AC-01, AC-03. Signed in as `Olena Test`, name seen on the page. The captured file is read by `pdf-reader.ts` and each cell of the three tables equals the cell on the page (first column of `Figures`: name, then explanation); "Data as of" equals the status region; file name, type, title, language; no name, email or UUID, with `Kyiv` or the city of the page found first |
| `PdfFilteredFile` | AC-02 (b) against the page |
| `PdfPress` | AC-08 in its order: 0 font requests; Enter; busy (`aria-busy`, `aria-disabled`, focus, name), status text seen; second press; CSV saves at once; `release()`; exactly one PDF, 1 font request, `asked()` unchanged; rest, status empty, no alert or success text; later press: second PDF, still 1 font request |
| `PdfKeepsPressFigures` | Spec 4.2 item 1: held, "Refresh" brings other figures, seen on the page; released: the file has the figures of the press |
| `PdfFailures` | AC-09: `offline` gives the alert above the row, figures and focus unchanged, button at rest, 0 files; `missing`, then `page`: a new alert element each; CSV and XLSX still save; `serve`: alert gone, one file, 4 font requests. Then `breakNext(1)` (saving throws): alert; press again: saved, no new font request. A CSV press also removes a PDF failure |
| `CancelledByPeriod` | AC-10 (a): held; change to March (not cached); button not busy; press; `release()`: exactly one file, of March, no alert. Then the same from March to January (cached, row stays). Then press, change and change back before release: no file of the old press; spec 9, 1 |
| `CancelledByFilter` | (b): district, then department, each as above |
| `CancelledByCity` | (c): platform admin |
| `CancelledByLeaving` | (d): held, leave by a link, come back, press, `release()`: exactly one file, no alert |

**Proof that nothing was saved.** Zero files right after `release()` proves nothing, as the old making may not have run yet. Each `Cancelled` story therefore has a second press held behind the same release, waits for its file and its revoke, and then asserts that there is exactly one.

`exs.stories` (1 new): `PreparingShown`, the row with the PDF button busy and the status sentence; widths, axe, names.

### 4.3. Present tests and stories to extend (never loosen)

| File | Change |
|---|---|
| `SP/statistics/export-story-kit.tsx` | `Format` gets `Pdf`; `bothButtons` and `noButtons` cover three buttons. This gives AC-07 in all states of `exs.stories` |
| `exs.stories` `expectRow`, `Buttons`, `FailedShown` | Four exact names, `slice(-4)`, the stop before is `at(-5)`, four Tab stops |
| `SP/statistics-states.stories.tsx` `Keyboard`, `KeyboardOnPhone` | 13 stops become 14; `splice(-3)` equals CSV, XLSX, PDF |
| `SP/statistics-breakdown-states.stories.tsx` `Keyboard` | 9 buttons become 10, `splice(-3)` |
| same, `KeyboardUnavailable` | PDF added to `files` |
| `SP/statistics-breakdown.stories.tsx` `expectChoices` | The exact list ends with `downloadPdf` |

Must stay unchanged: all other assertions of the statistics, alert and page stories; `csv.spec.ts`, `xlsx.spec.ts`; the CSV and XLSX stories `Presses`, `FailedAndGood`, `FailureGoneWithPeriod`. The new status region comes after the one that stories read as `getAllByRole('status')[0]`. A red page story after the move of the row texts to `parts.ts` is a finding, not an edit.

## 5. Sizes from the build output (developer and reviewer, not a test)

```bash
pnpm --filter service-portal build
gzip -c apps/service-portal/dist/assets/index-*.js | wc -c
wc -c apps/service-portal/dist/assets/*.ttf
```

- The `dist` present now (built 2026-12-31 19:03) gives **230,746 bytes** for the main script. Build once at `5bf4941` before the first code change to confirm the base. Limit (O-6): growth at most 10,000 bytes, so at most 240,746.
- Font: one `.ttf` file of its own, at most 100,000 bytes, not inlined in a script or style sheet.
- Record both numbers in the hand-off.

## 6. Deliberate breaks

Each made once by hand, seen red, reverted. A break that stays green is a finding.

| AC | Break | Red in |
|---|---|---|
| 01 | Add the alert list to the document; `-` for the dash | `document.spec` 5; `PdfFile` |
| 02 | Keep the district table under a district filter; put warnings after the tables | 6; `PdfFilteredFile` |
| 03 | Add `/Producer` or `/CreationDate`; `new Date()` in the writer | 9 |
| 03 | Pass the signed-in name into the foot | `PdfFile` |
| 04 | Do not repeat the column row; allow a row to split; heading placed without its first row; count m before the last page | 12, 15 |
| 05 | Drop NFC; replace by UTF-16 unit, not code point; no break inside a long word | 3, 4, 13 |
| 05 | Write `’` or `ʼ` out of the cut font | 1 |
| 06 | Glyph number plus one for all, with the map built the same way (the reader alone stays green) | 2, 8 |
| 06 | Widths all 500; `ToUnicode` entry of another letter | 8 |
| 06 | Xref offsets counted in characters; a text outside marked content | the reader's checks, in 7 |
| 07 | PDF button outside `onSave`, or shown while preparing | `exs.stories` |
| 08 | Font requested when the page opens; no in-flight guard on the second press; `disabled` instead of `pending`; busy also on CSV | `PdfPress` |
| 09 | Keep the rejected promise | 16; `PdfFailures` |
| 09 | No time limit; limit only on the headers | 17 |
| 09 | Accept any 200 answer | 16 |
| 10 | No check after the wait; check only "still mounted"; check by comparing values (A, B, A) | `Cancelled...` |
| R-6 | Build the report after the wait from the newest answer | `PdfKeepsPressFigures` |

## 7. AC-NFR-02: the owner's check (before the sign-off)

1. Start the local stack (`pnpm env:start`). Sign in to the admin panel as platform admin.
2. Make enough departments for two pages: the unfiltered page lists them under "By department". About 25 is enough. Name one `Пʼятихатки (ї, й, ґ)` and one very long (80 characters). Give each a unit if it does not get a row without one (not checked for this plan).
3. In the staff portal switch to Ukrainian, open "Статистика" with no district or department filter, press "Завантажити PDF".
4. Open the file in Preview. No repair or error message; at least two pages.
5. Read the pages: `ʼ ї й ґ` and `—`, `−` look right; nothing overlaps or is cut.
6. Search (Cmd+F) for `звернення` and for `Пʼятихатки`.
7. Copy the department name and paste it into a text field: the same letters.
8. File properties: the title only; no person's name.
9. Print preview (Cmd+P): landscape, nothing cut off, column names on each continued table, foot with page numbers.

Repeat after any change of the writer or the font.

## 8. Not proven

- Acrobat, Chrome and Firefox viewers, phones, a real printer; saving after the wait in real Safari and Firefox.
- A screen reader on the busy button or the file; only the attributes, the status text and the new alert element are proven. PDF/UA.
- Tags are read only by our own reader. Look of the pages: only the hand runs of section 2 item 3 and section 7.
- A language switch during the making (O-8, in no criterion): no test, code review.
- A real release with an old font address, and real offline.
- Main script limit: a look at the build, no test.
- Rare scripts and right-to-left order (accepted, P-9).

## 9. Problems in the spec and criteria

| # | SPEC-ISSUE | Planned handling |
|---|---|---|
| 1 | Spec 5.1 says a making is valid while period, city, district and department "are those of the press". After a change and back again this would save the file. Spec 4.2 and AC-10 say a change means no file | Follow 4.2 and AC-10: any change ends the making (not a comparison of values). The human confirms |
| 2 | "Wrapped lines joined" does not say how a wrap at a space differs from a word broken between characters | The writer keeps the wrap space at the end of the line (section 2) |
| 3 | Spec 4.5 column widths of the part tables sum to 782 pt, the space between the margins is 781.89 pt | No effect on text (4 pt padding); rules may pass the margin by 0.11 pt |
| 4 | AC-09 says "Observed by: Storybook" also for the 30 seconds | Unit with fake time, as AC-09 also allows ("unit (the 30 seconds and the HTML answer)"); no story waits 30 s |

None changes a criterion or a number.

## 10. Regression scope and commands

Mains power, `caffeinate -u -i -s`. No service needs to run. Narrowest first:

```bash
pnpm --filter @msrp/i18n test:unit
pnpm --filter service-portal test:unit
pnpm --filter service-portal typecheck
pnpm test:storybook statistics
```

Gate, once before acceptance, again only if code changed:

```bash
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm --filter service-portal build
pnpm test:storybook
```

`pnpm test:contract` and `pnpm test:api` are not needed: no service, gateway, contract, route, event, permission or migration changes. If the build touches one of them, raise the tier (`risk.md`) and run both.

Not run, to name in the hand-off: `test:contract`, `test:api`, `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 11. Counts

- New tests: unit 17, Storybook 10 stories, contract 0, API 0, integration 0, E2E 0.
- Primary layer per AC (11 plus AC-NFR-02, 12 rows): unit 6 (AC-01 to AC-06), Storybook 5 (AC-07 to AC-10, AC-NFR-01), acceptance-only 1 (AC-NFR-02).
- Acceptance check: `ui` 0; `automated` 11; owner by hand 1.
- **E2E budget: 0.** Nothing for the Playwright agents.
