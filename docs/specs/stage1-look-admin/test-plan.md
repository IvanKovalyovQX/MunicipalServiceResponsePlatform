# Test plan: stage1-look-admin (slice 10d-1)

Inputs: `spec.md`, `acceptance-criteria.md` (a proposal, not locked), `risk.md`, `docs/app-core/TESTING.md`, the present stories and runner checks, the test plans of 10c-2 to 10c-4. Baseline: the commit from which the building starts, with 10c-2 accepted (D-09), "the base". Nothing was started or run; what is said about today's code is read from the working tree. Section 10 lists what should be settled before approval.

## 1. Layer map

`integration` is a Storybook story played by the test runner with the checks of `packages/ui/.storybook`. `ui` is the black-box tester, `automated` means a passing check is the evidence.

Stories (`apps/admin-panel/src`):

- **CT** `city-tabs.stories.tsx`: new. The real pages (`panelRoutes`, `createMemoryRouter` as in `help-pages.stories`, answers of `answerAs`).
- **CS** `cities`, **SE** `settings`, **RT** `routing`, **HP** `help-pages`, **SI** `sign-in` stories: existing, extended.

"Red first": **old** fails on the unchanged base; **fault** passes there and is shown failing with the planted fault.

| AC-ID      | Behaviour (short)          | Layer           | Why this layer                           | Test location and name (planned)                                                 | Planted fault that must make it fail                            | Red first                   | Acceptance check |
| ---------- | -------------------------- | --------------- | ---------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------- | ---------------- |
| AC-01      | Tabs on a computer         | integration     | Place, weight, line need layout          | S1: CT `Tabs1280`, `Tabs1024`                                                    | `end` removed from `NavLink` (two tabs current)                 | old                         | ui               |
| AC-02      | Tabs on a phone            | integration     | Wrapping and heights are measured        | S2: CT `Tabs360`, `Tabs1023`                                                     | `flex-wrap: nowrap` with `white-space: nowrap` on the tabs      | old (44 px of "All cities") | ui               |
| AC-03      | Cities                     | integration     | Block, order and states from faked data  | S3: CS `Several`, `None`, `Failed`, `Loading`                                    | `Block` put around the whole `Loaded`                           | old                         | ui               |
| AC-04      | Settings in blocks         | integration     | Widths; requests read from the fake      | S4: SE `Shown`, `Saved`, `WrongValues`, `NotSaved`                               | Width rule of the number field removed                          | old                         | ui               |
| AC-05      | Marks on "Routes"          | integration     | Computed colours, roles, rows            | S5: RT `List`, `Filtered`, `Saved`                                               | "Hidden district" given the `rejected` tone                     | old                         | ui               |
| AC-06      | Help pages                 | integration     | Width of the column and blocks           | S6: HP new `HelpList`, `HelpArticle`, `HelpMissing`                              | `framed` left out of `ArticleView`                              | old                         | ui               |
| AC-07      | States and the rest        | integration     | Faked states are only reachable here     | S7: existing stories unchanged; `card: false` on loading and unknown address; M2 | `card` given to `NotFoundRoute`                                 | fault                       | ui               |
| AC-NFR-01  | Keyboard and screen reader | integration     | Real Tab walk, axe, roles                | S8: `header: true` on CT, CS, SE, RT, HP                                         | `role="tablist"`/`tab` on the tabs; icon of a mark given a name | fault                       | ui               |
| AC-NFR-02  | Widths, long text, colours | integration     | Only the runner changes size and colours | S9: CT `LongNames`; SE `AcrossWidths`; RT `LongTexts`; CS `LongNames`; runner T1 | Inactive tab line hidden by `transparent`; form keyed by width  | fault                       | ui               |
| AC-NFR-03a | Checks pass and can fail   | integration     | The checks themselves                    | All stories, WebKit run, journeys, faults of 3.3                                 | The three of the criterion (3.3)                                | fault                       | automated        |
| AC-NFR-03b | Weight, origin, other apps | acceptance-only | One-off measurement against the base     | M1, M2 (section 6)                                                               | None: a comparison                                              | no                          | automated        |

AC-NFR-03 is split because it holds two behaviours. Placement: no new unit, contract, API or E2E test, because no rule, service, contract, permission, request or text changes. Colour pairs stay held by `packages/ui/src/tokens.spec.ts` (unchanged).

## 2. Order of work

Red first: write the check, see it fail on the base or with the planted fault, record it in the pipeline log. A check not seen red is reported as such.

| Step | What                                                                                                                                            |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Record the base. Check that the runner extensions of 10c-3 and 10c-4 are in it (3.2). Build the base in a `git worktree` outside the repository |
| 1    | `header: true`, `forced: true` on the panel stories of section 1, and T1. All stories on unchanged code: green, or report                       |
| 2    | `packages/ui` variants with their stories; tabs (S1, S2); cities and settings (S3, S4); routes (S5); help (S6)                                  |
| 3    | S7 to S9, seeded faults (3.3), gate (section 9), testers                                                                                        |

## 3. Checks

### 3.1 Stories

All run in `uk` and `en`; texts come from `@msrp/i18n`. Long stories set `header: true`, `forced: true`, `axeAt: [1024]` and `windows` 360 x 640, 768, 1023, 1024, 1280 x 800, 640 x 400 (200% of 1280), 360 x 400. 320 px comes with `header`, 360 and 1280 px and larger text spacing with the runner. A width that a play measures is set with `windowSize`.

- **S1:** at each size, from "Categories": press each of the five tabs. Address, heading "page: city" with the focus (not for the tab already open, see 10.1), `document.title`; the five links in order in one `nav` named by the city, all with the same `top`; only the current one has `aria-current="page"`, bold, a 3 px accent line under it; no `tablist`; one `router.navigate(-1)` returns with the right current tab; "All cities" stands above and opens the cities; no `aside` and no second navigation beyond the header's. In `Tabs1280` also: type a settings value, press the present tab, the value stays. `main` at most 960 px in a 1920 window.
- **S2:** at 360 and 1023: all five inside the window, at 360 on more than one line, each link and "All cities" at least 44 px high (the runner does not measure links); press each. "All cities" 44 px also in `UnknownCity` of SE.
- **S3:** `Several`: one `section` with a solid edge holds the navigation, a line between the two links, both at least 44 px, order kept (present assertion). `None`, `Failed`, `Loading`: no `section`. At 360 and 1280.
- **S4:** `Shown`: three blocks, one `fieldset` each, exactly three groups (present assertion), one "Save" after the last block, every textbox at most 192 px at 1280 and 360, hints not limited to it. `Saved`, `WrongValues`, `NotSaved`: expected behaviour unedited. `NotSaved` adds: the focused "Save" and the alert do not overlap.
- **S5:** `List`: the present exact row texts stay (they prove the words only, in the same rows). Add: each mark is a badge with an `aria-hidden` svg of the icon of spec 4.5, "Missing route" in the colours of `--rejected-ink`/`--rejected-bg`, the three others of `--ink-soft`/`--ground`; each `article` has a 14 px radius and a solid edge. "Change" names are asserted already.
- **S6:** `HelpList` (1920): `main` at most 672 px, the list in a block, ten links in order. `HelpArticle` (`/help/settings`, 1920): 672 px, text in a block, table inside its scroll frame. `HelpMissing`: 672 px. Present stories stay for search, related and "All help articles".
- **S7:** `card: false` on SE `Loading`, HP `WhileChecking` and `PageNotFound` (the runner then fails on any edge of `main`). All other present stories play unedited. `UnknownCity` and SI `NoAccess` are unchanged.
- **S8:** CT and the long stories give the Tab walk, focus order, focus frame and axe; CT asserts no `tab` role; `Shown` asserts the three names and notes (present).
- **S9:** names of 80 characters without spaces (city, category, district, department). `AcrossWidths`: half-type "Resolution time"; `turns` `[360,640]`, `[1280,800]`; `across` with the focus on that field 1280 to 360 to 1280.

### 3.2 Runner

Reused, planned by earlier slices and expected in the base: cover check for every `main` button (10c-3 R10) and for `main article` buttons (10c-4 R1), which takes "Change" and "Save"; drawn edge of `main [class*="_cards_"] > li > article` in forced colours (10c-4 R2), which takes the route blocks if they stay in the `cards` list. Present checks take blocks (`_box_`), badges (`_badge_`), the bold current link, widths, spacing and axe. If an extension is missing from the base, add it here as written there.

| ID  | Runner change (extend only; no story opts out)                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | `forcedProblems`: the line check of `[role="tab"]` also takes the link tabs (a data attribute named by the developer on their `nav`): the line under the link with `aria-current` is not `Canvas`, under every other one it is `Canvas` or absent |

WebKit, against the built Storybook: `pnpm --filter @msrp/ui build:storybook && pnpm --filter @msrp/ui exec node .storybook/run-tests.mjs admin-panel --browsers webkit`. The command was not run for this plan; check that it plays every panel story. WebKit skips forced colours.

### 3.3 Faults to seed (in a copy, one at a time, each must make a check fail)

The faults of section 1, and:

| Fault                                                                  | Must be caught by                     |
| ---------------------------------------------------------------------- | ------------------------------------- |
| AC-NFR-03: tabs that do not wrap at 360 px                             | `squeezed`, S2                        |
| AC-NFR-03: badge text of too low contrast                              | axe                                   |
| AC-NFR-03: `scroll-margin-top` removed, the message covers the field   | SE `NotSaved` (shift-Tab assertions)  |
| A block or wrapper around the whole form, the message no longer sticks | SE `NotSaved` (message in the window) |
| A see-through element over "Change" or "Save"                          | cover check of 3.2                    |
| Block edge removed (`border: 0`)                                       | `forcedProblems`, S3 to S5            |

## 4. Existing stories and journeys that change

No expected behaviour changes. `cities`, `settings`, `routing`, `help-pages`: parameters, the assertions of section 3 and new stories; `badge.stories` and the story of `LinkList` gain the new variants; `story-kit.tsx` new long data only. `categories`, `departments`, `reasons`, `header`, `sign-in` and the dialog stories: unedited. **Journeys: no change** (`admin-categories` follows "All cities" and the city by name). A change needed beyond this is reported, not made silently.

## 5. E2E budget

**None new, none changed.** One application with faked answers proves every criterion; `admin-categories` covers the real panel wiring. `playwright-test-planner` and `-generator` get nothing.

## 6. Comparison with the base

One-off, by script in a scratch folder, `uk` and `en`, 360 x 640 and 1280 x 800.

- **M1 weight:** gzip of the panel's built JS plus CSS, new minus base, at most 10 kB; no dependency change; no new address of another site in `dist`.
- **M2 nothing else:** portal and residents' stories, sign-in, header and dialog stories identical as pixels and visible text; categories, departments and reasons identical below the tabs. `git diff --stat` shows nothing under `services/`, `packages/contracts`, `packages/i18n`, `docs/help`, `apps/citizen-web`, `apps/service-portal`.

## 7. Test data and environment

- Stories: `story-kit.tsx` of the panel; 80-character values. No clock, stub or feature flag.
- Testers, local stack only: PL and PA of "Тестове місто"; categories, departments and routes of their own with a run marker, deleted afterwards, covering the four marks. City settings are shared: note the values before and restore them. "No published cities" and a stopped service are not produced on a shared stack: block the request in the tester's own browser.

## 8. Testers

They run no suites and do not read each other's reports.

| Who                        | Criteria and charter                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| tester-a                   | AC-01, AC-02, AC-03, AC-06, AC-07. Charters 3 and 5 of `risk.md`                                    |
| tester-b                   | AC-04, AC-05. Charters 1 and 2: two windows, lost connection, double press, half-typed values       |
| nfr-tester (accessibility) | AC-NFR-01, AC-NFR-02: keyboard, 320 px, 200% zoom, text spacing, forced colours, turning. Charter 4 |

## 9. Regression scope and gate

Rerun: all stories of the three applications (shared parts and runner change), unit tests of `admin-panel`, `ui`, `i18n`, `scripts/*.spec.mjs`, both journey sets. API and contract tests only if `services/` or `packages/contracts` appear in the diff, which this slice must not.

All runs are local, there is no CI, and not while a tester uses the stack: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`; then `pnpm test:storybook` and the WebKit run; then `pnpm test:e2e` and `pnpm test:webkit`, one at a time and alone; then M1, M2 and the seeded faults in a copy. Passed means every run green with its exit status seen, no retry, every fault caught, what was not run listed.

**Gaps (no automated proof):**

- A real screen reader: a person in 9e-2 (AC-NFR-01).
- Real Safari and a real phone.
- Forced colours outside Chromium.
- Whether it looks good: the human.

## 10. SPEC-ISSUES and gaps to settle before approval

1. **AC-01, "each press opens ... focus on the heading".** A press on the tab of the open page changes no address, and today the focus stays on the link. Proposed: "each press of another tab opens ...; a press on the current tab changes nothing".
2. **AC-04, "does not cover the focused button"** is narrower than spec 4.4. Proposed: "the focused field or button".
3. **`risk.md` gaps.** Covered: G-4 (with 10.2), G-6, G-8, G-9, G-10. G-1: the warning is out (spec 2); "the present tab keeps the typed values" is in no criterion. G-2, G-3, G-5 and G-7 are covered in part. Each missing part needs wording in the criteria or a line "not in this slice". The checks, if added, need no new layer: G-1, G-2 in CT; G-3 by the present `ChangedMeanwhile`, `Saving` (SE) and `Gone`, `Saving` (RT); G-5 by T1; G-7 by the present stories.

## 11. Counts

Layer map rows: 11 for 10 criteria. `integration` 10, `acceptance-only` 1; `unit`, `contract`, `api`, `e2e` 0. Criteria: **9 `ui`** (AC-01 to AC-07, AC-NFR-01, AC-NFR-02), **1 `automated`** (AC-NFR-03). E2E budget: 0.

**Settled before the approval (2026-12-30):** the proposed wordings for the gaps and SPEC-ISSUEs are in the locked criteria.
