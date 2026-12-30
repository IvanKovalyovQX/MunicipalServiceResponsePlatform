# Test plan: stage1-look-staff-complaint (slice 10c-3)

Inputs: `spec.md`, `acceptance-criteria.md` (a proposal, not locked), `risk.md`, `docs/app-core/TESTING.md`. Baseline: the commit of 10c-2, recorded before any code changes. Nothing was started or run; what is said about today's code is read from it. Section 10 lists what should be settled before approval.

## 1. Layer map

`integration` is a Storybook story played by the test runner with the checks of `packages/ui/.storybook`. `ui` is the black-box tester, `automated` means a passing check is the evidence. New files (names are the developer's choice), both in `apps/service-portal/src/complaints`:

- **CL** `complaint-layout.stories.tsx`: order, column, facts, widths, keyboard. Its meta sets `header: true` and `forced: true`; without `header` there is no Tab walk and no 320 px check, and no present complaint story sets it.
- **CK** `card-story-kit.tsx`: `expectInOrder` and the column check, copied from the residents' stories (`citizen-web/src/story-kit.tsx`, `complaint-layout.stories.tsx`), and the long data. `story-kit.tsx` is at 300 lines.

"Red first": **old** fails on unchanged code; **fault** passes there and is shown failing only with a named temporary fault.

| AC-ID      | Behaviour (short)               | Layer           | Why this layer                              | Test (planned)                                                                              | Planted fault that must fail it                                     | Red first | Acceptance check |
| ---------- | ------------------------------- | --------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------- | ---------------- |
| AC-01      | Order on an active complaint    | integration     | DOM order and place on screen               | S1: CL `OrderWaiting…`, `OrderTaken…`, `OrderUnmoderated…`                                  | Decision form put back above the actions                            | old       | ui               |
| AC-02      | Resolved, rejected, reopened    | integration     | Order and the edge of the result            | S2: CL `Resolved…`, `Rejected…`, `Reopened…`                                                | `result` removed from the evidence block                            | old       | ui               |
| AC-03      | Every fact, every role          | integration     | One card shown to four roles, faked answers | S3: CL `FactsEX/CT/PA/PL`; `complaint-card` `Everything`, `offers`, `Reopened`              | "Виконавець" left out for CT                                        | fault     | ui               |
| AC-04      | Actions work as before          | integration     | Requests sent are read from the fake        | S4: `complaint-actions`, `complaint-close` as they are; S1 for button places                | Focus after "Скасувати" not returned; send of `close` without files | fault     | ui               |
| AC-05      | Faster colleague, lost answer   | integration     | Only a fake can lose an answer              | S5: the stories of 3.1; CL `RefreshKeepsTheForm`                                            | `key={card.version}` on the action place                            | fault     | ui               |
| AC-06      | Column, blocks, button sizes    | integration     | Widths and heights are measured             | S6: CL `Column360/767/768/1024/1280`; `ConfirmReject`; map story of 3.1                     | `wide` kept instead of `reading`; `wideButtons` removed             | old       | ui               |
| AC-07      | Loading and partial failures    | integration     | Each failure is a faked answer              | S7: `complaint-card` `PartsMissing`, `ObjectHidden`, `Loading`, `Failed`; CL `RefreshFails` | Card replaced by the error on a failed refresh                      | fault     | ui               |
| AC-08      | Decision form in its new place  | integration     | Turns and focus need the runner             | S8: CL `DecisionKept`; `decision-form` stories                                              | Decision rendered twice by status, or remounted by width            | old       | ui               |
| AC-NFR-01  | Keyboard and screen reader      | integration     | Real Tab walk, axe, roles                   | S9: CL `Keyboard…`; runner; manual VoiceOver                                                | Actions moved with CSS `order`; `aria-expanded` removed             | fault     | ui               |
| AC-NFR-02  | Widths, texts, colours, turning | integration     | Only the runner changes sizes and colours   | S10: CL `LongClose/Release/Transfer/Reject`, `LongResolved`, `TurnedWithDraft`              | See 3.3                                                             | fault     | ui               |
| AC-NFR-03a | Checks pass and can fail        | integration     | The checks themselves                       | All stories, WebKit run, journeys, `help.spec.mjs`, R10                                     | The three of the criterion, 3.3                                     | fault     | automated        |
| AC-NFR-03b | Weight, texts, other apps       | acceptance-only | One-off measurement against the base        | M1, M2 (section 6)                                                                          | none: a comparison                                                  | no        | automated        |

AC-NFR-03 is split because it holds two behaviours. Placement: no unit (no new rule or calculation), contract, API, database or new E2E test, because no service, contract, permission, request or text changes. Who may do what stays proven by the existing API tests and unit tests.

## 2. Order of work

| Step | What                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------- |
| 0    | Record the base commit. Storybook and the three applications built from a `git worktree` of it, outside the repository |
| 1    | R10, then all stories on unchanged code: green                                                                         |
| 2    | CK and CL: S1, S2, S6, S8 written and seen red                                                                         |
| 3    | The page. Then S3, S5, S7, S9, S10                                                                                     |
| 4    | Early look by the human: a waiting and a resolved complaint at 360 x 640 and 1280 x 800, `uk`                          |
| 5    | Seeded faults (3.3), gate (section 9), testers                                                                         |

## 3. Checks

### 3.1 Stories

All play in `uk` and `en`; texts come from `@msrp/i18n`. Sizes of the runner, on the long stories: `windows` 360 x 640, 767, 768, 1023, 1024, 1280 x 800, 640 x 400 (200% of 1280), 1280 x 400, 360 x 400; `focusAt` 1280 x 400 and 360 x 400. 320 px, text spacing and forced colours come from `header` and `forced`.

- **S1, S2:** `expectInOrder` over the parts of spec 4.1, each story at one size, both 360 x 640 and 1280 x 800 covered per case. One level 1 heading; no block without content; on the waiting one for EX "Взяти в роботу" is the first action. Resolved: edge `2px rgb(27, 98, 56)`. Rejected: reason and comment between facts and "Опис". Reopened: mark in `[data-state]`, no "Докази виконання" heading, earlier evidence after the actions.
- **S3:** one complaint (priority, hidden description, hidden file, two subscribers; history with take, return, transfer, moderate) for four roles: every fact by its `dt`, status, priority icon, dates, both "Приховано" marks, map object, history entries in order, no resident name; button names equal `card.actions`; "Що бачать усі" only for PA; "До списку" keeps the filters of its origin.
- **S4:** expected behaviour of the existing stories is not edited. It covers: `Reject`, `Rejecting`, `AdministratorReturns`, `SendToAUnit`, `TransferAway`, `Close`, the mistakes stories.
- **S5:** `TakenByAColleague`, `ReturnedMeanwhile`, `MovedMeanwhile`, `RejectWithoutAnswer`, `TransferWithoutAnswer`, `CloseWithoutAnswer`, `CloseWithoutAnswerAndGone`. New `RefreshKeepsTheForm`: comment and ready file in closing, the status changes, "Оновити": same field element, same text and file.
- **S6:** content at most 640 px and in the middle (328 px at 360), blocks with an edge and 16 px apart; every button except the map's own and "До списку" at least 44 px; at 360 and 767 as wide as its holder, from 768 and inside the window its own width. Five sizes because the runner does not measure widths of buttons. Map: one story in `complaint-map.stories`, the real map inside a `PageLayout` with `wideButtons` at 360: its zoom buttons keep the size they have without it (the other stories use a stand-in map).
- **S7:** `PartsMissing` and `ObjectHidden` get `windows` 360 and 1280. `RefreshFails`: the alert, and the description, form and history are the same elements as before.
- **S8:** PA, choose without saving, open and close "Transfer", "Оновити", then save: choice kept, "Рішення збережено." focused, history entry. `turns` 767, 768, 360, 1280 x 800.
- **S9:** headings are one level 1 then level 2 (level 3 only for earlier closings); each action button has `aria-expanded` false then true; the runner gives the Tab walk, both directions in the low windows, and axe.
- **S10:** 100-character names without spaces, description 2000, comment 1000, 30 history entries, 20 photos and 5 videos in one of them; one story per open form, each ending with it open; `ConfirmReject` with `window: true`. `TurnedWithDraft`: typed text and chosen file, `turns` 360 and 1280 (the runner checks same elements and values) and `across` with the focus on the comment field.

### 3.2 Runner and WebKit

| ID  | Runner change (extend only; no story opts out)                                                                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R10 | `squeezed`: every `button` in `main`, except the map's, is the element at its own centre (scrolled into view first), as for list entries. Today a see-through or textless cover is not noticed |

No other runner change is planned. `listProblems` and `checkPresses` find nothing on this page.

WebKit, against the built Storybook: `pnpm --filter @msrp/ui build:storybook && pnpm --filter @msrp/ui exec node .storybook/run-tests.mjs complaint decision-form --browsers webkit`. Not run for this plan.

### 3.3 Faults to seed (in a copy, one at a time, each must make a check fail)

The faults of section 1, and:

| Fault                                                         | Must be caught by     |
| ------------------------------------------------------------- | --------------------- |
| A content wider than its block (long name with `nowrap`)      | `squeezed`            |
| A see-through element over an action button                   | R10                   |
| Too low contrast of the history time, only above 768 px       | axe at 1280           |
| Facts block without edge in forced colours                    | `forcedProblems`      |
| Comment field focus without `revealField`, in a 400 px window | focus walk, `focusAt` |
| A second copy of an action, one hidden by width               | `turns`, S6           |

## 4. Existing stories and journeys that change

No expected behaviour changes. `complaint-card`, `-actions`, `-close`, `-drafts`, `decision-form`: only queries that relied on the old order or width, if any turn red; none is expected from reading. `PartsMissing`, `ObjectHidden` gain `windows`; `complaint-map.stories` gains one story. **Journeys: no change** (`resolve-complaint`, `reopen-journey` find by role and name). `data-state`, `data-action`, `data-moderation`, form names, the heading and "До списку" stay. A change needed beyond this is reported, not made silently.

## 5. E2E budget

**None new, none changed.** Order, look and forms are one application with faked answers; the two journeys that pass through this page cover the real wiring. `playwright-test-planner` and `-generator` get nothing.

## 6. Comparison with the base

One-off, by script in a scratch folder, `uk` and `en`, 360 x 640 and 1280 x 800.

- **M1 weight:** gzip of the portal's built JS plus CSS, new minus base, at most 10 kB; `pnpm-lock.yaml` and dependencies unchanged.
- **M2 nothing else:** stories of the lists, staff, requests, profile, help, the residents' site and the admin panel are identical as pixels and visible text. `git diff --stat` against the base shows nothing under `services/`, `packages/contracts`, `packages/i18n`, `apps/citizen-web`, `apps/admin-panel`, `docs/help`; `packages/ui` only the runner.

## 7. Test data and environment

- Stories: fake server of `story-kit.tsx`, long values in CK. No clock is needed (no lateness words on this page).
- Testers, local stack only: their own complaints with a run marker, made through the API fixtures; EX, CT, PA, PL of "Тестове місто". States are reached through the application, never by writing status. Partial failures by blocking requests in the tester's browser; object gone by hiding only their own test object. No new stub, no feature flag.

## 8. Testers

They run no suites and do not read each other's reports.

| Who                        | Criteria and charter                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| tester-a                   | AC-01 to AC-04, AC-06: four roles, every status, facts compared with the base. Charters 4 and 5 of `risk.md`   |
| tester-b                   | AC-05, AC-07, AC-08: two sessions, lost connection, double taps and Enter, evidence upload. Charters 1 to 3    |
| nfr-tester (accessibility) | AC-NFR-01, AC-NFR-02: keyboard, 320 px, 200% zoom, text spacing, forced colours, low windows, turning, the map |

## 9. Regression scope and gate

Rerun: all stories (shared runner changes), unit and contract tests of `service-portal`, both journey sets, `scripts/help.spec.mjs`. API tests only if `services/` or `packages/contracts` appear in the diff, which this slice must not.

All runs are local, there is no CI, and not while a tester uses the stack or the computer is under their load:

1. `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm build`, `node --test scripts/help.spec.mjs`.
2. `pnpm test:storybook`, then the WebKit run of 3.2.
3. `pnpm test:e2e`, then `pnpm test:webkit`, one at a time and alone: they empty the test stack.
4. M1, M2, the seeded faults (in a copy with its own build).

Passed means: every run green with its exit status seen, no retry, every fault caught, what was not run listed. Full run before the first acceptance round and before hand-off; between rounds only the affected files.

**Gaps (no automated proof):**

- A real screen reader: a person, or the line stays "not checked".
- A real phone (finger scroll past the map, camera upload, screen lock) and real Safari.
- Whether it looks good: the human.

## 10. SPEC-ISSUES and gaps to settle before approval

SPEC-ISSUEs:

1. **AC-06 "every button of the page is at least 44 px high".** The map's zoom buttons come from the map library, are smaller and are excluded by the runner. Proposed: "every button of the page, other than those of the map,".
2. **AC-08 "look of the base" against full-width buttons on a phone** (and against the 640 px column). Proposed: "the fields, texts and controls of the base; only its place, the width of the column and full-width buttons on a phone differ".
3. **AC-NFR-01 "level 2 headings of the parts".** State, rejection reason and actions have no heading, and no new text is allowed (D-06). Proposed: "of the parts that have a heading at the base".
4. **Spec 4.3 table** lists no part 7 for resolved and rejected, but a form with unsent text, or one to send again, stays there (spec 4.3 last paragraph, `CloseWithoutAnswer`). Proposed: add "7 while such a form is kept".
5. **Spec 5, backlog N-5:** read from the code, comment fields already call `revealField` and the runner leaves out only a field higher than the window. So no code or runner change is expected; `focusAt` in S10 is the proof.

Gaps of `risk.md`: covered G-1, G-9, G-11; partly G-2, G-3, G-6, G-7, G-8; not covered G-4, G-5, G-10. Each needs the wording added to the criteria or a line "not in this slice". If added, the checks are:

| Gap  | Check, with no new layer                                                             |
| ---- | ------------------------------------------------------------------------------------ |
| G-2  | `complaint-drafts` stories as they are; `ConfirmReject` with `turns`                 |
| G-3  | `CloseWithoutAnswerAndGone`, `MovedMeanwhile`, `decision-form` `GoneAfterLostAnswer` |
| G-4  | `complaint-close` stories as they are                                                |
| G-5  | `Rejecting`, `Close` (double click), `Take` stories; tester-b                        |
| G-6  | `turns` of S10 (same map element); finger scroll by nfr-tester                       |
| G-7  | S3 (marks); one assertion of the field hint in S10                                   |
| G-8  | S3 and S7                                                                            |
| G-10 | One assertion in S3 with a late complaint: no "overdue by" words                     |

## 11. Counts

Layer map rows: 12 for 11 criteria. `integration` 11, `acceptance-only` 1, `unit`, `contract`, `api`, `e2e` 0. Criteria: **10 `ui`** (AC-01 to AC-08, AC-NFR-01, AC-NFR-02), **1 `automated`** (AC-NFR-03). E2E budget: 0.

**Settled before the approval (2026-12-30):** the proposed wordings for the gaps and SPEC-ISSUEs are in the locked criteria.
