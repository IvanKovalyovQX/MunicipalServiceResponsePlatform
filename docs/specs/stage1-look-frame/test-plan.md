# Test plan: stage1-look-frame (slice 10c-1)

Inputs: `spec.md`, `acceptance-criteria.md` (not approved yet), `risk.md`, `docs/app-core/TESTING.md`. Baseline: commit `9b57cd7`. Nothing was started or run. What is said here about today's behaviour is read from the code. Section 10 lists what should be settled before approval.

## 1. Layer map

`integration` is a Storybook story played by the test runner in Chromium, with the checks of `packages/ui/.storybook`. `ui` is the black-box tester. `automated` means a passing check is the evidence. Letters point to section 3; `E` is the existing stories. New files (names are the developer's choice): `packages/ui/src/side-frame.stories.tsx` (**FS**), `apps/service-portal/src/frame.stories.tsx` (**PS**, the whole portal with its routes).

| AC-ID     | Behaviour (short)                             | Layer           | Why this layer                                                                           | Test location (planned)                               | Acceptance check |
| --------- | --------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------- |
| AC-01     | Side menu on a computer                       | integration     | Column, position while scrolling and widths need layout                                  | S1: FS, PS                                            | ui               |
| AC-02     | Short header on a phone                       | integration     | Heights, rows and 44 px are measured; the runner sets the size                           | S2: FS, `header.stories.tsx`                          | ui               |
| AC-03     | The menu on a phone                           | integration     | Open, close, focus and filters need the router, not a server                             | S3: PS                                                | ui               |
| AC-04     | Links and current page by role                | integration     | `menuFor` is proven in `access.spec.ts`; the drawing and typed addresses need the routes | S4: `header.stories.tsx`, PS, E                       | ui               |
| AC-05     | When there is no menu                         | integration     | Each session state is a faked answer; the second tab is a message on the channel         | S5: PS, `help-pages.stories.tsx`, sign-in stories     | ui               |
| AC-06     | "My profile"                                  | integration     | Data is props; sign-out without an answer is a fake                                      | S6: `screens/home.stories.tsx`                        | ui               |
| AC-07     | Help pages                                    | integration     | Order, width, scroll frames and announcement are in the page                             | S7: `help-pages.stories.tsx`, `help/help.stories.tsx` | ui               |
| AC-08a    | Everything else works, nothing typed is lost  | integration     | Existing stories hold the actions; appearance is a one-off comparison                    | S8, E, B1, U2                                         | ui               |
| AC-08b    | Weight, origin, libraries                     | acceptance-only | One-off measurement against `9b57cd7`; no permanent size test                            | M1, M2, U2                                            | automated        |
| AC-NFR-01 | Keyboard, names, layers, focus                | integration     | Real Tab walk and real Escape in the runner                                              | S9: PS, FS; R2, R7                                    | ui               |
| AC-NFR-02 | Low windows, across 1024 px                   | integration     | Only the runner can change the window size                                               | S10: PS, FS; R5, R6                                   | ui               |
| AC-NFR-03 | The shared checks see the new frame           | integration     | The checks themselves; proven by seeded faults                                           | R1 to R8, section 3.3; journeys                       | automated        |
| AC-NFR-04 | Widths, zoom, texts, contrast, forced colours | integration     | The runner sets sizes, spacing and colours                                               | S11, R2, R8, U1                                       | ui               |

AC-08 is split because it holds two behaviours: what a person sees, and the size and origin of the build.

Placement: no new unit test (no new rule or calculation; the width listener needs a real browser). No contract, API, database or new E2E test: no service, contract, data or permission change. Server checks of ROLE-02 stay with the existing API tests.

## 2. Order of work

Red first: write the check, see it fail on the old code (a copy of `9b57cd7`) or with a named temporary fault, record it in the pipeline log. A check not seen red is reported as such.

| Step | What                                                                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Before any code: build the old Storybook and the three applications from a `git worktree` of `9b57cd7` outside the repository (B1, M1); take the "before" pictures                     |
| 1    | **Shared checks R1 to R8**, then all stories on unchanged code: green. Each fault of 3.3 that needs the frame is first shown on a temporary story with a column header (not committed) |
| 2    | The part in `packages/ui` with FS. Seed every fault of 3.3 on the real frame, one at a time, in a copy                                                                                 |
| 3    | Portal: `portal-page.tsx`, pictures, the new text; change `header.stories.tsx`; PS with S3 to S5 red first                                                                             |
| 4    | "My profile" (S6), one help article (S7)                                                                                                                                               |
| 5    | **Early look by the human:** frame (side, closed, open), "My profile", `platform-admin-setup`, at 360 x 640 and 1280 x 800, `uk`                                                       |
| 6    | Rest of help, "not available", S8, S10, S11                                                                                                                                            |
| 7    | Gate (section 9), final look, testers                                                                                                                                                  |

## 3. Checks

### 3.1 Runner (`look-checks.ts`, `test-runner.ts`)

Extended only. No rule is loosened except the one step named in spec 5, and no story opts out.

| ID  | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Open menu stays open.** New parameter `menu: 'open'`. The runner goes to 1280 px between the 360 px checks, and narrowing closes the menu, so without this the open menu is checked once (first language) or not at all. After **every** change of size below 1024 px, the runner presses "Меню" if it is closed and **fails** if there is no button or `aria-expanded` is not `true`. It applies in the width loop, `checkSqueezed`, `focusAt` and forced colours |
| R2  | Tab walk: one step from the last stop in `header` to the first in `main`, only when the header lies wholly left of `main`. Scrolling places are looked for in `header` and its parts too                                                                                                                                                                                                                                                                             |
| R3  | `squeezed`: include `header` itself. "Wider than its place": add `nav`                                                                                                                                                                                                                                                                                                                                                                                               |
| R4  | `squeezed`: a link or button of `header` that is in the window is the element at its own centre (`elementFromPoint`). Today nothing finds a menu entry **covered** by something that is not a control, and the Tab walk skips the cover test for header links, which are raised. Not in the table of spec 5 (SPEC-ISSUE 1)                                                                                                                                           |
| R5  | `turns` on a frame page: after each turn exactly one visible navigation "Розділи порталу" and one language switch in the accessibility tree; typed values, chosen file and elements as before (the present check)                                                                                                                                                                                                                                                    |
| R6  | Focus across 1024 px: parameter with the element to focus, the two sizes and where the focus must be after. Cases: "Меню" to first link; menu link to "Меню"; comment field stays; never `body`; menu closed after narrowing                                                                                                                                                                                                                                         |
| R7  | Real keys for a warning over an open menu: press Escape once (the dialog goes, the menu stays open, focus back on the visible element that had it). A key sent by a story does not close a native dialog                                                                                                                                                                                                                                                             |
| R8  | Forced colours: a header wholly left of `main` has a solid right edge                                                                                                                                                                                                                                                                                                                                                                                                |

`TYPED_DATA`: add only the exact 100-character name and city name of the story data.

### 3.2 Stories

All run in `uk` and `en`. Texts come from `@msrp/i18n`. Stories that look at the frame set `header: true` (the walk and the narrow check run only then; the help stories lack it today). Move the harness of `help-pages.stories.tsx` (`Portal`, `visitedBy`, `answer`) into a shared story file for PS.

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Red first                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| S1  | EX, CT, PA, PL: column 248 px with a right edge, order mark, language, links, person at the lower end; no button, nothing above `main`, `main` 28 px to the right; pictures `aria-hidden`; no city for PL; no "Sign out"; long page scrolled to its end, column top stays 0. 1280 x 800 and 1024 x 768                                                                                                                                                                      | Old header above the content                                         |
| S2  | EX, PL at 360 x 640 (at most 2 rows, 115 px), 320 x 640 (3 rows, 170 px), 1023 x 768: parts, no visible link or name, each control at least 44 px, header not `sticky` or `fixed`                                                                                                                                                                                                                                                                                           | PL header is 245 px on old code                                      |
| S3  | PA at 360 x 640: every run of AC-03, with `aria-expanded`, focus and address. Both "Complaints" cases (unfiltered unchanged; `?status=RESOLVED` dropped). Also Escape with the focus in the page leaves it open; a link starts the page at its top; Back and Forward with `router.navigate`                                                                                                                                                                                 | No button on old code                                                |
| S4  | Exact links per role at 1280 and in the open menu; current link 700 and `--accent-soft`; complaint and article mark none; every typed address of AC-04: "Розділ недоступний", menu, no mark, and no request for that section's list                                                                                                                                                                                                                                         | Current mark: remove `end` or mark a parent once                     |
| S5  | Checking, failed, nobody: no navigation, no button, no name (at 360 and 1280). `/no-such-page`: no navigation and **no `/staff/me` request**. Second tab: post `signed-out`, then `signed-in` with EX while PA's menu is open: sign-in without menu; only EX's name and links, menu closed; no PA name anywhere                                                                                                                                                             | Seed: keep the menu state across the change of person                |
| S6  | EX with three units, one inactive, name of 100 without spaces, 360 and 1280: one `box` block holds all facts, inactive said in words, "Sign out" outside and below; success goes to sign-in; failure keeps the page. "My profile" first after sign-in stays with the `sign-in` journey                                                                                                                                                                                      | No block                                                             |
| S7  | PL: same slugs in the same order as today (the existing lists stay), lines at least 44 px; found number and "nothing found" in `status`, address `/help`; column at most 672 px with a `box`; "All help articles" above, related at the end; wide table and command scroll in their frame by keyboard, page does not; unknown article                                                                                                                                       | No column, no block                                                  |
| S8  | At 360, open and close the menu: rejection comment (PA) and closing comment with chosen photo (EX) unchanged, same elements. Through the menu to "Help" and back: what is kept today is kept (`complaint-drafts`, `complaint-close`). Staff window: a menu link's centre hits the dialog; Back then **Forward** keeps the choice. Portal page story files get `windows: [[1024, 768]]` (lists, complaint, moderation, requests, staff), because today nothing looks at 1024 | Seed: key the content on the menu state                              |
| S9  | PA, 1280 x 800 and 360 x 640, menu closed and open: Tab order as seen; closed links not visible to the walk; button named, `aria-expanded`; navigation name; heading focus after a chosen page (needs the `userActivation` stand-in of `RelatedAndBack`), "Меню" after closing; warning over the open menu has the focus, "Stay signed in" returns it (R7 for Escape)                                                                                                       | Seed: menu closes on the warning's Escape                            |
| S10 | PA, name of 100, at 1280 x 400, 1280 x 480, 360 x 400, 320 x 256: walk reaches all seven links and the name link with whole frames; page scrolls to its end; the column scrolls by itself and the **person block can be brought into view** (not focusable, so the walk does not see it). Turns 1280, 1023, 1024, 360 with R5 and R6                                                                                                                                        | Column without its own scroll                                        |
| S11 | Menu (side, open), "My profile", help list and article, "not available", "not found" with `windows` 320 x 800, 768 x 900, 1023 x 768, 1024 x 768, 640 x 400 (stands for 200%); name and city of 100; spacing; `forced: true`. Include a name of 100 **with** spaces                                                                                                                                                                                                         | One element wider than the column; fixed height with hidden overflow |

### 3.3 Seeded faults for the extended checks (AC-NFR-03)

One at a time, on FS or PS, in a copy. Each must fail with the message named; the record goes to the pipeline report.

| #   | Fault                                                        | Must be caught by                                                                  |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| F1  | CSS `order` moves one link up in the open phone menu         | "the focus jumps back" (rule unchanged above the content)                          |
| F2  | The same in the side column                                  | "jumps back": the new allowance does not swallow it                                |
| F3  | Column put to the right of the content                       | "jumps back": the allowance is for a left header only                              |
| F4  | At 1280 x 400, one link reordered inside the scrolled column | "jumps back". Also record that the sound column fails **without** R2's scroll part |
| F5  | A wide `::after` on `header`                                 | "HEADER is wider than its place"                                                   |
| F6  | A wide `::after` on `nav`                                    | runner "wider than nav"                                                            |
| F7  | A menu link's row with fixed height and hidden overflow      | "higher than its place"                                                            |
| F8  | A control of `main` pulled over a menu link                  | "overlap"                                                                          |
| F9  | A painted plain block over a menu link                       | R4                                                                                 |
| F10 | Side padding of the scrolling column removed                 | "cuts off its frame"                                                               |
| F11 | Column without its own scroll, 1280 x 400                    | "frame is not wholly in the window"                                                |
| F12 | "Меню" does nothing in an open-menu story                    | R1                                                                                 |
| F13 | Width listener removed                                       | R6: focus on `body`                                                                |
| F14 | Content keyed on the width at 1024                           | "made anew"                                                                        |
| F15 | Both sets of links shown after widening                      | R5                                                                                 |
| F16 | Escape handled on `window`, so it also closes the menu       | R7                                                                                 |
| F17 | Right edge of the column removed                             | R8                                                                                 |

### 3.4 Static and one-off

| ID  | Check                                                                                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | `tokens.spec.ts`: add only missing pairs of the column (text, current link, edge 3:1)                                                                                                                                                                                                                       |
| U2  | `git diff 9b57cd7 -- services packages/contracts apps/admin-panel apps/citizen-web` empty; `access.ts`, `session.ts`, `work.tsx`, `useHeadingFocus`, `Protected` and `NotFoundPage` unchanged (else reconsider the security pass); `packages/i18n` adds one key in `uk` and `en`; no new runtime dependency |
| M1  | Gzip sum of all `.js` and `.css` of each application, both built with `tests/human/src/build-app.mjs`: portal growth at most 10 kB; admin and residents reported; no new `url(`, `@import` or `src` of another origin                                                                                       |
| M2  | Requests recorded on the changed pages, old and new: no new origin                                                                                                                                                                                                                                          |
| B1  | Old against new Storybook, not committed (section 4)                                                                                                                                                                                                                                                        |

## 4. Old against new (B1)

Story ids from both `index.json`: none removed or renamed. `ariaSnapshot()` in `uk` and `en`, pictures at 360, 1024 and 1280. Run with nothing else heavy on the laptop; repeat a differing story once before reading it.

**Must be identical, whole page:** every residents' and admin panel story (help in the panel included, as `ArticleView` and `HelpSearch` are shared); existing `packages/ui` stories; portal sign-in, request access, two-factor, password pages; guest's article; loading, session error, unknown address. A build against itself gives 0.

**Must be identical inside `main`** (compare the `main` element, not the page): lists, unrouted, moderation, complaint, access requests, staff. Aria snapshot equal at all widths; picture equal at 360. At 1024 and 1280 only position and width may differ (the column takes space); read each such difference, a layout break is a defect. Open windows: identical. Map pictures are compared by eye.

**May differ:** the frame or header of signed-in portal pages; "My profile"; help list, article, article not found, the public article for a signed-in person; "section not available"; `header.stories`.

## 5. Changes to present stories, helpers and journeys

| What                       | Change                                                                                                                     | Why                                                                                                                                                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `header.stories.tsx`       | `PortalPage` gets `me` instead of `role`; "no `svg` in a link" becomes "one `aria-hidden` `svg`"; phone cases press "Меню" | New input (spec 5), pictures, D-02. Link lists, current mark colours and "no Sign out" stay                                                                                                                                                                                    |
| `help-pages.stories.tsx`   | Harness moved out; `header: true`, `windows`, new layout checks                                                            | No present expectation changes                                                                                                                                                                                                                                                 |
| `screens/home.stories.tsx` | Added checks only                                                                                                          |                                                                                                                                                                                                                                                                                |
| `story-kit.tsx`            | Long name, long city, three-unit person                                                                                    | New data                                                                                                                                                                                                                                                                       |
| Portal page story files    | `windows: [[1024, 768]]`                                                                                                   | S8                                                                                                                                                                                                                                                                             |
| Journeys                   | **None change**                                                                                                            | Read from the code: none follows a portal menu link in a narrow window. `resolve-complaint` is on a phone but goes by address and "Back to the list"; `reopen-journey` opens the portal by address on a computer. The banner link in `submit-complaint` is the residents' site |

The person's name, role and city now stand on every signed-in page. If a present query then finds two elements, it may only be narrowed to `main`, with the same expected result; list each in the report. If a journey is found to follow a menu link in a narrow window, it presses "Меню" first; nothing else in it changes.

## 6. E2E budget

**0 new journeys, 0 changed.** Stories with the real routes prove the menu; no rule crosses services. No `playwright-test-planner` or generator work. Run locally in Chromium and WebKit: affected `sign-in`, `resolve-complaint`, `reopen-journey`; all of them at the gate (`pnpm test:webkit` takes no arguments and always runs all).

## 7. Regression scope

- All stories of the three applications in both languages: the runner, `AppHeader`, `PageLayout`, shared CSS and icons are shared.
- Named: every `Portal/*` and `Staff/*` file; `header`, `help`, `controls`, `components`, `forms`; panel help and header stories; residents' header stories.
- Unit: `access.spec.ts`, `session.spec.ts`, `tokens.spec.ts`, `run-result.spec.mjs`, the `i18n` tests.
- Journeys: section 6.

## 8. Data, environment and testers

Story data: the four roles, name and city of 100 characters (with and without spaces), EX with three units (one inactive), a long page, typed comments, a generated photo, a session with a warning due. Testers and journeys: local stack with the test city (`pnpm infra:up`, `db:migrate`, `db:seed`), accounts from the API test fixtures, no `try:system` at the same time. No real personal data, flags or new stubs.

Testers do not rerun stories or journeys and do not read each other's reports.

| Who                          | Charter                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tester-a`                   | AC-01 to AC-07 by role, `uk` and `en`, 360 and 1280: links, current page, typed addresses, profile, help search and articles. Sign out in a second tab and sign in as another role: any earlier name or link left?                                                                                                               |
| `tester-b`                   | AC-08: unfinished work (typed comment, chosen photo, open review, staff window) through the menu, "Help", resizing across 1024 px, the browser's real Back and Forward: anything lost or asked? Usual actions per role at 1024. Residents' and admin headers against `9b57cd7`. A video playing while the window crosses 1024 px |
| `nfr-tester` (accessibility) | AC-NFR-01, -02, -04: keyboard only, both menus, warning over the open menu, low windows, 200% zoom, 320 px, text spacing, 24 px default font, forced colours dark and light; long complaint with map beside the column: trapped scrolling, covered content, focus on `body`                                                      |

## 9. Gate

No CI: every run is local on one laptop, one at a time.

**During the build, affected only:** `pnpm --filter @msrp/ui test:unit`, `pnpm --filter service-portal test:unit`, type check of touched packages, `pnpm --filter @msrp/ui build:storybook`, then `node packages/ui/.storybook/run-tests.mjs <story file>` for the touched files. After a change to the runner, `app-header`, `page`, `icon` or a shared CSS module: all stories.

**Before acceptance**, one full run on the frozen tree: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`, `pnpm test:storybook`, U2, M1, M2, B1, `pnpm test:e2e`, `pnpm test:webkit`. The faults of 3.3 are on record from the final runner code; if the runner changed afterwards, seed again those it touched.

After any fix, repeat the full set on the final tree before the last human check. The record says what ran and its exit status. Contract, API, integration and database tests are not run: U2 shows no change behind them.

## 10. SPEC-ISSUES and gaps

1. **SPEC-ISSUE (spec 5, AC-NFR-03).** "A menu entry covered" cannot be proven with the listed extensions when the cover is not a control. R4 adds the check; the table of spec 5 should name it.
2. **SPEC-ISSUE (spec 5).** "Stories and journeys change for D-02 and the pictures only" is too narrow: `header.stories` also changes its input (`me`), and queries may need narrowing to `main`. No expected result changes.
3. **AC-NFR-02 and -01, focus across 1024 px and after Escape:** proven by the runner in Chromium only. WebKit handles a focused element that becomes hidden differently, and no journey resizes. Accept, or ask for one extra run of FS and PS with `--browsers webkit` (not tried, not in the gate).
4. "Read as opened or closed" and "not read" are proven as names, states and the accessibility tree only, not speech. 640 x 400 stands for 200% zoom; emulated forced colours for a real theme. Real Safari, a real phone and a screen reader: 9e.
5. "The browser asks nothing" and the real Back and Forward are proven by `tester-b`; stories use the memory router.
6. A difference found by B1 outside section 4 is a defect. Appearance has no permanent guard until 9f.
7. New checks at 1024 px may find faults that already exist inside pages of 10c-2 to 10c-5. A fault caused by the narrower column is fixed here; an older one goes to the backlog, never an opt-out.

## Counts

- Criteria: 12 (13 rows, AC-08 split). Rows by layer: integration 12, acceptance-only 1, unit 0, contract 0, api 0, e2e 0.
- Acceptance check: `ui` 11 rows, `automated` 2 rows (AC-08b, AC-NFR-03).
- E2E budget: 0 new journeys, 0 changed.
