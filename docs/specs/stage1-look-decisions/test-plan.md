# Test plan: stage1-look-decisions (slice 10c-4)

Inputs: `spec.md`, `acceptance-criteria.md` (a proposal, not locked), `risk.md`, `docs/app-core/TESTING.md`, the present stories and runner checks. Baseline: the commit that ends 10c-3 ("the base"). Nothing was started or run; what is said about today's code is read from the working tree, which does not have 10c-3 yet. Section 10 lists what should be settled before approval.

## 1. Layer map

`integration` is a Storybook story played by the test runner with the checks of `packages/ui/.storybook`. `ui` is the black-box tester, `automated` means a passing check is the evidence.

Stories (portal, `apps/service-portal/src`):

- **RQ** `screens/requests.stories.tsx`, **ST** `screens/staff.stories.tsx`: existing, extended.
- **DF** `moderation/decision-form.stories.tsx`: existing, behaviour.
- **DK** `moderation/decision-look.stories.tsx`: new, because DF already has about 490 lines.

"Red first": **old** fails on the unchanged base; **fault** passes there and is shown failing with the planted fault.

| AC-ID      | Behaviour (short)             | Layer           | Why this layer                              | Test location and name (planned)                                                                           | Planted fault that must make it fail                                          | Red first     | Acceptance check |
| ---------- | ----------------------------- | --------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------- | ---------------- |
| AC-01      | Requests readable             | integration     | Columns and widths need layout              | S1: RQ `Columns`, `Columns360`; existing `List`                                                            | Facts in one column at 1280 (grid rule removed)                               | old           | ui               |
| AC-02      | Deciding a request            | integration     | Form, window, focus, faked answers          | S2: RQ existing behaviour stories (3.2)                                                                    | "Approve" sends `assignmentOf(request)` instead of the changed assignment     | fault         | ui               |
| AC-03      | Staff readable                | integration     | Badge, place, columns, both languages       | S3: ST `List` (extended), `Columns360`                                                                     | Badge moved under the facts and the row "Status" left in                      | old           | ui               |
| AC-04      | Actions on staff              | integration     | Windows, what is sent, focus                | S4: ST `Block`, `Unblock`, `ResetTwoFactor`, `ChangeRole`, `BlockCancelled`, `ActionFailed`; new `Blocked` | "Block" calls `onConfirm` without the window                                  | fault         | ui               |
| AC-05      | Decision block and pictures   | integration     | Measured picture and places                 | S5: DK `Rows`, `Rows360`, `NoPreview`                                                                      | `object-fit: cover` on the picture                                            | old           | ui               |
| AC-06      | Deciding what the public sees | integration     | Port calls and messages with a faked server | S6: DF existing stories; DK `LeftAndBack`; role: `complaint-card.stories` `Reopened`                       | "Show all" also sends; `disabled` of processing not passed to the description | fault         | ui               |
| AC-07      | States and missing data       | integration     | Faked states are only reachable here        | S7: `Loading`, `Empty`, `Unavailable`, `UnitsNotLoaded`, `WithoutLinks`; new ST `UnitsOnCard`              | "(inactive)" dropped on the card                                              | fault         | ui               |
| AC-NFR-01  | Keyboard and screen reader    | integration     | Real Tab walk, axe, roles                   | S8: `header: true` on RQ, ST, DK; assertions of 3.2                                                        | `describedBy` removed from a card button; rows reordered by CSS `order`       | fault         | ui               |
| AC-NFR-02  | Widths, long text, colours    | integration     | Only the runner changes size and colours    | S9: RQ `LongData`, ST `LongData`, DK `LongData`; runner R1, R2; `tokens.spec.ts`                           | 100-character name with `nowrap`; row line removed                            | old and fault | ui               |
| AC-NFR-03a | Checks pass and can fail      | integration     | The checks themselves                       | The faults of 3.3; all stories; journeys                                                                   | 3.3                                                                           | fault         | automated        |
| AC-NFR-03b | Weight, texts, other apps     | acceptance-only | One-off measurement against the base        | M1, M2 (section 6)                                                                                         | One changed `uk` string: M2 must report it                                    | no            | automated        |

AC-NFR-03 is split because it holds two behaviours.

Placement: no new unit, contract, API or E2E test, because no rule, service, contract, permission or data changes. Who may decide, approve or block stays proven by the existing API tests.

## 2. Order of work

Red first: write the check, see it fail on the base or with the planted fault, record it in the pipeline log. A check not seen red is reported as such.

| Step | What                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------- |
| 0    | After 10c-3 is committed: Storybook and applications built from a `git worktree` of the base outside the repo |
| 1    | `header: true` and `forced: true` on RQ, ST, DK; R1. All stories on unchanged code: green, or report          |
| 2    | "Staff" and "Access requests": S3, S1, `LongData`, R2 for cards                                               |
| 3    | Decision block: S5, DK `LongData`, R2 for rows                                                                |
| 4    | Extended behaviour stories, journeys, planted faults, gate (section 9), testers                               |

## 3. Checks

### 3.1 Unit

None new. `packages/ui/src/tokens.spec.ts` already holds 4.5:1 for text and 3:1 for button and field edges and the focus colour; it must stay green and unchanged.

### 3.2 Stories

All run in `uk` and `en`; texts come from `@msrp/i18n`. RQ, ST and DK set `header: true` (without it there is no Tab walk and no 320 px check), `forced: true` and `windows`: `[768,800]`, `[1023,800]`, `[1024,768]`, `[1920,1080]`, `[640,400]` (200% of 1280), `[1280,400]`, `[360,400]`. 320 comes with `header`, 360 and 1280 with the runner. Emails in stories stay at `example.test`.

- **S1:** two requests, the older for an executor with two units. Order of the data kept; name, email, role, city, units, time in the city's zone; at 1280 at least two different left edges among the facts, at 360 one; `main` over 960 and at most 1200 px in the 1920 window; review opened: below the facts, line above it, at most 480 px; "Згорнути" closes it; `aria-expanded` false, true, false.
- **S2:** existing `ApproveWithChangedUnit` (PA options), `ApproveAsPlatformAdmin`, `ApproveWithoutUnits`, `Reject`, `RejectCancelled` (focus), `AlreadyDecided`, `DraftKeptAfterSignIn`, `DecisionForbidden`, `Approved`, `Rejected`. No new story: the handlers, `work.tsx` and messages are not touched (code review confirms from the diff).
- **S3:** badge is the next thing after the heading, has its icon and the word; no second status text in the card; all facts; columns as in S1; own card has "Це ви" and no button; the three buttons by status (`block` or `unblock`, `changeRole`, `resetTwoFactor`).
- **S4:** existing stories. Add to `BlockCancelled`: focus back on the card's button; add the cancel of the role window in the same play. New `Blocked`: the story's `onConfirm` sets the account to `BLOCKED`, the badge of that card then reads "Заблоковано".
- **S5:** data: description, two resident photos (one portrait, a new `picture()` helper with 300 x 400), one evidence. Order of heading, description, subheading, files, subheading, evidence, comment, buttons; subheadings one level below the block heading; each picture 160 x 120 px with `object-fit: contain`; first assert the block is at least 480 px wide, then choice to the right of its picture; at 360 under it. `NoPreview`: no `img` and no empty box; no evidence, no subheading.
- **S6:** existing `NothingChosen`, `ShowEverything`, `HidingEvidence`, `Processing`, `SomebodyWasFaster`, `WithoutAnswer`, `AfterSigningInAgain`, `NoLongerAvailable`, `RejectedMeanwhile`, `RejectedAfterLostAnswer`, `GoneAfterLostAnswer`, `Sending`. New `LeftAndBack`: choose, type a comment, "Back to the list", open again: both kept.
- **S7:** as listed; `UnitsOnCard`: a request and an account with an inactive unit and unloaded units show them in words on the card. The help link stays checked by the `afterEach` of RQ and ST.
- **S8:** badge read as its word; each card an `article` named by the person; card buttons have the name as accessible description; each choice group named by its thing with its present state as description (`NothingChosen` plus one assertion). The runner gives the Tab walk, focus order and axe.
- **S9:** names, emails, unit and city names of 100 `W`. Decision: `turns` `[1023,800]`, `[1024,768]`, `[360,640]`, `[1280,720]` with choices and comment filled; the same in RQ with a review open and a typed reject reason. `turns` also fails when the form is made anew (`risk.md` G-3).

| ID  | Runner change (extend only; no story opts out)                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | `squeezed`: the "is covered by" test, today only for the header and `[data-list]` entries, also takes `main article` buttons and the controls of a decision row (a radio counts its `label` as itself)           |
| R2  | `forcedProblems`: every card (`main [class*="_cards_"] > li > article`) has a solid top edge; every decision row after the first has a drawn line above. The row carries a data attribute named by the developer |

Without R1 a see-through element over a card button passes: `overlap` compares controls only, and `focusStop` reports only painted covers.

### 3.3 Faults to seed (in a copy, one at a time, each must make a check fail)

AC-NFR-03 asks for each of the three on a staff card **and** on a decision row, six runs:

| Fault                                            | Must be caught by                 |
| ------------------------------------------------ | --------------------------------- |
| A text with a fixed width wider than card or row | "wider than" (runner, `squeezed`) |
| A see-through element over a button or choice    | R1                                |
| Too low contrast of a text                       | axe                               |

Plus the faults of section 1, and: card edge removed, row line removed (R2).

## 4. Existing stories and journeys that change

No expected behaviour changes.

| File                                        | Exact allowed change                                                                          |
| ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `screens/staff.stories.tsx`                 | Parameters; the assertions of S3, S4; new stories. `getAllByRole('article')` stays            |
| `screens/requests.stories.tsx`              | Parameters; new stories                                                                       |
| `moderation/decision-form.stories.tsx`      | One assertion in `NothingChosen`; a name that a subheading makes appear twice may be narrowed |
| `complaints/complaint-card*.stories.tsx`    | Only the narrowing of a name that appears twice                                               |
| `story-kit.tsx`, `complaints/story-kit.tsx` | New data and helpers only                                                                     |

Journeys: **no change**. `sign-in` finds a request by `article` and email; `reopen-journey` uses the form and its groups by name; `resolve-complaint` uses the lists named "Evidence". So cards stay `article` and the two file lists keep their accessible names. A change needed beyond this table is reported, not made silently.

## 5. E2E budget

**None new, none changed.** Every criterion is proven below. `playwright-test-planner` and `-generator` get nothing.

## 6. Comparison with the base

- **M1 weight:** gzip of the portal's built JS plus CSS, new minus base, at most 10 kB; no dependency change in `package.json` or `pnpm-lock.yaml`.
- **M2 nothing else:** `git diff --stat` shows nothing under `services/`, `packages/contracts`, `packages/i18n/src/locales`, `docs/help`, `apps/citizen-web`, `apps/admin-panel`. If `packages/ui` changes, the panel and residents' stories are also compared as pixels. `scripts/help.spec.mjs` passes unchanged.

## 7. Test data and environment

- No clock, stub or feature flag is needed. Stories use the data of `story-kit.tsx` plus a portrait picture and 100-character values.
- Testers, local stack only, own data with a run marker: PA and PL; two pending requests (one executor with two units) and one of another city; an active executor with two units and a blocked controller without two-step verification; a resolved complaint with two resident photos (one portrait) and one evidence photo, and one waiting for moderation with two photos. Created through the API fixtures; status never set in the database.

## 8. Testers

They run no suites and do not read each other's reports.

| Who                        | Criteria and charter                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| tester-a                   | AC-01 to AC-04, AC-07. Charters 1, 2 of `risk.md`, including two namesakes; turning and slow network (G-3)           |
| tester-b                   | AC-05, AC-06. Charters 3, 4                                                                                          |
| nfr-tester (accessibility) | AC-NFR-01, AC-NFR-02: keyboard only, 320 px, 200% zoom, text spacing, forced colours, edges and icons 3:1. Charter 5 |

## 9. Regression scope and gate

Rerun: all stories (the runner changes), unit tests of `service-portal`, `ui`, `i18n`, `scripts/*.spec.mjs`, portal contract tests, both journey sets. API tests only if `services/` or `packages/contracts` appear in the diff, which this slice must not.

All runs are local, there is no CI: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm build`; then `pnpm test:storybook`; then `pnpm test:e2e` and `pnpm test:webkit`, alone and never while a tester uses the stack; then M1, M2 and the seeded faults in a copy. Passed means every run green with its exit status seen, no retry, every planted fault caught, what was not run listed.

**Gaps (no automated proof):**

- A real screen reader: an agent cannot listen. The human, or "not checked".
- 3:1 of icons and of edges as drawn: `tokens.spec.ts` covers the colour pairs, not which pair a new rule uses. nfr-tester.
- Real Safari and a real phone.
- Whether it looks good: the human.

## 10. SPEC-ISSUES to settle before approval

1. **AC-05, "where it is at least 480 px wide"** names no window. After 10c-3 the block may be narrower at 1280. Proposed: "at 1280 x 800 the block is at least 480 px wide", or name the window where it is.
2. **AC-05, "160 x 120 px":** with or without the 1 px edge? Proposed: the box including the edge.
3. **Coverage of `risk.md`:** G-8 (spec 2, AC-01, AC-03) and G-9 (AC-NFR-02, AC-NFR-03, this plan) are settled. G-1 to G-7 and G-10 are not fully covered by a criterion or recorded as out of this slice. G-2, if answered with new text, contradicts D-09 and AC-NFR-03.
4. **Base:** 10c-3 is `todo`. S5, M1 and M2 can only be fixed against it.

**Settled before the approval (2026-12-30):** the proposed wordings for the gaps and SPEC-ISSUEs are in the locked criteria.
