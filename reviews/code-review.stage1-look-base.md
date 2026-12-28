# Code review: stage1-look-base (slice 10a), round 1

**Verdict: CHANGES REQUIRED.** Blockers 0, majors 1, minors 5.

I found no defect in the product code. The one major is a missing check: a P1 border that nothing guards.

## Scope

Working tree against `bc5cff7`: `packages/ui`, `packages/i18n`, `apps/*`, `tests/e2e/src/map-object.spec.ts`, `scripts/look-colours.spec.mjs`, `docs/app-core/SLICES.md`. Not opened: `docs/specs/stage1-human-check`, `reviews/human-check.*`, `reviews/acceptance-state`.

## Major

### CR-1 The border of the language switch has no check that can fail
- **Where:** `packages/ui/src/ui.module.css:109`; the gap is in `packages/ui/src/controls.stories.tsx:164-209`.
- **Criterion:** AC-NFR-01 (P1) names this border and asks for 3:1. The test plan (section 9, item 3) says to check it with the other borders, and AC-NFR-01 is the one criterion marked `automated` only.
- **Change that no test would notice:** `border: 1px solid var(--field)` back to `var(--line)`, the value before this slice. That is 1.29:1 on white.
  - `tokens.spec.ts` compares token values. It does not know which token the switch uses.
  - `controls.stories.tsx` asserts edge colours only for buttons, the email field and the password field.
  - The three `header.stories.tsx` check that the group is visible, not its border.
  - R6 runs in forced colours, where the system replaces the border colour. axe does not measure borders.
- **Confidence:** high, by reading every assertion on a border colour. I did not make the change, because sources may not be edited.
- **Suggested change:** in `AllParts`, assert that the `borderTopColor` of both language buttons is `rgb(111, 131, 138)`. See it red once with `--line`.

## Minor (do not affect the verdict)

- **CR-2** `packages/ui/.storybook/look-checks.ts:193`. R4 checks the order and frame of the stops it reaches, but not that it reached every control. `tabIndex={-1}` on one header link would stay green. Compare the stops with the visible links, buttons and fields.
- **CR-3** `packages/ui/.storybook/look-checks.ts:359`. `checkNarrow` leaves the window at 320 px. In the Ukrainian run, later stories of a file with `card` or `header` are therefore played at 320 px, and in the English run at the default width. `BothGroups` (`object-complaints.stories.tsx:105`) checks a layout that depends on width and sets no `windowSize`, which the plan requires. It is safe today only because no story before it in the file is narrow. Restore 1280 px at the end and set `windowSize` there.
- **CR-4** `apps/admin-panel/src/pages.tsx:52` and `:176`, `apps/service-portal/src/staff-pages.tsx:61` and `:219`. The plan (R3) asks for `card: false` on loading and unknown-address pages. The panel's `PageNotFound` story does not have it, I found no story of the portal's unknown-address page, and `AccountLoading` of the residents draws a copy (`Waiting`) and not the real page. `card` added to one of these pages would not be noticed. The code is correct now.
- **CR-5** `packages/ui/.storybook/look-checks.ts:47`, `packages/ui/src/form.module.css:329`. R1 exempts every `dt`, and the terms in `Details` are 15 px. AC-01 allows less than 16 px only for hints, notes and status words. Whether a term is a note is not written down. This is a question for the human, not a proven failure.
- **CR-6** `packages/ui/.storybook/look-checks.ts:226`. R5 looks for content that is too wide and for controls that overlap. Text cut off or spilling out vertically with larger text spacing is not detected, for example after `height: 44px` on `.button`. The code uses `min-height`, so nothing is wrong now.

## Changed existing tests

| Change | Judgement |
| --- | --- |
| `map-object.spec.ts:166-172` | Justified, not weaker. The map's selection colour `#17303a` was also the old text colour, and `highlighted` reads pixels of a screenshot, so it could find the text of the window. The window name is now checked, then the outline after closing. New text `#11252c` is outside the helper's tolerance. |
| Flag in `complaints.stories.tsx:68` | Justified, stronger. It names the priority mark; the first `svg` is now the status icon. |
| Wait after a language change, `test-runner.ts` | Justified. It waits one frame and hides no wrong text; the text checks are unchanged. |
| `data-helper` | Justified. All uses are controls that stories add for themselves. `SwitchLanguage` is imported only by two story files. It exempts them from R1, R2 only. |

No assertion was removed, and no skip or retry was added.

## Criteria and tests

| AC | Planned layer | Test found | Can it fail? |
| --- | --- | --- | --- |
| AC-01 P2 | integration | R1 `look-checks.ts:22` | yes; see CR-5 |
| AC-02 P2 | integration | R1, R2, hover `:328`, `controls.stories.tsx:164,212` | yes |
| AC-03 P1 | integration | `badge.stories.tsx:21`, `complaint-card.stories.tsx:94`, `complaints.stories.tsx:68` | yes |
| AC-04 P1 | integration | `header.stories.tsx` in three applications, R4, R5 | yes |
| AC-05 P2 | integration | R3 `:66` with `card: true` on the story files | yes; `false` side see CR-4 |
| AC-06 P2 | integration | `sign-in.stories.tsx:51,64,87,103` | yes |
| AC-07 P1 | per plan | U2 `look-colours.spec.mjs`, existing stories and journeys, B1 (log) | yes |
| AC-NFR-01 P1 | unit | `tokens.spec.ts:51,54`, axe in the runner | **no for the language switch (CR-1)** |
| AC-NFR-02 P1 | integration | R4 `:177`, names and `aria-hidden` in stories | yes; see CR-2. Screen reader: by hand |
| AC-NFR-03 P1 | integration | runner overflow checks, R5 `:226` | yes; see CR-6 |
| AC-NFR-04 P2 | integration | R6 `:283` | yes |
| AC-NFR-05 P2 | acceptance-only | M1 (log); no `package.json` or lock file change, no `@import` or `url(` in the CSS | not repeated |

The 0 new journeys agree with the budget. Field types, `autocomplete`, the Google path and return links are unchanged.

## Checks I ran

| Check | Result |
| --- | --- |
| `guard.mjs verify stage1-look-base` | exit 0, criteria intact |
| `tsc -p . --noEmit` in `packages/ui` and the three applications | exit 0 each |
| eslint on the changed and new code files | exit 0 |
| prettier on the changed and new files | all formatted |
| `vitest run src` in `packages/ui` | 198 of 198 |
| `node --test scripts/look-colours.spec.mjs` | 2 of 2 |
| Stories in Chromium, 18 files | 181 of 181 in `uk` and in `en` |
| Stories in WebKit: controls, badge, headers, sign-in | 58 of 58 in `uk` and in `en` |

The stories ran against the existing `storybook-static`; no source in `packages/ui`, `packages/i18n` or `apps/*/src` is newer than it.

**Not run:** all 632 stories, the journeys, unit tests of the applications, the builds for M1, B1, and the red runs. For these I rely on the pipeline log. Safari, VoiceOver, Windows contrast themes and real zoom are for a person after 10d.

# Round 2

**Verdict: PASS.** Open blockers 0, open majors 0. The minors CR-2 to CR-6 stay in `reviews/backlog.stage1-look-base.md`.

Scope: CR-1 and the lines of its fix, `packages/ui/src/controls.stories.tsx:189-195`.

## CR-1: FIXED

`AllParts` now finds the group by its name, requires exactly two buttons in it, and compares the `borderTopColor` of each with `rgb(111, 131, 138)`, which is `--field`. This is the change I asked for.

- **It can fail.** With `--line` (`#dde4e1`) the computed colour is `rgb(221, 228, 225)`, so the exact comparison fails. A missing button fails the count.
- AC-NFR-01 in the table above: now "yes" for the language switch, `controls.stories.tsx:194`.
- No existing assertion in the story was removed or weakened. No new finding in the fix.

`ui.module.css` was also saved after round 1, one second before the build. Line 109 is `var(--field)` in the source and in the built CSS, so the old colour is not left behind. I have no copy of the round 1 file to compare the rest with.

## Checks I ran in round 2

| Check | Result |
| --- | --- |
| `run-tests.mjs controls`, Chromium | exit 0, 2 of 2 in `uk` and in `en` |
| `run-tests.mjs controls --browsers webkit` | exit 0, 2 of 2 in `uk` and in `en` |
| The built story contains the new check; the build is newer than both files | yes |
| `tsc -p . --noEmit` in `packages/ui`; eslint and prettier on the story | exit 0 each |
| `guard.mjs verify stage1-look-base` | exit 0, criteria intact |

**Not run:** the red run with `--line`. It is reported by the developer; I confirm by reading that the check must fail. Other stories and the journeys were not repeated.
