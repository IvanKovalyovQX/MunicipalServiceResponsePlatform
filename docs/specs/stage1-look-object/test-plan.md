# Test plan: stage1-look-object (slice 10b-2)

Inputs: `spec.md`, `acceptance-criteria.md` (not approved yet), `risk.md`, `docs/app-core/TESTING.md`. Baseline: commit `4777589`. Nothing was started or run. What is said here about today's behaviour is read from the code.

## 1. Layer map

`integration` is a Storybook story played by the test runner in Chromium, with the runner checks of `packages/ui/.storybook`. `ui` is the black-box tester with a headless browser. `automated` means a passing check is the evidence. Letters point to sections 3 and 4; `E` is the existing stories, unchanged.

| AC-ID     | Behaviour (short)             | Layer                             | Why this layer                                                                                                               | Test location (planned) | Acceptance check |
| --------- | ----------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------------- |
| AC-01     | Result of a search in sight   | integration                       | Needs real layout and scrolling; the search function is a fake that can be slow or fail                                      | S1                      | ui               |
| AC-02     | Object window on a phone      | integration; one e2e step (split) | Two behaviours: shape, strip and modality are layout (story). The house whole in the strip needs a real map and camera (e2e) | S2, J1                  | ui               |
| AC-03     | Object window on a computer   | integration                       | Place, width, edge and backdrop are layout. The house right of the window is already in `map-object` and does not change     | S3, J0                  | ui               |
| AC-04     | Order and look of the window  | integration                       | Every state can be drawn by props                                                                                            | S4                      | ui               |
| AC-05     | Shape and order of the form   | integration                       | The real `ReportDialog` with a fake port and router draws form and sent message                                              | S5                      | ui               |
| AC-06     | Errors, files, draft          | integration                       | Same story kit; the changes of size are made by the runner                                                                   | S6, R5                  | ui               |
| AC-07     | Keyboard focus in sight       | integration                       | A real Tab key in a real layout: the runner walk                                                                             | R1, R2, S7              | ui               |
| AC-08     | Nothing else changes          | integration                       | Existing stories hold the actions; appearance is a one-off comparison                                                        | E, B1, S8, U2           | ui               |
| AC-NFR-01 | Contrast, forced colours      | integration                       | The runner emulates forced colours and reads computed colours. Token arithmetic already exists in `tokens.spec.ts`           | R4, S9, U1              | ui               |
| AC-NFR-02 | Keyboard, screen reader names | integration                       | Focus, tab order, roles and names are in the story DOM                                                                       | R1, S4, S5, E, B1       | ui               |
| AC-NFR-03 | Narrow, low, spaced-out pages | integration                       | The runner sets sizes and text spacing                                                                                       | R3, S10                 | ui               |
| AC-NFR-04 | Weight, origin, libraries     | acceptance-only                   | One-off measurement against `4777589`; no permanent size test is asked for                                                   | M1, M2, U2              | automated        |

Placement: no unit test of its own (no new rule or arithmetic; if the build writes the "must the page scroll" rule as a pure function, test it in `vitest` beside it). No contract, API, integration or database test: no service, contract, schema, permission or configuration change.

## 2. Order of work

Red first: write the check, run it on the old code, record the red result in the pipeline log. Where the old code already passes, make the named temporary change, see red, revert.

| Step | What                                                                                                                                                                                                      |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Before any code change: keep the old Storybook outside `storybook-static`; build the three applications from a `git worktree` of `4777589` (M1); take the "before" pictures of spec section 7             |
| 1    | Runner: R3 first, with its seeded cut-off, then R1, R2, R4, R5 and CR-8 on unchanged code. Sort what they find: this slice (stays red until built), portal or admin (named entry, backlog ID, 10c or 10d) |
| 2    | S1 red, then the search scroll and the compact message                                                                                                                                                    |
| 3    | S2, S3 red, then the window shell and the phone scroll. S4 red, then order and cards                                                                                                                      |
| 4    | S5, S6 red, then heading row, rows, spacing, file cards                                                                                                                                                   |
| 5    | **Early look by the human** (spec section 7): window and form at 360 x 640 and 1280 x 800, on the local system with a real map. Check by hand there that the house is whole in the strip                  |
| 6    | S7, S8 red, then the focus behaviour                                                                                                                                                                      |
| 7    | J1 and J2 as the human decides (section 6); gate (section 9); B1, M1; final look                                                                                                                          |

## 3. Checks

### 3.1 Runner (`look-checks.ts`, `test-runner.ts`)

Today `squeezed` reads `header`, `main` and their content, the walk starts from a mark in `body` (which cannot take the focus behind a modal window), and `checkFocus` runs only for `card` or `header`. So no window is checked for cut-off text or focus frames. New story parameter `window: true` switches both on.

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                                                               | Red first                                                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Walk inside `dialog:modal`: the start mark is put into the open dialog (absolute, so it adds no gap); the dialog counts as a scrolling list, so that a scroll is not read as a jump back. `window: true` without an open modal dialog is a failure. Walk backwards too (Shift+Tab) wherever `focusAt` is given                                                                                                                      | One control of the form with `tabIndex={-1}` once; old object window at 360 x 480 (A-5)                                                 |
| R2  | CR-7 and N-5: remove the exemption of every `textarea`. A text field of several lines that fits the window must be whole. Exceptions are named entries (story id, check, backlog ID, slice) in `look-checks.ts`; an entry that no longer fails fails the run. None for residents' stories. The exemption for a stop **higher than its scroller** covers the vertical part only and applies to the history tab panel (section 10, 2) | Residents' form on old code; one made-up entry must be reported as stale                                                                |
| R3  | With an open modal dialog, `squeezed` reads the dialog and its content instead of the page behind (the page width is still checked), and the dialog is itself a clipping place                                                                                                                                                                                                                                                      | **Seeded cut-off:** a fixed height with `overflow: hidden` on one part of the form; then one element wider than the window. Record both |
| R4  | Forced colours in windows: the dialog has a drawn border; every category row has one; the chosen row's border is thicker than the others; every card (`[data-entry]`, similar entry, file) has one. Dark and light, as today                                                                                                                                                                                                        | Remove the dialog border, then the thicker edge, once                                                                                   |
| R5  | New `parameters.turns` (list of sizes): after the play the runner marks the dialog, the textarea and the file list, sets each size, and requires the same marked elements, the same text, checked radio, file names, error texts and refused-file message                                                                                                                                                                           | Give the form a `key` that depends on `innerWidth >= 768` once: the marks vanish                                                        |

CR-8: the signed-in header story gets `windows: [[360, 640]]` (plain and with text spacing), beside the 320 px already run. Red: a header of fixed height with hidden overflow once.

### 3.2 Stories

Each size is set by `windowSize`. All run in `uk` and `en`. Extend the listed files; `map-screen.stories.tsx` and `report.stories.tsx` use the real `MapScreen`, `MapPanel`, `ObjectSearch` and `ReportDialog`.

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Location                                                     | Red first                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| S1  | District page, resident, 360 x 640, search answered when the story says: results, none, failed, "ц". After each: field and the thing under it inside the window and hit by `elementFromPoint`; focus unchanged; status or alert text. Already in sight: `scrollY` unchanged. Focus moved while waiting: unchanged. "Show more": unchanged. Retry after a failed first search counts, a failed next page does not. Same at 1280 x 480 for the panel's `scrollTop`, with `scrollY` 0. Failed search: gaps field row to message and message to button at most 24 px                                          | `map-screen.stories.tsx`                                     | Results lie below the first screen; message box is 192 px                                    |
| S2  | `MapScreen` with a choice and the real `ObjectWindow`. 360 x 640: dialog top 224, height 416, full width, corners `--radius-card`, 1 px `--field` top border, backdrop transparent, **map top at 0**; at point (180, 100) the hit is the dialog, a click there changes nothing, and a page control cannot take the focus. 360 x 480: height 400. 740 x 360: fills. 360 x 740 and 390 x 844: 481 and 549 high (N-1). Same height loading and with 60 history entries, content scrolls inside. **Short panel and panel that arrives after the window:** map top still at 0 (a page too short cannot scroll) | `map-screen.stories.tsx`                                     | Old box is 512 wide, centred, dimmed; map top stays under the header                         |
| S3  | 1280 x 800 and 768 x 1024: left 0, top 0, width 408, full height, right border 1 px `--field` (CR-4), backdrop transparent. Extends `withWindow`; its 767 px case changes from "512 centred" to the phone shape                                                                                                                                                                                                                                                                                                                                                                                           | `map-screen.stories.tsx`                                     | 767 case on old code; border colour on old code is `--line`                                  |
| S4  | 360 x 640 and 1280 x 800, guest and resident: order by boxes and by DOM as AC-04; "Close" right of the heading; one filled button, content width; "type · district" without visible labels; heading through both tab names inside the window at 360 x 640; "Resolved" first; cards with border and at least 8 px apart; loading, error, not found, hidden, empty, "Show more"                                                                                                                                                                                                                             | `object-window.stories.tsx`, `object-complaints.stories.tsx` | Old order has "Close" below the details and no cards. "Resolved first": swap the groups once |
| S5  | 360 x 640 and 1280 x 800: full screen, or 408 by full height; order of AC-05 with similar complaints and an earlier file; gaps at least 24 px; category rows at least 44 px, a click at the right end of a row chooses, chosen row 2 px `--accent`; "Send" is the last control and scrolls (not fixed); on the phone "Send" and "Choose files" as wide as the content; sent message has the same box as the form; closing shows no window                                                                                                                                                                 | `report.stories.tsx`                                         | "Close" at the bottom, no rows                                                               |
| S6  | 360 x 640: send empty (first faulty control focused, it and its message in sight); then category, 30 characters, photo of 1 MB and one of 10,485,761 bytes (refused by name), one upload held at a percentage; `turns` 740 x 360, 1280 x 800, 360 x 640 (R5); Close, Escape, Back, each "Keep editing". A failed send: the alert is focused and in sight (N-2). `UnsavedKept`, `DoubleClick`, `LostAnswer`, `SessionEnded`, `Discarded*` stay unchanged in what they assert                                                                                                                               | `report.stories.tsx`                                         | Old form at 360 is not full screen; R5 by the temporary `key`                                |
| S7  | `window: true`, `focusAt` 1280 x 800, 360 x 640, 360 x 480 on the window with history and nearby list and on the form; also 320 x 256 on the window. "Show more" by Enter with **three** pages, so that the button stays (history, and search results): button in sight. With two pages: first new entry focused and in sight. By click: `scrollTop` and `scrollY` unchanged                                                                                                                                                                                                                              | object, search and report stories                            | A-4 and A-5 on old code                                                                      |
| S8  | Outside the slice: keyboard walk in a low window over one portal form with a multiline field (decision form) and the reopening form; "Show more" by keyboard on "My complaints"                                                                                                                                                                                                                                                                                                                                                                                                                           | `decision-form`, `reopening`, `my-complaints` stories        | Textarea cut on old code; button out of view                                                 |
| S9  | Computed edge colours: window, category rows, fields, secondary buttons are `--field` or `--accent`; CR-4 also on the panel. Axe (in the runner) covers text contrast                                                                                                                                                                                                                                                                                                                                                                                                                                     | S2 to S5, `computer()` in map stories                        | Set the panel edge to `--line` once                                                          |
| S10 | `windows` 320 x 568, 360 x 640, 740 x 360, 768 x 1024, 1280 x 800, 640 x 400 (stands for 200%) on window and form, with longest names, a file name of 200 characters and `UNBROKEN` (2000). `FileStates` name goes from 184 to 200. 320 x 256 on window and form as well (N-2; for the form it is beyond the criteria, a failure there is reported, not excused silently)                                                                                                                                                                                                                                 | same stories                                                 | R3 seeded cut-off; an unwrapped 200-character name once                                      |

Test-only items of the 10b-1 backlog:

| Item | Check                                                                                                                                              | Red first                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| CR-3 | J2                                                                                                                                                 | J2                                                |
| CR-4 | S3, S9: panel and window edges are `--field`                                                                                                       | Change the colour once                            |
| CR-5 | District page story with `StreetSections` in the panel: heading, sections, search, legend, cities, in this order in DOM and by place, 360 and 1280 | Move `sections` below `search` in `MapPanel` once |
| CR-6 | Map stories with long city and district names, under their `windows`                                                                               | A name cell with `white-space: nowrap` once       |
| CR-7 | R2                                                                                                                                                 | R2                                                |
| CR-8 | Section 3.1                                                                                                                                        | Section 3.1                                       |

Existing assertions that must change because behaviour changes: `withWindow` at 767 px; in `object-window.stories.tsx` the `selector: 'dd'` and the exact-text district lookups only if the list of details is dropped (section 10, 1). No other existing assertion is to change.

### 3.3 Unit, static and one-off

| ID  | Check                                                                                                                                                                                                                                                                                                                           | Red first                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| U1  | `tokens.spec.ts`: `--field` and `--accent` on surfaces and map ground are in place. No new pair unless a new colour appears                                                                                                                                                                                                     | In place                               |
| U2  | `git diff 4777589 -- packages/i18n` shows no new or changed text; `git diff 4777589 -- '**/package.json' pnpm-lock.yaml` shows no new runtime dependency                                                                                                                                                                        | Read at the gate                       |
| U3  | `framing.spec.ts`: how far the map moves up for a clicked object: not covered, partly and wholly covered, higher than the strip, no window over the map; the slide to the right on a computer is unchanged                                                                                                                      | The function does not exist yet        |
| B1  | Old against new Storybook, not committed. `ariaSnapshot()` in `uk` and `en`: differences allowed only in the object window (order; type and district), form (place of "Close") and sent message. Pictures at 360 and 1280: identical for staff windows, moderation form, portal evidence files, staff headers, discard question | It must report the allowed differences |
| M1  | Gzip sum of all `.js` and `.css` of each application, built with `tests/human/src/build-app.mjs` from a worktree of `4777589` and from the result: growth at most 10 kB each; no new `url(`, `@import` or `src` of another origin                                                                                               | A build against itself gives 0         |
| M2  | Requests recorded while window and form are opened on the local system, old and new: no new origin                                                                                                                                                                                                                              | The old list is the reference          |

Speed (N-3): `packages/map` changes (C-6), so `pnpm test:speed --only map` runs once on the frozen tree, on mains power with the computer idle; every district at most 3.0 s.

## 4. Browser journeys

| ID  | Journey and step                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Change needed                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| J0  | `map-object` AC-01/02/29: house right of the 408 px window (AC-03, existing). Lines 121 and 142 read `getByRole('definition')`                                                                                                                                                                                                                                                                                                                                                          | Only if the list of details is dropped |
| J1  | `map-object` AC-08/49 (360 x 640), a step: with the window open, opened once from the search and once by link, the box of the outline (`drawn`, which hides the dialog) lies between the top of the window and the top of the dialog. Then a house low on the map is tapped (C-6): its outline lies in the strip; a house already in the strip is tapped: the map does not move in its frame. Red: on the build, with the phone scroll removed once, then with the move up removed once | Yes                                    |
| J2  | `map-object` AC-10/11/37 and AC-12, CR-3: `inFreePart` after the reload of the page and after Back from sign-in. The reload is in AC-10/11/37 and the Back from sign-in in AC-12; both use `inFreePart` with the window open. Red: a house placed under the panel once (margins of `framing.ts` without the column)                                                                                                                                                                     | Yes                                    |

**Smallest set that needs a change: `map-object.spec.ts` only. No new file, no new `test()`.** J1 is here because a stand-in map cannot prove that the whole house is in the strip, and AC-02 is P1.

Run without change, because behaviour under them changes: `keyboard-object` (scroll after Enter, window shapes, 360 and 320 x 256) and `submit-complaint` (the whole form, "Close" moved). `TESTING.md` asks for `test:webkit` after a change to dialogs.

**If the human skips the browser runs, this stays unproven:**

- the whole highlighted house in the strip on a real map, also after a tap low on the map (AC-02, P1): only the tester's and the human's eye, with no guard against later change;
- CR-3 stays open (an edit that was never run is not done);
- search, window, nearby and close by keyboard over a real map after the new scrolls;
- a complaint sent through real services with history Back, after the form was rearranged;
- anything in WebKit: the bottom window, `100dvh`, focus scrolling. The runner is Chromium only.

A cheaper middle way: Chromium only for `map-object` and `keyboard-object`, plus the report, object and search stories run once in WebKit (`run-tests.mjs` takes runner arguments; not tried).

## 5. Black-box tester (`ui`, headless)

Running local system, invented data, `uk` and `en`. Does not rerun stories or journeys.

- AC-01: searches of the criterion, also slow and blocked, 360 x 640 and 1280 x 480.
- AC-02: 360 x 640, 360 x 480, 740 x 360; house from search and link, whole in the strip; tap on the strip; Close, Escape, Back. N-1 beyond the criteria: also 360 x 740, 390 x 844, choice by click and from "Nearby"; report what is seen (a tapped house low on the map must be in the strip, C-6).
- AC-03, AC-04: both widths, guest and resident, the three complaints.
- AC-05, AC-06: form, similar complaints, files of both sizes, rotation during an upload, ways to leave.
- AC-07, AC-NFR-02, AC-NFR-03: keyboard only, the sizes and text spacing of the criteria, long names.
- AC-08: usual actions on complaint, account and "My complaints" pages, one moderation form, portal evidence, one admin window.
- AC-NFR-01: forced colours dark and light; AC-NFR-04: the request list (M2).

## 6. E2E budget

**0 new journeys.** Steps in three tests of `map-object.spec.ts` (J1, J2) and, only if the list of details is dropped, two locators (J0). No `playwright-test-planner` or generator work. The human decides whether they are run (section 4).

## 7. Regression scope

- All stories of the three applications in both languages (runner, `Dialog`, `form.module.css`, `fields.tsx`, `paged-list.tsx`, `state-message.tsx` are shared).
- `map-screen`, `header`, `report`, `object-window`, `object-search`, `object-complaints`, `complaint-form`, `complaint-files`, `my-complaints`, `reopening` stories; portal complaint, evidence and moderation stories.
- Journeys: `map-object`, `keyboard-object`, `submit-complaint`; `followed-rejected` (history inside the window); `resolve-complaint` and `reopen-journey` only if the shared file or choice parts change their default look.
- After a phone window closes: map in sight, view not shifted (`map-object` AC-08/49, existing).

## 8. Data and environment

Story data with long names, a 2000-character description, a 200-character file name, 60 history entries, three pages of history and results. Journeys and tester: local stack with the imported test city (`pnpm infra:up`, `db:migrate`, `db:seed`), Chromium and WebKit, accounts from the API test fixtures, no `try:system` at the same time. No real personal data; no feature flags; no new stubs.

## 9. Gate

During the build, affected only: `pnpm --filter @msrp/ui test:unit`, `pnpm --filter @msrp/ui build:storybook`, then `node packages/ui/.storybook/run-tests.mjs <story file>`; type check of the touched packages. After a change to the runner or a shared CSS module, all stories.

Once on the frozen tree, before acceptance: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`, `pnpm test:storybook`, U2, M1, B1; then, if the human agrees, only `map-object`, `keyboard-object` and `submit-complaint` in Chromium and WebKit, and the speed check. The record says which ran. Contract, API, integration and database tests are not run.

## 10. SPEC-ISSUES and gaps

Settled on 2026-12-29 before approval, as proposed (criteria and spec changed):

1. **AC-04 against AC-NFR-02.** AC-04 removes the words "Тип" and "Район"; AC-NFR-02 wants names and roles as today; spec 4.5 says only the **visible** labels go. Dropping the list of details removes the term and definition roles, the labels for screen readers, and breaks `map-object` lines 121 and 142. Proposed: keep the list, hide the terms visually, and write "visible words" in AC-04.
2. **AC-07, "every control that takes the focus is wholly in sight".** The tab panel is a focus stop (`tabIndex=0`) and with a history of cards is higher than the window at 360 x 640, so this cannot be met. Proposed wording: a part higher than the window shows its frame at the sides.
3. **AC-08 against spec CR-7.** CR-7 allows named portal text fields that still fail ("10c"); AC-08 says portal fields of several lines are scrolled into sight whole. Proposed: an entry is allowed only for a failure that is not this scroll; with the change in the shared `TextField` none is expected.

Risks and limits, no change of wording needed:

4. AC-02 has no room if the page is too short to scroll the map's top to the window's top (short panel, panel still loading). S2 holds that case. The height of the house against the 224 px strip is not measured until J1 or the early look.
5. Risk N-1 asks for the object in the strip at more sizes and also after a click; the criteria promise 360 x 640 only, from search, link and tap (C-6, C-16). Risk N-2 asks for 320 x 256 for the form and for the refused-send message and success in sight; no criterion asks for it. S6 and S10 check them anyway.
6. AC-NFR-02 "announced" is proven as names, roles and status regions only. 640 x 400 stands for 200% zoom; emulated forced colours for a real contrast theme.
7. Real Safari, speech of a screen reader, a real phone with its keyboard: 9e-2.
8. Appearance has no permanent guard until the snapshots of 9f; B1 and M1 are one-off.

## Counts

- Criteria: 12. Layers: integration 11 (AC-02 also has one e2e step and a unit check), acceptance-only 1, contract 0, api 0.
- Acceptance check: `ui` 11, `automated` 1 (AC-NFR-04; its request list is also read by the tester).
- E2E budget: 0 new journeys; steps in `map-object.spec.ts`.
