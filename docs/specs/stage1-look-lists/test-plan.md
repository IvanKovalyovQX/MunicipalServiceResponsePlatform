# Test plan: stage1-look-lists (slice 10c-2)

Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `docs/app-core/TESTING.md`, `reviews/backlog.stage1-look-frame.md`. Baseline: commit `05320a5`. Nothing was started or run; what is said about today's code is read from it. Section 10 lists what should be settled before approval.

## 1. Layer map

`integration` is a Storybook story played by the test runner with the checks of `packages/ui/.storybook`. `ui` is the black-box tester, `automated` means a passing check is the evidence. New files (names are the developer's choice):

- **DL** `packages/ui/src/data-list.stories.tsx`: the table-or-cards part.
- **LL** `apps/service-portal/src/complaints/list-layout.stories.tsx`; **LT** `.../complaints/list-late.stories.tsx`.
- **LU** `.../complaints/lateness.spec.ts`; **HU** `.../complaints/hidden-filters.spec.ts`; **IU** `packages/i18n/src/overdue-texts.spec.ts`.

"Red first": **old** fails on unchanged code; **fault** passes there and is shown failing only with a named temporary fault.

| AC-ID      | Behaviour (short)                | Layer           | Why this layer                                  | Test location and name (planned)                         | Red first                | Acceptance check |
| ---------- | -------------------------------- | --------------- | ----------------------------------------------- | -------------------------------------------------------- | ------------------------ | ---------------- |
| AC-01      | Tables on a computer             | integration     | Columns, width and order line need layout       | S1: DL; LL `Columns…`; `waiting-list.stories` `Waiting`  | old                      | ui               |
| AC-02      | Cards on a phone                 | integration     | Heights and arrangement are measured            | S2: DL; LL `Cards360`, `Cards1023`                       | old (order line)         | ui               |
| AC-03      | Row press, return, states        | integration     | Router and faked answers; a real mouse          | S3: LL `RowPress` + R9; existing state stories           | row: old; marking: fault | ui               |
| AC-04      | Filters in sight and hidden      | integration     | What is seen depends on width and role          | S4: LL `FiltersByRole…`                                  | old                      | ui               |
| AC-05a     | Number on the button             | unit            | Pure count from the filters                     | HU `D-07: counts the set filters the panel hides`        | old (no function)        | automated        |
| AC-05b     | A hidden filter is not forgotten | integration     | Panel state, links, return, failed options      | S5: LL `HiddenFilters…`; `FiltersOpen`                   | old                      | ui               |
| AC-06a     | How late, in which words         | unit            | Calculation and plural rules                    | LU `D-08: …`; IU `AC-06: …` (3.1)                        | old (no function or key) | automated        |
| AC-06b     | The words stand in the lists     | integration     | Place, colour, both arrangements                | S6: LT `Overdue`, `OverduePhone`                         | old                      | ui               |
| AC-07      | Where and when lateness is said  | integration     | Read time, "Refresh", the complaint page        | S7: LT `WhereItIsSaid`, `ListLeftOpen`                   | words: old; page: fault  | ui               |
| AC-08      | Help                             | acceptance-only | Text against screens; `articles.spec.ts` exists | Tester reads the three articles in `uk` and `en`         | no                       | ui               |
| AC-NFR-01  | Keyboard and screen reader       | integration     | Real Tab walk, axe, roles                       | S8: LL `Keyboard…`; `SixtyEntries`; R3; manual VoiceOver | table roles: old         | ui               |
| AC-NFR-02  | Widths, texts, colours, turning  | integration     | Only the runner changes size and colours        | S9: LL `LongNames100`, `AcrossWidths`; R1 to R8          | old and fault (3.3)      | ui               |
| AC-NFR-03a | Checks pass and can fail         | integration     | The checks themselves                           | R1 to R9 with the faults of 3.3; stories, journeys       | fault                    | automated        |
| AC-NFR-03b | Weight, origin, other apps       | acceptance-only | One-off measurement against `05320a5`           | M1, M2 (section 6)                                       | no                       | automated        |

AC-05, AC-06 and AC-NFR-03 are split because each holds two behaviours.

Placement: no contract, API, database or new E2E test, because no service, contract, permission or data changes. Who sees which complaint stays proven by the existing API tests. `access.spec.ts` and `filters.spec.ts` are not edited; new unit cases go into new files, so `git diff` shows it.

## 2. Order of work

Red first: write the check, see it fail on a copy of `05320a5` or with the named fault, record it in the pipeline log. A check not seen red is reported as such.

| Step | What                                                                                                                                                                                                |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Before any code: Storybook and the three applications built from a `git worktree` of `05320a5` outside the repository (M1, M2); old pictures taken with the clock of section 7                      |
| 1    | Fixed clock in the list stories. Runner changes R1 to R8, then all stories on unchanged code: green                                                                                                 |
| 2    | Pure rules with LU, HU, IU. The part in `packages/ui` with DL                                                                                                                                       |
| 3    | "Звернення": table, cards, filters, lateness. S1, S2, S4, S6 for this list                                                                                                                          |
| 4    | **Early look by the human:** "Звернення" at 1280 x 800 and 360 x 640, `uk`: panel closed and open, a late priority complaint, long real names. One more picture at 1024 x 768 (the narrowest table) |
| 5    | "Нерозподілені", the waiting list, row press (R9), width changes, the changed old stories, help                                                                                                     |
| 6    | Seeded faults (3.3), gate (section 9), testers                                                                                                                                                      |

## 3. Checks

### 3.1 Unit

| File | Cases                                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LU   | Time from the deadline: -1 min and -1 ms (nothing); 0 = the deadline itself, 1 min, 23 h 59 min, 24 h - 1 ms (N = 0); 24 h, 48 h - 1 ms (1); 48 h (2); 5, 11, 21, 22 days. `OPEN` and `IN_PROGRESS` yes, `CLOSED` and `REJECTED` never. With `TZ` set to Kyiv, then New York: the same N. Daylight saving, 2027-03-28: noon to noon is 23 real hours, so N = 0; 2027-10-31: 25 hours, N = 1 |
| HU   | None set: 0 at both widths. Status "Вирішено": computer 0, phone 1. District, unit, from, to: 4. Two dates: 2. "Лише мої", priority, category, city: 0 on a computer, counted on a phone. All offered: phone count equals the number set                                                                                                                                                    |
| IU   | `uk` for N = 1, 2, 3, 4, 5, 11, 12, 14, 20, 21, 22, 25, 101, 111 (the exact strings of spec 4.4); `en` for 1, 2, 21; "less than a day" in both. The existing key test `index.spec.ts` stays as it is                                                                                                                                                                                        |

### 3.2 Stories and runner

All stories run in `uk` and `en`; texts come from `@msrp/i18n`. List stories that look at the page set `header: true` (without it there is no Tab walk and no 320 px check), `forced: true`, and `windows`: 360, 768, 1023, 1024, 1280 x 800, 640 x 400 (200% of 1280), 1280 x 400, 360 x 400.

- **S1:** roles by name: table named as the heading ("Нерозподілені" there), four `columnheader`s, the number link as `rowheader`, each fact in its cell, no unit for EX with one unit and on "Нерозподілені", order line, server order, header row not sticky, `main` over 960 and at most 1200 px at 1920.
- **S2:** no table, no column header, the same facts, each link at least 44 px high (the runner does not measure links).
- **S3:** link press, then one step back shows the list (one history entry, not two); row and card press open the same page with the same "Back to the list"; 60 entries; loading, empty, nothing found, wrong address, error and failed refresh have no column header.
- **S4, S5:** EX, CT, PA, PL, both lists, panel closed and open; fields and order; `aria-expanded`, focus stays on the button; first row starts inside the first window at 1280 x 800 and 1024 x 768; the three links of AC-05; number right after return; panel closed after return and after going to the other list; failed options and "Спробувати ще раз" in sight while closed.
- **S6, S7:** clock fixed (section 7). City time zone `Pacific/Auckland`, asserted to differ from the browser's. Deadline text unchanged. `ListLeftOpen`: move the clock 2 hours, open and close "Фільтри" to force a redraw: the words do not change; "Refresh", "Show more" and return to the window change them; a failed refresh does not. The complaint page opened from a late row has no such words.
- **S8:** Tab order, one link per entry, closed fields not reached, focus on the first new link after "Show more", one status message.
- **S9:** 100-character names; then turns 1280, 1023, 1024 with the focus on a link, "Категорія", "Подано з" and "Фільтри". After each: exactly one table or one list in `main`, the same number of entries, focus on the same complaint or control, never `body`. For the date: the same element, and typing the rest with real keys gives the full date (the digits of an unfinished date cannot be read).

Do not use `turns` on list stories: it compares all the text and the card class, which change with the arrangement by design. Use `across`, extended as R2.

| ID  | Runner change (extend only; no story opts out)                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | After every change of size wait two frames (today only when a menu is open). A script-driven switch at 1024 px would otherwise be checked before it is drawn. Then fail unless a list page has a table at 1024 px and wider and none below |
| R2  | `across`: also accept and check "one table or one list, N entries", and do several steps in a row without moving the focus again                                                                                                           |
| R3  | `table`, `thead`, `tbody`, `tr`, `th`, `td` keep a table `display`. The story roles are computed from the elements and do not notice CSS that takes the meaning away in a browser                                                          |
| R4  | `squeezed`: a link or button of a list entry is the element at its own centre (scrolled into view first). Today only `header` controls are checked for this                                                                                |
| R5  | m-2 of 10c-1: `isUnseen` accepts a `clip-path` only with a box of at most 1 px                                                                                                                                                             |
| R6  | m-3 of 10c-1: inside a scrolling frame drop only the two sideways checks. And a list table has no ancestor that scrolls sideways: the help exception must never cover it                                                                   |
| R7  | Forced colours: every card of the new part has a solid edge; every row is separated by a drawn line (cells, or the row only with collapsed borders: a `tr` border with separate borders is computed but not painted)                       |
| R8  | New parameter `axeAt`: axe also at 1024 px (today only 360 and 1280)                                                                                                                                                                       |
| R9  | `mouse-check.ts`, lesson of 10c-1: real `page.mouse` and keys in the runner, because a click sent by a story focuses what Safari would not. See below                                                                                      |

**R9, real mouse and keys.** (a) Press a cell away from the link, then a card: the complaint opens; "Back to the list". (b) Drag across a text in a row, also ending on the same cell: text is selected, the address is unchanged. (c) Enter on the link opens; Tab never stops on a row. (d) Press "Фільтри": the panel opens and the focus is on the button; press again. (e) With Cmd held, a press on a row opens nothing in this tab (SPEC-ISSUE 3). (f) Press "Show more": the first new link has the focus. Expected: (d) is red in WebKit without code that focuses the button, and green in Chromium either way.

**WebKit runs.** Against the built Storybook, file patterns before the option (it takes a list of values):
`pnpm --filter @msrp/ui build:storybook && pnpm --filter @msrp/ui exec node .storybook/run-tests.mjs data-list list- complaints waiting-list complaint-drafts frame --browsers webkit`.
**They belong to the gate of this slice** (AC-NFR-03, m-6 of 10c-1); `frame` brings `MenuByMouse` along. The exact command was not run for this plan. The usual `pnpm test:storybook` stays Chromium only. WebKit skips forced colours. If typing into a date field does not work there, that one step stays Chromium only and is reported.

### 3.3 Faults to seed (in a copy, one at a time, each must make a check fail)

| Fault                                                                                                            | Must be caught by  |
| ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| At 1024 px a cell content wider than its cell (fixed width in a fixed-layout table; and `nowrap` on a long name) | `squeezed` at 1024 |
| A see-through element over a number link (also a whole-row overlay link)                                         | R4; R9 (b)         |
| Too low contrast of a cell text, only in a `1024px to 1279px` rule                                               | R8                 |
| `display: block` on rows at 1024 px                                                                              | R3                 |
| The table in a focusable frame with `overflow-x: auto` and unwrapped names                                       | R6                 |
| `clip-path: inset(0)` on a cell whose content is too wide                                                        | R5                 |
| Row line removed; line on `tr` with separate borders; card edge removed                                          | R7                 |
| Switch at 768 instead of 1024 px                                                                                 | R1                 |
| Focus not restored after the switch; table and cards both in the page, one hidden                                | R2                 |
| Row press ignores a selection; row press without the list address; link press handled twice                      | R9 (b); S3         |
| Lateness from the time of drawing instead of the time of reading; the words passed to the complaint page         | S7                 |

## 4. Existing stories and journeys that change

Only these, and no expected behaviour changes. `list()` below is `findByRole('list', …)`.

| File                                                        | Exact allowed change                                                                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `complaints/complaints.stories.tsx`, all                    | Meta `beforeEach` fixes the clock (section 7). `list()` looks for `table`                                                              |
| same: `SixtyEntries`, `WhoseAndWhere`, `Reopened`           | `listitem` becomes `row` without the header row (also in the count of 60)                                                              |
| same: `DateTyped`                                           | Press "Фільтри" before `to.focus()`: a hidden field takes no focus                                                                     |
| same: `FiltersOpen`                                         | The panel now opens by itself: do not press; find the button by its new name "Фільтри (2)", keep `aria-expanded="true"`                |
| same: `FiltersStay`, `OpenedWithFilters`, `PlatformAdmin`   | None expected. `OpenedWithFilters` may add the button name "Фільтри (1)"                                                               |
| `complaints/complaint-drafts.stories.tsx`                   | `AfterTheList`, `StillSending`: `list` becomes `table`. `BesideTheMenu` (360 px): unchanged                                            |
| `moderation/waiting-list.stories.tsx`                       | `Waiting`: `list` to `table`, `listitem` to data rows. `MorePages`: `entries()` to data rows. `Empty`: add "no table" beside "no list" |
| `complaints/story-kit.tsx`                                  | New data and helpers only; `entry()` and `waiting` keep their values                                                                   |
| `complaint-list.tsx`, `waiting-list.tsx` (code, not a test) | `[data-entry] a` stays the way to the new link: the part keeps `data-entry` on rows and cards                                          |

Unchanged and expected green: `complaint-card`, `-actions`, `-close`, `-map`, `decision-form`, `complaints-pages`, `frame`, `header`, `help-pages` stories; `test/contract`; API tests. **Journeys: no change.** `resolve-complaint` (phone, `?status=OPEN`) and `reopen-journey` (moderation list at desktop width, so now a table) find the link "Complaint No. N" and use no filter field. A change needed beyond this table is reported, not made silently.

## 5. E2E budget

**None new, none changed.** Row press, filters and lateness are one application with faked answers; the two journeys that pass through a list cover the real wiring. `playwright-test-planner` and `-generator` get nothing.

## 6. Comparison with 05320a5

One-off, by script in a scratch folder, `uk` and `en`, 360 x 640 and 1280 x 800, clock fixed in both builds.

| Must be identical                                                                                                                                                                                                 | May differ                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| The complaint page: every story of `complaint-card`, `-actions`, `-close`, `-drafts`, `-map` and `decision-form`, as pixels, visible text and accessibility tree; its spoken refresh (existing stories unchanged) | The three lists from 1024 px; page width up to 1200 px     |
| Residents' site and admin panel stories, as pixels and text                                                                                                                                                       | Filters: place of the button, what is in sight, the number |
| Other portal pages (profile, staff, requests, help lists), width 960 px included                                                                                                                                  | 768 to 1023 px: filters behind the button (D-04)           |
| A card of a complaint that is not late, at 360 px: facts, order, look                                                                                                                                             | The order line, the lateness words, help texts             |

- **M1 weight:** gzip of the portal's built JS plus CSS, new minus old, at most 10 kB; `pnpm-lock.yaml` and `package.json` dependencies unchanged; no new address of another site in `dist`.
- **M2 other apps:** the table above. Their built files may differ in bytes (shared texts and `packages/ui`); what is seen may not. `git diff --stat` shows nothing under `services/`, `packages/contracts`, `apps/citizen-web`, `apps/admin-panel`.

## 7. Test data and environment

- **Clock:** `spyOn(Date, 'now')` from `storybook/test`, fixed at 2026-12-30T12:00:00Z, restored after each story; deadlines are written as offsets from it. No real waiting, no new dependency. This is needed for old stories too: the story complaint's deadline is 2027-01-03, after which every `entry()` would show lateness on the real clock.
- **Stories:** 60 complaints as 50 plus 10 (with one repeated); category, object title and detail, district and unit of exactly 100 `W`, the widest case (digits are narrower, and the language check accepts it).
- **Testers, local stack only:** their own complaints with a run marker, made through the API fixtures; more than one resident (10 a day each) for 60; staff EX with one and with three units, CT, PA, PL. Deadlines are moved by `due_at` of their own complaints in the local database, as API-08 does; status is never touched. A small seed script outside the repository. The overdue job then sets the priority, so "late without priority" lasts only until it runs.
- Stubs: none new. No feature flag.

## 8. Testers

They run no suites and do not read each other's reports.

| Who                        | Criteria and charter                                                                                                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tester-a                   | AC-01 to AC-05, AC-08. Four roles, 1280, 1024, 360 px: facts and columns against `05320a5`, filters by link and reload, row press, marking text, new tab from the link, back both ways, help against screens. Charters 2 and 3 of `risk.md`                                     |
| tester-b                   | AC-06, AC-07 and the states of AC-03. Deadlines around now, a browser in another time zone, a list left open, a device clock a day wrong (expected: a wrong N, D-09), lost connection, double click and fast presses, "Show more" and return to the window. Charters 1, 4 and 5 |
| nfr-tester (accessibility) | AC-NFR-01, AC-NFR-02: keyboard only, 320 px, 200% zoom, text spacing, forced colours, low windows, turning with the focus in each place, table semantics in Chromium and WebKit                                                                                                 |

## 9. Regression scope and gate

Rerun: all stories (the shared runner and `packages/ui` change), all unit tests of `service-portal`, `i18n`, `ui`, the portal contract tests, both journey sets. API tests only if `services/` or `packages/contracts` appear in the diff, which this slice must not.

All runs are local, there is no CI. In this order:

1. `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm build` (these may run together).
2. `pnpm test:storybook` (all stories, `uk` and `en`, about 2 minutes), then the WebKit run of 3.2. Not beside journeys or a second Storybook build.
3. `pnpm test:e2e`, then `pnpm test:webkit` (about 1.5 minutes each), one at a time and alone: they empty the test stack. Never while a tester uses it.
4. M1, M2, the seeded faults (in a copy with its own build).

Passed means: every run green with its exit status seen, no retry, every fault of 3.3 caught, what was not run listed. Full run before the first acceptance round and before hand-off; between rounds only the affected files.

**Gaps (no automated proof):**

- A real screen reader (AC-NFR-01 names VoiceOver or NVDA): an agent cannot listen. The human, or the line stays "not checked".
- Real Safari with a mouse or trackpad and a real phone: Playwright WebKit is close, not the same.
- A browser with visible scrollbars (Windows, or macOS "always show"): at 1024 px the table gets about 15 px less.
- A time zone other than the city's in a browser is covered by story data and the tester, not by changing the runner's zone.
- Whether it looks good and is dense enough: the human.

## 10. SPEC-ISSUES and gaps to settle before approval

Settled before approval, 2026-12-30: 1 to 4 as proposed, written into `spec.md` (D-11, 4.3, 5) and AC-03. 5: accepted, proven by a story. 6: AC-NFR-01 now asks for what a screen reader is given; real speech is heard by a person in 9e-2. 7: judged at the early look. 8: proven by R2.

1. **Stories may change for one more reason (spec 5).** The clock must be fixed, and `FiltersOpen` and `DateTyped` change their steps (section 4). Proposed: accept these.
2. **"Pressing it keeps the focus on it" (spec 4.3).** Safari gives no focus to a button pressed with the mouse. Proposed: the focus is on "Фільтри" after a mouse press too, as the menu button does since 10c-1.
3. **D-11 with a modified press on a row.** "New tab and similar work on the link only": does Cmd or Ctrl press on a row do nothing, or open in this tab? Proposed: nothing.
4. **D-11 and a double click.** A double click to mark a word opens the complaint with its first press. Proposed: "marking text" means dragging; say so, or accept it as a known limit.
5. **AC-07 on a running system.** "Waiting without priority, 3 days late" cannot be held once the job of SLA-02 runs: it is proven by the story only.
6. **AC-NFR-01 screen reader:** name who does it (see Gaps).
7. **Narrowest table (not a contradiction).** At 1024 px the four columns have 732 px (1024 - 276 - 16), about 717 with a visible scrollbar. With 100-character words and larger text spacing they can stay inside only by breaking words anywhere, which may leave a column very narrow. No criterion sets a least width; judged at the early look.
8. **One arrangement and kept focus (not a contradiction).** Removing the focused element puts the focus on `body` before the new one is drawn: the focused complaint or control has to be noted when the width changes, as `side-frame.tsx` does. R2 proves it.
