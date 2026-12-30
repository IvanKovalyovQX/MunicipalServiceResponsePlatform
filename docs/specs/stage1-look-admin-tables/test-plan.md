# Test plan: stage1-look-admin-tables (slice 10d-2)

Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, the present stories and runner checks. Base: `77833be`. Unit and Storybook tests in Chromium only (D-04). Nothing was run; what is said about today's code is read from the working tree.

## 1. Layer map

`integration` is a Storybook story played by the test runner with the checks of `packages/ui/.storybook`. "Red first": **old** fails on the base; **fault** is shown failing with the planted fault (3.4).

Story names are under `Admin/<page>/Table` (new files `categories-table`, `departments-table`, `reasons-table.stories.tsx` in `apps/admin-panel/src`). "Adapted" are the present stories of 4.

| AC-ID      | Behaviour (short)               | Layer           | Why this layer                     | Test location and name (planned)                                                             | Red first         | Acceptance check |
| ---------- | ------------------------------- | --------------- | ---------------------------------- | -------------------------------------------------------------------------------------------- | ----------------- | ---------------- |
| AC-01      | Categories table                | integration     | Columns, badges, pointer           | Categories `Table1024`; adapted `List`                                                       | old               | automated        |
| AC-02      | Departments and reasons tables  | integration     | As above                           | Departments and Reasons `Table1024`; adapted `List`, `Shown`                                 | old               | automated        |
| AC-03      | Cards on a phone                | integration     | Another width                      | `Cards360` of the three pages                                                                | old (badge, list) | automated        |
| AC-04      | States without table or cards   | integration     | Faked states                       | Present state stories with runner rule T3; adapted `Failed`, `DeletedAndNotRead`, `NoAccess` | fault             | automated        |
| AC-05      | Actions as before               | integration     | Windows, requests, messages, focus | Adapted stories and unedited ones; `Cards360`; `EnablePending`                               | fault             | automated        |
| AC-06      | Width passes 1024 px            | integration     | Only the runner resizes            | `WindowFromRow` (3 pages), `EnablePending` (categories, reasons), `UI/Data list/Buttons`     | fault             | automated        |
| AC-NFR-01  | Keyboard and reader             | integration     | Real Tab walk, axe, roles          | `Table1024`, `Cards360`, `Extremes`                                                          | fault             | automated        |
| AC-NFR-02  | Widths, long names, colours     | integration     | Runner changes size and colours    | `Extremes` (3 pages)                                                                         | fault             | automated        |
| AC-NFR-03a | Only four new texts             | unit            | Pure data                          | new `packages/i18n/src/admin-tables.spec.ts`; `complaint-texts.spec.ts` unedited             | old               | automated        |
| AC-NFR-03b | Checks pass, the rest unchanged | integration     | The present stories hold it        | All stories of the three applications; comparison M2                                         | fault             | automated        |
| AC-NFR-03c | Weight and dependencies         | acceptance-only | One-off measurement                | M1                                                                                           | no                | automated        |

AC-NFR-03 is split: three behaviours. No contract, API or E2E test: no rule, request, permission or contract changes.

## 2. Order of work

1. Runner extensions (3.3), run on the unchanged stories: green, or report.
2. Unit test of the texts, `DataList` story, new page stories: seen red, then the code.
3. Adapt the present stories, seeded faults, gate (7).

## 3. Checks

### 3.1 New stories: 15

All play in `uk` and `en`, with `expectHelp` as the present files. No new story repeats a present one at the default width; the 1280 px facts are in the adapted stories.

| Story                                 | Parameters and what it asserts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UI/Data list/Buttons` (1, new file)  | Rows with two buttons, no `onOpen`, no order line, own column widths. `still`; `across` from the second button of the second row, 1280 to 1023 to 1024 and to 360. `data-list.stories.tsx` unedited                                                                                                                                                                                                                                                                                                                                                                 |
| `Table1024` (3)                       | `windowSize` 1024 x 768, `still`, `axeAt: [1024]`. One table by name; column headers in order; rows in order with the name as `rowheader`, no link; every fact of AC-01 or AC-02 per row; button names in order; a press on a row opens nothing and sends nothing; badge word, `data-icon` tick or cross, `aria-hidden`, colours of the tone; no badge for departments; notes above "Add" (reasons); Tab from "Add" visits the buttons entry by entry; no `[data-entry][tabindex]`; `across`: second button of the second row to 1023 and back, and "Add" unchanged |
| `Cards360` (3)                        | `windowSize` 360 x 640, `forced`. No table, no `columnheader`; one list by name; per card one `h2`, every fact with its label, the same badges, button names in order; `[data-entry]` count equals the entries; no border inside the card's border; each button text on one line. Presses every button once: the right window opens (cancel it), "Enable" sends once                                                                                                                                                                                                |
| `Extremes` (3)                        | 80-character names, 200-character examples, a disabled category, a department with 20 such categories. `windowSize` 1024, `header`, `forced`, `axeAt: [1024]`, `focusAt` 1024 x 768, `windows` 360 x 640, 768 x 800, 1023 x 768, 1024 x 768, 1920 x 1080, 640 x 400 (200% of 1280). The runner adds 320 px, text spacing, 360 and 1280. Play: each row button text is one line (Range client rects); `main` has `max-width` 960 px                                                                                                                                  |
| `WindowFromRow` (3)                   | `windows rounds` (T1), all cases of 3.2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `EnablePending` (categories, reasons) | Held answers, released by a `data-helper` button. Two disabled entries. A second press sends nothing; `across` on the pending button 1280 to 1023 to 1024; then T1 rounds: one fails (focus on "Enable" of that entry, in the new shape), one succeeds (heading)                                                                                                                                                                                                                                                                                                    |

### 3.2 Window and width cases (`WindowFromRow`)

Each round opens with a real Enter on the named button, changes the width, then leaves. At every width: the same window, the same typed text and refusal, focus inside it, request count unchanged, table or cards never both.

| Opened from                      | Widths               | Leaves with        | Focus afterwards                  |
| -------------------------------- | -------------------- | ------------------ | --------------------------------- |
| "Edit", name half typed          | 1280 to 360          | "Cancel"           | same button, same entry           |
| "Edit"                           | 360 to 1280          | Escape             | same button                       |
| "Edit"                           | 1280, 360, 1280, 360 | Escape             | same button                       |
| "Add", name half typed           | 1280 to 360          | Escape             | "Add"                             |
| "Disable" or "Delete", refused   | 1280 to 360          | "Cancel"           | same button                       |
| "Edit"                           | 1280 to 360          | "Save"             | same button; departments: heading |
| "Disable" or "Delete", confirmed | 360 to 1280          | the confirm button | heading                           |

Departments have "Delete" only; categories have both, one of each in the last two rows.

### 3.3 Runner: extensions

| ID  | Change                                                                                                                                                                                                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | New parameter for window rounds, in `look-checks.ts`, after `checkAcross`: size, open selector, optional typing or confirm press, widths, way of leaving or a release selector, expected focus. Real keys; reuses `contentOfWindow` and `listProblems`; fails on focus on `body`; reads a `data-helper` request count |
| T2  | New parameter `still`: under a real mouse no `main [data-entry]` changes its background, and none has a pointer cursor                                                                                                                                                                                                |
| T3  | A `main [data-list]` without a `[data-entry]` is a problem; in forced colours `main [data-list] table` has an edge                                                                                                                                                                                                    |

**One change that is not an extension.** `listProblems` counts every `ul` inside `[data-list]`. A department's category names are a list inside a cell or card, so it would fail on a correct page. Count direct children only (`:scope > table`, `:scope > ul`), and show it still fails with table and cards both rendered.

### 3.4 Faults to seed (one at a time, in a copy)

| Fault                                                               | Must be caught by                     |
| ------------------------------------------------------------------- | ------------------------------------- |
| No focus return after a window in one page                          | T1 of that page                       |
| Focus across widths restored to a link only, or to the first button | `across` in `Buttons`, `Table1024`    |
| Windows rendered inside the list                                    | T1 (window made anew)                 |
| `data-entry` dropped from panel rows                                | `Cards360`, `Table1024` counts        |
| Pointer or hover left on rows without `onOpen`                      | T2                                    |
| Empty list rendered in `None`                                       | T3                                    |
| Old list kept beside the failed reading (departments)               | adapted `DeletedAndNotRead`, `Failed` |
| A table planted on "No access" (reasons)                            | adapted `NoAccess`                    |
| A fact left out of the card, or of a cell                           | `Cards360`, `Table1024`               |
| Narrow columns that split "Редагувати"                              | `Extremes`                            |
| No wrapping of long names                                           | `squeezed`, `Extremes`                |
| Badge without icon, wrong tone, or too pale                         | `Table1024`; axe                      |
| Border removed from table, cards or row lines                       | forced colours                        |
| "Enable" not ignoring the second press                              | `EnablePending`                       |

## 4. Present stories and journey that change

Only where a card becomes a row. Expected facts, texts and counts stay. A row is found by its `rowheader`; counting uses `[data-entry]`. "Nothing listed" means: no table, no list of that name, no `[data-entry]`.

| File                        | Change                                                                                                                                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `categories.stories.tsx`    | `article` lookups in `List`; in `failed()` (`Failed`, `DepartmentsFailed`); in `Deleted`; in `notDeleted()` (`TooSoon`, `HasComplaints`, `NotChecked`, `NoAnswer`)                                                                       |
| `category-form.stories.tsx` | `AddedInThePage`: last article becomes last row                                                                                                                                                                                          |
| `departments.stories.tsx`   | Helper `card` (`List`, `failed()`, `Added`, `Renamed`); counts in `List`, `Deleted`; two lookups in `Links`; **`queryByRole('article')` null** in `failed()` (`Failed`, `DepartmentsFailed`, `CategoriesFailed`) and `DeletedAndNotRead` |
| `reasons.stories.tsx`       | Helpers `names` and `card` only (their callers unedited); **`queryByRole('article')` null** in `NoAccess`. Over 700 lines: move `open` and its helpers to `reasons-story-kit.tsx`; no story moves                                        |

The three null assertions would be always true on a table; each is rewritten as "nothing listed" and seen failing once. `routing.stories.tsx` keeps its `article` lookups. All other present stories, `UI/Data list` and every portal story stay unedited.

**Journey** `tests/e2e/src/admin-categories.spec.ts`: `cards` becomes the rows of the table "Categories" that have a `rowheader`; the rest stays. It is not run (D-04), so **not proven**; only lint and type check see it.

**E2E budget: 0.** `playwright-test-planner` and `-generator` get nothing.

## 5. Comparison with the base

One-off scripts in a scratch folder, Chromium, `uk` and `en`, 360 x 640 and 1280 x 800.

- **M1:** gzip of the panel's JS plus CSS at most 10 kB above `77833be`; no dependency or lockfile change.
- **M2:** portal list and resident stories, and the panel's header, tabs, routes, settings, help and sign-in stories: the same pixels and visible text. This alone holds the portal's column widths. `git diff --stat` shows nothing under `services/`, `packages/contracts`, `docs/help`, `apps/service-portal`, `apps/citizen-web`.

## 6. Test data and environment

Fake APIs of `story-kit.tsx`, extended with long data and held answers. No stack, clock or flag.

## 7. Regression scope and gate

`pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`, `pnpm test:storybook` (all three applications: shared part and runner change), then M1, M2 and the faults. Passed means exit status seen, no retry, every fault caught, what was not run listed. Not run: API and contract tests (nothing they cover changes), journeys, WebKit, testers.

**Gaps (no automated proof):**

- By the human: a real screen reader; whether it looks good and is dense enough.
- Safari, iPad, a real phone turned with the keyboard up, forced colours outside Chromium.
- The running panel against a real server, and the category journey.
- AC-05 at 360 px: every button is pressed, but refusals and overtaken changes are played at 1280 only (same handlers).

## 8. Counts

11 rows for 9 criteria: `integration` 9, `unit` 1, `acceptance-only` 1; `contract`, `api`, `e2e` 0. Acceptance checks: 9 criteria `automated`, 0 `ui`; looks and screen reader by the human. New stories: 15. SPEC-ISSUEs: none.
