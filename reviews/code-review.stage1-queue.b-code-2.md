# Code review: stage1-queue, part B (portal screens), product code, round 2

**Verdict: PASS**, with three open minor findings. Blockers: 0. Major: 0. Minor: 3 (CB-10 to CB-12).

Scope: the fixes for CB-1 to CB-9 in the working tree, and their direct callers. All findings come from reading the code; nothing was reproduced in a browser. Paths without a prefix are in `apps/service-portal/src/complaints/`.

## Status of the round 1 findings

| Finding | Status | Evidence |
|---|---|---|
| CB-1 (major) field shows one place, form sends another | Fixed | `place-fields.tsx:49-57` clears a choice that is no longer offered. For a place already sent, `:70-72` adds an option, so the select always matches the value. The clearing has a side effect, see CB-11 |
| CB-2 (major) unchosen district or category kept after a conflict | Fixed for the reported sequence | `action-form.ts:90-98`, `use-actions.ts:160, 179`. A narrow variant remains, see CB-12 |
| CB-3 window sends an unseen version | Fixed | `action-form-view.tsx:87, 92`, `use-actions.ts:158`. A change behind the window now gives 409 and the "changed" message. A repeat still uses `sentVersion` first |
| CB-4 focus lost when the card disappears | Fixed | `complaint-card.tsx:110-124`. New side effect, see CB-10 |
| CB-5 "session has ended" after signing in again | Fixed | `use-actions.ts:184`. A 401 is not stored; `Protected` leads to the sign-in page, which explains it |
| CB-6 file "Processing" for ever after 404 | Fixed | `draft-files.ts:212-217`. Staff get "Check again"; the resident's form (`giveUpMs` infinite) is unchanged |
| CB-7 files of another unfinished closing offered | Fixed | `work.tsx:63-64`, `evidence-field.tsx:43-48` |
| CB-8 previous person's work causes messages | Fixed | `work.tsx:55-56, 109-112`, `staff-pages.tsx:44-48`. The same person signing in again keeps the work |
| CB-9 five-digit year replaces the filter panel | Fixed in code | `packages/ui/src/fields.tsx:83`. That browsers then limit the year to four digits was not tried |

## New findings

### CB-10. In Safari, opening or closing a form can jump to the top of the page
- **Severity:** minor. **Confidence:** medium. The code path is certain; it relies on Safari not focusing a button that is clicked or tapped.
- **Where:** `complaint-card.tsx:119-123`, together with `use-actions.ts:134`.
- **Sequence:** EX1 uses Safari on a phone or Mac.
  1. He presses "Take". The result message takes the focus.
  2. He presses "Mark as resolved". Safari does not focus the button, and `toggle` removes the message.
  3. The last focused element is now gone and `document.activeElement` is the body, so the effect calls `focus()` on the heading.
  4. The page scrolls to the top, away from the form that has just opened below the facts and files.
- The same happens after typing a comment and then collapsing that form, or opening another one, with its button.
- **Impact:** the main executor flow on a phone (AC-58) loses its place. The form itself is intact.
- **Fix:** use the existing `focusHeading` from `packages/ui/src/reveal-focus.ts` (export it). It focuses with `preventScroll` and scrolls only for keyboard users, for exactly this reason. Alternatively, focus the pressed button in `toggle`.

### CB-11. A chosen category or district is dropped without a message
- **Severity:** minor. **Confidence:** high.
- **Where:** `place-fields.tsx:53-57`.
- **Sequence:**
  1. The complaint is in C1/D1. PA-A chooses category C2 and district D2, types a comment and opens the list.
  2. C2 is disabled.
  3. PA-A returns to the card and opens it with the kept form. The lists are read again, and the effect sets the category back to "keep the present one".
  4. The field shows C1. No error and no announcement says that C2 was dropped.
  5. PA-A presses "Transfer". The complaint goes to C1/D2, possibly to the wrong unit.
- After a 422 `CATEGORY_DISABLED` the message is there, so only the reopened or re-read form is affected. If only the category was chosen, the local "unchanged" check stops the sending.
- **Impact:** what is shown and what is sent now agree, but the person's choice changes silently (spec 4.10: the form is kept as it was).
- **Fix:** when clearing the category, also set `problems.categoryId` to `categoryGone`, and give the district a similar message. Or show an empty choice that must be made again, as `ReasonField` does.

### CB-12. Choosing the present value again still counts as a choice after a conflict
- **Severity:** minor. **Confidence:** high on the mechanism; the situation is rare.
- **Where:** `place-fields.tsx:82, 94`; the rule "empty while the present ones are kept" is at `action-form.ts:14`.
- **Sequence:**
  1. The complaint is in C1/D1. PA-A selects C2, changes his mind and selects C1 again, then selects D2. The form holds C1 explicitly.
  2. A colleague transfers the complaint to C3.
  3. PA-A sends and gets 409. The card shows C3, the form still holds C1.
  4. He sends again. The complaint goes to C1/D2 and the colleague's change of category is undone.
- This is what remains of CB-2. The field does show C1.
- **Fix:** store an empty value when the selected ID equals the card's own one, while the form is not fixed (`isFixed` false).

## Sequences tried without a finding
- **Lost answer, then a repeat:** the same version, category and district are sent, also when the card has moved or is 404.
- **Lost answer, edit, then a definite refusal:** the edit goes into both `value` and `chosen`, so it survives; unchosen fields follow the complaint again.
- **Lost answer, then 401, 429 or `CSRF_REJECTED`:** `sentVersion` and `chosen` stay.
- **Clearing effect:** it does not run while the lists are loading for the first time, while a request is out or while its outcome is unknown. It ends after at most one change per field. During a re-read the earlier lists stay in use.
- **Window for confirming, card becomes 404:** the window goes away and the heading gets the focus.
- **Focus effect and messages:** effects of child components run first, so a result message or an invalid field keeps the focus.
- **`claim`:** the same person, or work without an owner, leaves the state unchanged. Another person's sign-in ends the uploads of the previous one.

## Checks run

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-queue` | criteria intact, exit 0 |
| `pnpm --filter service-portal test:unit` | 80 passed, exit 0 |
| `pnpm --filter @msrp/ui test:unit` | 96 passed, exit 0 |
| Type check of `service-portal` and `@msrp/ui` | exit 0 |
| ESLint on `apps/service-portal/src` and `packages/ui/src` | exit 0 |

## Not checked
- Storybook, API, integration and E2E suites, and any real browser, as instructed.
- Tests, stories and AC-to-test traceability: the other reviewer covers them, so there is no traceability table here.
- Type check of the citizen and admin apps, which also use the changed `fields.tsx`.
