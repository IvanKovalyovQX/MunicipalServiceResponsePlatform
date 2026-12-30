# Spec: stage1-look-staff-complaint (slice 10c-3)

Staff portal: the complaint page `/complaints/{id}` and its actions. Comparison base: the tree with 10c-2 accepted (not committed at the time of writing; its commit is recorded before any code changes).

## 1. Goal and user value

Executors, controllers, portal administrators and platform administrators read a complaint today as one long page without clear parts: the result of the work, the actions and the history run into each other. After this slice the page is one column of clear blocks in the order a person needs them: what state it is in, what the resident reported, what can be done, then the rest. Nothing a person can do changes.

**Sources,** in order of authority: `REQUIREMENTS.md` (PRT-02, PRT-03, PRT-04, LIF-03 to LIF-10, SLA-03, PRV-03, PRV-04, PRV-06, NFR-01, NFR-02, NFR-03, NFR-05), `reviews/reconcile.stage1-look-portal.md`, `reviews/ba-business.stage1-look-portal.md`, `reviews/ba-technical.stage1-look-portal.md`, `../stage1-look-base/proposal.html` (look only; where it differs from this spec, this spec wins), the patterns of `../stage1-look-complaints/spec.md`. Oracle: `acceptance-criteria.md`.

## 2. Scope

**In**

- The layout, order and look of the complaint page in every status, for all four roles.
- The place and look of its actions, their forms and the evidence field.
- The states "not available" and "text that cannot be sent any more".

**Out**

- The lists (10c-2). The moderation decision form, access requests and staff (10c-4): the form "What the public sees" keeps its content and look; only its place is set here. The complaint beside the list (10c-5).
- The confirmation windows: they look and behave as today.
- From the proposal: the category as heading, chips, icons in a timeline of history, two columns.
- Any new or changed text, data, request, route, service, contract, permission, status, business rule or dependency. The admin panel and the residents' site.

## 3. Decisions

| ID   | Decision                                                                                                                                                           | Who                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| D-01 | Five slices; this is the third: the complaint and its actions (P-1)                                                                                                | human                                                    |
| D-02 | The moderation decision form belongs to 10c-4                                                                                                                      | human (cut of P-1, recommendation of the reconciliation) |
| D-03 | Order on a complaint (P-4): state and facts; a rejection reason; description and files; actions; evidence; earlier evidence; the moderation decision; map; history | human, 2026-12-30                                        |
| D-04 | One column at most 640 px wide also on a computer; the actions are not at the side                                                                                 | human, 2026-12-30                                        |
| D-05 | The number stays the heading; the category stays a fact                                                                                                            | default (journeys and `stage1-queue`)                    |
| D-06 | Every fact, message, button and text of today stays; no new text                                                                                                   | default                                                  |
| D-07 | Blocks, the green edge of the result, full-width buttons on a phone and the 640 px column are those of the residents' complaint page                               | default                                                  |
| D-08 | The history is shown whole, oldest first, not folded                                                                                                               | default (LIF-10)                                         |

P-4 was left "later" in the reconciliation; D-03 and D-04 are its proposed answer.

## 4. Functional behaviour

Phone: narrower than 768 px. Computer: 768 px or wider. The side menu starts at 1024 px as in 10c-1. Roles and permissions do not change: the server says which actions a person has.

| Role                   | Actions on this page (as today)                                                   |
| ---------------------- | --------------------------------------------------------------------------------- |
| Executor               | take, return to the queue, transfer, reject, resolve                              |
| Portal administrator   | return to the queue, transfer or send to a unit, reject; the public-view decision |
| Controller             | none                                                                              |
| Platform administrator | none                                                                              |

### 4.1 Order of the page

Top to bottom, which is also the order in the code, for a screen reader and for Tab. A part with nothing to show is absent: no empty block.

| #   | Part                                                                                                                                                                                          | Frame                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | Heading "Звернення № N", the help link                                                                                                                                                        | none                                                  |
| 2   | Message about the last action                                                                                                                                                                 | as today                                              |
| 3   | "До списку" and "Оновити"; the error of a failed refresh                                                                                                                                      | none                                                  |
| 4   | State: status, "Відкрито повторно", "Пріоритет" with its icon, dates, deadline; then category, object, district, unit, assignee, moderation, subscribers; the note that names cannot be shown | one block                                             |
| 5   | Rejected only: "Причина відхилення: …" and the comment                                                                                                                                        | block                                                 |
| 6   | "Опис" with its "Приховано" mark; the resident's files with their heading and marks; the note that files cannot be shown                                                                      | one block                                             |
| 7   | Actions: "Взяти в роботу", then the other buttons, each form under its button                                                                                                                 | no block around them; an open form keeps its own edge |
| 8   | "Докази виконання": closing comment and files                                                                                                                                                 | block; with the green result edge when resolved       |
| 9   | Earlier evidence                                                                                                                                                                              | as today                                              |
| 10  | "Що бачать усі" (portal administrator)                                                                                                                                                        | as today                                              |
| 11  | Map of the object, or the note that stands for it                                                                                                                                             | its own edge, 20 rem high as today                    |
| 12  | History of actions                                                                                                                                                                            | block                                                 |

Against today: a rejection reason moves from below the evidence to part 5; the actions move above the evidence and the earlier evidence; the decision moves from above the actions to part 10.

### 4.2 Layout

| Property       | Value                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| Column         | content at most 640 px (today 960 px), the window less 16 px at each side on a phone (328 px at 360)     |
| Block          | as on the residents' page: white, 1 px `--line` edge, `--radius-card`, 16 px inside; 16 px between parts |
| Result block   | 2 px `--resolved-ink` edge; the heading says it also without colour                                      |
| Block headings | 20 px                                                                                                    |
| Buttons        | at least 44 px high; on a phone as wide as what holds them (not in a confirmation window)                |
| "До списку"    | at least 44 px high                                                                                      |
| Button kinds   | as today: take and resolve primary, reject's send button red, the rest secondary                         |

Nothing is sticky or fixed, and there is no animation.

### 4.3 States

| State                                        | Behaviour                                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Loading, failed, "Try again"                 | today's texts in the new column                                                                                                       |
| Waiting, in progress                         | parts 4, 6, 7 (if any), 9 to 12                                                                                                       |
| Resolved                                     | parts 4, 6, 8, 9 to 12; 7 while a form with unsent text or one to send again is kept                                                  |
| Rejected                                     | parts 4, 5, 6, 9, 11, 12; 7 while a form with unsent text or one to send again is kept                                                |
| Not available                                | today's alert "Такого звернення немає або воно вам недоступне.", "До списку", and the unsent text or the form to send again, as today |
| Names, files or map unavailable, object gone | today's note in the part it is about                                                                                                  |

The rules of forms, confirmation, evidence (a complaint cannot be resolved without a ready file, LIF-05, LIF-06), "somebody was faster", unknown outcome, kept unfinished text and files, refresh by button and on return to the window, and every message stay as today. A refresh or a change of status does not rebuild an open form.

## 5. Technical design

No service, contract, schema, configuration, permission, event or text change; no migration; going back is a revert.

| Part    | Files                                                                                     | Change                                                                                                                                                                   |
| ------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Page    | `complaints/complaint-card.tsx`                                                           | new order; `reading` column instead of `wide`; `wideButtons`; the facts split into the blocks of 4.1. It is near 370 lines: take the read-only parts into their own file |
| History | `complaints/complaint-history.tsx`                                                        | in a block                                                                                                                                                               |
| Styles  | `complaints/complaints.module.css`                                                        | only what the existing parts do not give                                                                                                                                 |
| Stories | `complaint-card`, `complaint-actions`, `complaint-close`, `complaint-drafts` and journeys | only what the new order or width requires; no expected result of behaviour changes                                                                                       |

- **Reuse `packages/ui` as it is:** `Block` (with `result`), `Actions`, `Details`, `PageLayout` `reading` and `wideButtons`, `MediaGallery`, `EarlierEvidence`, `Description`. No change there is expected. If one is needed, today's look of the residents' site and the admin panel stays the default.
- `.block h2` of the portal styles and the heading rule of `Block` must not both apply to one heading.
- `useActions`, `action-form.ts`, `use-decision.ts`, `decision-form.tsx`, `port.ts`, `access.ts` are not changed.
- Keep `data-state`, `data-action`, `data-moderation`, the form names, the heading and the link "До списку": stories and journeys use them.
- The action place and the decision keep one position in the element tree for every status, so an open form, chosen files and the focus survive a refresh.
- **Backlog N-5** (`backlog.stage1-look-map`): a field of several lines focused with Tab at the edge of a low window shows only the line with the cursor. It looks done already (`revealField`; the runner leaves out only a field taller than the window): prove it, no change is expected.
- **Help (DOC-05):** no article changes. Those of executor, viewer and portal administrator name what the page holds, never where. The sentences pinned by `scripts/help.spec.mjs` are untouched.
- **Texts:** none new or changed in `uk` or `en`.

**Replaced criteria: none.** `stage1-queue` AC-49 to AC-62 and the screen criteria of `stage1-moderation` stay true: same facts, texts and actions in another order.

## 6. Non-functional requirements

| Area                   | Target                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Accessibility (NFR-03) | WCAG 2.2 AA: text contrast 4.5:1, edges of buttons and fields, icons and focus frame 3:1; blocks keep the pale edge |
| Widths (NFR-02)        | 320 to 1280 px, 200% zoom, larger text spacing, low windows, without sideways scroll                                |
| Weight (NFR-05)        | compressed JavaScript plus CSS of the portal at most 10 kB above the base; no new dependency                        |
| Checks                 | the shared look checks run; none is loosened and no story opts out                                                  |

## 7. Open items

To be confirmed by the product owner at the approval. The criteria are built on the proposals.

1. **What comes first on a complaint? (D-03)** Agreed 2026-12-30: state and facts, what the resident reported (text and photos), the actions, then evidence, the public-view decision, map, history. A rejected complaint shows its reason right after the facts. So a person reads before acting. The price: on a phone "Взяти в роботу" is still below the photos, and a portal administrator finds the public-view decision lower than today. Other ways: actions right under the status (fastest, but one can act before reading); today's order with the new look only.
2. **On a computer, one column or the actions at the side? (D-04)** Agreed 2026-12-30: one column, the same order as on a phone, which also fits the narrow place beside the list in 10c-5. The other way, buttons at the side and in sight at once, was the recommendation of the business analysis: faster to reach, but a second layout to build and check, with a reading and keyboard order that differs from the phone.

Judged by the human, not by testers: whether it looks good (before and after).

## 8. As built

- Built as specified. New: `complaints/card-parts.tsx`. The column of blocks is held at 640 px by `.parts`, because the page beside the side menu would be 656 px.
- `packages/ui/src/form.module.css`: the rule for wide buttons leaves the buttons of the map alone.
- Runner: R10 (a covered button of the page is a fault).
