# Acceptance criteria: stage2-report-pdf (slice 11g)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "O-" and section numbers refer to `spec.md`. Proven by unit or Storybook tests, and AC-NFR-02 by the owner by hand; no integration test, browser journey or CI. No new contract or API test: no request to a service changes.

## What replaces earlier criteria

All are additions: `stage2-report-export` AC-09 and AC-NFR-01, `stage2-city-statistics` AC-08, AC-10 and AC-NFR-02, and `stage2-statistics-breakdown` AC-08 also cover the third button "Download PDF". Everything they list stays; `stage2-report-export` AC-10 stays for CSV and XLSX.

## Test conditions

The answers of `export/report-fixtures.ts`: city `Kyiv` / `Київ`, time zone `Europe/Kyiv`, `january` = `2026-01` without a filter, data as of `2026-03-30T12:00:00Z`, not late, `COMPLETE`; the file is made at `2026-03-30T12:05:00Z`. "Text of the file" is what a test reads from the PDF bytes, with no-break spaces as spaces and wrapped lines joined.

## Criteria

**AC-01** (P1) ← ANL-06, D-01, D-03, D-05, D-06
- Given `january`, which has alerts, in `en` and in `uk`
- When the PDF is made
- Then the text is, in the order of spec 4.4: `Statistics`; `City: Kyiv`; `Selected period: January 2026 (1 January 2026 – 31 January 2026)`; `Period before: December 2025 (1 December 2025 – 31 December 2025)`; `District: All districts`; `Department: All departments`; `Data as of 30 March 2026 at 15:00`; `File created 30 March 2026 at 15:05`; `Figures` with the columns `Metric`, `Selected period`, `Period before`, `Difference` and the rows (each name followed by its explanation of the page) Submitted `3`, `3`, `0`; Resolved `3`, `3`, `0`; Rejected, % `25.0% (1 of 4)`, `25.0% (1 of 4)`, `0.0 pp`; Average resolution time `25 d 16 h`, `5 d 12 h`, `+20 d 4 h`; Resolved on time, % `33.3% (1 of 3)`, `100.0% (3 of 3)`, `−66.7 pp`; Reopened, % `0.0% (0 of 3)`, `66.7% (2 of 3)`, `−66.7 pp`; then `Overdue now`, `30.0% (3 of 10)` and its explanation; the note on transferred complaints; `By district` with 8 columns, `North` before `South`; `By department` with `Lighting`, `Parks`, `Roads`, `No department`. The row of Roads reads `2`, `2`, `33.3% (1 of 3)`, `10 d 12 h`, `50.0% (1 of 2)`, `0.0% (0 of 2)`, `20.0% (1 of 5)`; that of Parks `0`, `0`, `—`, `—`, `—`, `—`, `—`. In `uk` the texts are those of the `uk` page, `Південний` before `Північний`, departments `Дороги`, `Освітлення`, `Парки`, `Без служби`. There is no alert or threshold. Each value equals the one on the page for the same answer.
- Observed by: unit; Storybook (captured file against the tables shown).

**AC-02** (P2) ← ANL-06, D-03
- Given (a) `inNorth` with district North chosen; (b) `roadsInNorth` with North and Roads chosen; (c) a chosen department `none`; (d) `breakdown` null with a district chosen; (e) `upToDateAt` null and `history` `INCOMPLETE`; (f) a failed re-read with the figures shown; (g) a platform admin whose city list failed
- When the PDF is made in `en`
- Then (a) `District: North`, no `By district`, `By department` present; (b) both names, no district or department table, the note stays; (c) `Department: No department`, `By district` present, no `By department`; (d) `District: Name unavailable`, the warning "Districts and departments are temporarily unavailable.", no tables of parts and no note; (e) no "Data as of" line, "Update time is unknown. The figures may be out of date." then "Some data are missing. The figures may be incomplete."; (f) "The latest refresh failed. These figures were read before it."; (g) `City: Name unavailable`, also in the foot and title. Warnings stand before `Figures`.
- Observed by: unit; Storybook (b, captured file against the page).

**AC-03** (P1) ← ANL-07, ROLE-01, D-08
- Given a controller `Olena Test` with the email `olena@example.test`, and `january`, which holds IDs, in `en` and `uk`
- When the file is downloaded
- Then it is `msrp-statistics-2026-01.pdf` (`2026-Q1` and `2026` for those periods) of type `application/pdf`; its title is `Statistics — Kyiv, January 2026` (`Статистика — Київ, січень 2026 р.`) and its language `en` (`uk`); it has no author, creator, producer, subject, keywords, date, XMP or document ID; neither her name or email nor any UUID is in the text or bytes; there is no link, script, action, form, annotation or attachment; it is at most 300 KB; the same input gives the same bytes. For 100 districts and 50 departments with 80-character names the file is made within 2 seconds, the font already read, and is at most 1 MB.
- Observed by: unit; Storybook (name and type).

**AC-04** (P2) ← D-04
- Given `january` with 60 departments, so that the department table runs over pages, in `en` and `uk`; and inputs that put a section heading where only it, or it and the column row, would fit at the end of a page
- When the PDF is made
- Then every page is 841.89 × 595.28 pt with all text at least 30 pt from each edge and no size under 8 pt; each page on which a table continues starts it with its column row; all lines of one row are on one page; a section heading, its column row and its first row are on one page, and "Overdue now" with its value and explanation too; every page ends with `Kyiv · January 2026` and `Page n of m` (`Київ · січень 2026 р.`, `Сторінка n з m`), n from 1 to the number of pages m, also when m is 1.
- Observed by: unit.

**AC-05** (P2) ← ANL-06, D-09
- Given departments named `=1+1;"x"`, `A & <B>`, `) Tj ET`, an 80-character name with no space, `Парк и` + U+0306, `Roads 🚧`, `公园`, `ґ є і ї ’ ʼ` and a name with a tab
- When the PDF is made
- Then the text holds `=1+1;"x"`, `A & <B>` and `) Tj ET` as written, with no `'` added; the long name is complete, on several lines inside its column; the other names read `Парк й`, `Roads` followed by one U+FFFD, two U+FFFD, the Ukrainian signs unchanged, and the tab as a space; no text is outside its column or cut off. A row taller than a whole page (a name of 2000 characters) is divided between lines over pages, with the column row repeated and no character lost.
- Observed by: unit.

**AC-06** (P2) ← D-08
- Given the files of AC-01 and of the 60 departments of AC-04
- When their structure is read
- Then every visible character is real text that maps to Unicode by the embedded Roboto (no image of text, no other font); the file is marked as tagged and its tree has one `H1`, an `H2` for each section, `P` for heading lines, warnings and explanations outside tables, and for each table `TR` with column headers in the first row and a row header as the first cell of each data row, `TD` for the rest; every text of the page content belongs to an element of the tree or is an artifact (foot, repeated column rows); no PDF/UA claim is made.
- Observed by: unit.

**AC-07** (P2) ← D-01, ROLE-02
- Given the statistics page in each state of spec 4.1
- When it is shown
- Then "Download PDF" (`Завантажити PDF`) stands after "Download XLSX" exactly when the CSV and XLSX buttons are shown, and in no other state; an executor gets "No access" with none of them.
- Observed by: Storybook.

**AC-08** (P1) ← ANL-06, D-02, D-07
- Given the page with the figures of `2026-01`, the font not yet loaded and its answer held back
- When "Download PDF" is pressed with Enter and pressed again while waiting, CSV is pressed meanwhile, the font then arrives, and later PDF is pressed once more
- Then no font request is made before the first press and exactly one in all; no statistics request is made; while waiting only the PDF button has `aria-busy` and `aria-disabled`, keeps the focus and its name, and a status region says "The PDF is being made." (`PDF-файл створюється.`); CSV downloads at once; the first PDF press and its repeat give one PDF, the later press a second; after each the button and status are at rest and there is no success message.
- Observed by: Storybook.

**AC-09** (P2) ← D-07
- Given the page with figures, and in turn: the font request fails, answers 404, answers 200 with an HTML page, or gives no answer for 30 seconds; or saving the file throws
- When "Download PDF" is pressed, and pressed again after the cause is gone
- Then the first press saves no file and shows the alert "The file could not be made. Try again." (`Не вдалося створити файл. Спробуйте ще раз.`) above the buttons, with figures and focus unchanged and the button at rest; the second press removes the alert, requests the font again if it was not read, and saves one file; a second failure is read out again. CSV and XLSX still download while the font cannot be loaded.
- Observed by: Storybook; unit (the 30 seconds and the HTML answer).

**AC-10** (P2) ← D-07
- Given a PDF being made for `2026-01` with the font answer held back
- When before the font arrives (a) the period changes, also to one whose figures are already cached, (b) a district or department is chosen, (c) a platform admin changes the city, (d) the person leaves the page
- Then after the font arrives no file is saved and no error is shown; in (a) to (c) the PDF button of the new choice is not busy, and a press gives a file of the new choice only.
- Observed by: Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03
- Given the page with figures at rest, while the PDF is being made and with the export error, in `uk` and `en`
- When it is shown at 320 px, 360 px and a wide width, checked for accessibility and used with the keyboard only
- Then the Storybook check reports no violation; nothing needs sideways scrolling; the buttons wrap; Tab reaches "Refresh", CSV, XLSX, PDF in that order with visible focus; each button has its visible text as its name.
- Observed by: Storybook.

**AC-NFR-02** (P1) ← D-10, ANL-06
- Given one Ukrainian PDF of at least two pages from the local stack
- When the owner opens it in a PDF viewer, searches for a Ukrainian word that is on the page (such as `звернення`), copies a Ukrainian name and looks at the print preview
- Then it opens without a repair or error message; the letters are readable; the search finds the word; the copied name pastes with the same letters; the preview shows landscape pages with nothing cut off, column names on each continued table and a foot with page numbers. A change of the writer or font after this check repeats it.
- Observed by: the owner, by hand, before the sign-off.
