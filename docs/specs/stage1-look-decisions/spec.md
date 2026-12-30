# Spec: stage1-look-decisions (slice 10c-4)

Staff portal: the moderation decision ("What the public sees"), "Access requests" and "Staff". Comparison base: the commit that ends 10c-3 (below "the base"). This slice is built after 10c-3.

## 1. Goal and user value

A portal administrator sees each photo large enough to judge it, next to its choice. Portal and platform administrators can read access requests and staff accounts at a glance: facts side by side on a computer instead of long columns, and a blocked account stands out. Nothing they can do changes.

**Sources,** in order of authority: `REQUIREMENTS.md` (ROLE-02, PRV-04, PRV-06, LIF-10, STF-01 to STF-06, DOC-04, DOC-05, NFR-01, NFR-02, NFR-03, NFR-05), `reviews/reconcile.stage1-look-portal.md`, `reviews/ba-business.stage1-look-portal.md`, `reviews/ba-technical.stage1-look-portal.md`, `../stage1-look-base/proposal.html` (look only; it draws none of these three pages in detail). Oracle: `acceptance-criteria.md`.

## 2. Scope

**In**

- The inside of the block "Що бачать усі" / "What the public sees".
- "Access requests": the list of requests and the opened review.
- "Staff": the list of accounts.
- Stories of these parts.

**Out**

- The complaint page around the decision block, including where the block stands (10c-3). The waiting list and the complaint lists (10c-2). The complaint beside the list (10c-5).
- The windows "Reject the request?", "Change role and units", "Block access?", "Unblock access?" and "Reset two-step verification?": they stay as in the base. They name a person by name only, so two people with one name are not told apart there; each button stands inside the card that shows that person's name and email.
- (In, added by the human on 2026-12-30: a late answer never closes a window opened afterwards for another person or action. `staff-pages.tsx` and the requests page compare whose answer it is.)
- Search, filters, sorting, counts, paging or a new order of requests or staff; enlarging a picture from the decision block.
- Any change of services, contracts, permissions, statuses, business rules or interface texts. The admin panel and the residents' site.

## 3. Decisions

| ID   | Decision                                                                                                                                       | Who                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| D-01 | Five slices; this is the fourth: moderation decision, access requests, staff (P-1)                                                             | human                                    |
| D-02 | Appearance, order and layout only                                                                                                              | task                                     |
| D-03 | Requests and staff stay one card per person, the full width of the page, with the facts side by side on a computer. No table                   | confirmed by the human, 2026-12-30 (Q-1) |
| D-04 | Pictures in the decision block are 160 x 120 px (today 96 x 72) and show the whole picture, not a cut-out. Pressing one does nothing, as today | confirmed by the human, 2026-12-30 (Q-2) |
| D-05 | "Staff": the status stands right under the name as a badge with icon and word; it replaces the row "Status: ..." lower in the card             | default                                  |
| D-06 | Both pages are at most 1200 px wide, as the complaint lists (today 960 px)                                                                     | default                                  |
| D-07 | The fields of an opened review stay one under another, in a column at most 480 px wide, divided from the facts by a line                       | default                                  |
| D-08 | The two groups of files in the decision block get visible subheadings with the existing texts                                                  | default                                  |
| D-09 | No new interface text, so no change of help articles                                                                                           | default                                  |

## 4. Functional behaviour

Roles, permissions, what is sent, order of entries, messages, focus after a result or a problem, confirmation windows, kept drafts (also after signing in again) and all states (loading, empty, error with "Try again", conflict, unknown outcome, files unavailable, units not loaded) stay as in the base.

### 4.1 Decision block

Order, unchanged: heading "Що бачать усі"; result or error message; note while files are processed; "Опис" with its choice; the resident's files; the evidence; the note about old links; the comment for staff; "Зберегти рішення" and "Показувати все".

- Each thing to decide (description, each file) is one row, divided from the next by a line. A row holds its name, the present state, "Показувати" and "Приховати", and the "nothing chosen" message.
- Above the resident's files stands the subheading "Фото та відео" / "Photos and videos"; above the evidence "Докази виконання" / "Evidence". A group without files has no subheading.
- A file with a preview shows it at 160 x 120 px, whole (not cropped). In a block at least 480 px wide the choice stands to the right of the picture; in a narrower block, under it. This follows the width of the block, not of the window, because 10c-3 may put the block in a column. A file without a preview shows no empty box.
- The subheadings are one level below the block heading.

### 4.2 Access requests

One card per request, in today's order. Card: name (heading); facts: email, role, city (if any), units (if any), date and time of the request in the city's time zone; "Розглянути" / "Згорнути". From 1024 px the facts stand in two or more columns, read left to right then down; on a phone, in one. The opened review (role, city, units, "Схвалити", "Відхилити") stands under a dividing line, in a column at most 480 px wide.

### 4.3 Staff

One card per account, in today's order. Card: name (heading); badge "Активний доступ" / "Active" or "Заблоковано" / "Blocked"; facts: email, role, city (if any), units (if any), two-step verification; the buttons "Заблокувати" or "Розблокувати", "Змінити роль", "Скинути двоетапну перевірку", or, on one's own card, "Це ви" and no buttons. Columns of facts as in 4.2.

### 4.4 Texts

No new wording. Reused: `queue.label.files` ("Фото та відео" / "Photos and videos"), `queue.label.evidence` ("Докази виконання" / "Evidence"), `portal.staff.active`, `portal.staff.blocked`.

## 5. Technical design

No new module, dependency, API, contract, permission or data. No architecture decision is needed.

- `moderation/decision-form.tsx` and the `.decision` rules of `complaints/complaints.module.css`: rows, subheadings, picture size with `object-fit: contain`. `decision.ts` and `use-decision.ts` do not change.
- `screens/requests-screen.tsx`, `screens/staff-screen.tsx`, `screens/holder-details.tsx`, `portal.module.css`: page width (`broad`), columns of facts, `Badge` from `packages/ui` with its existing tones and icons. The shared `Details` keeps its default look (the panel uses it).
- Cards stay `article` elements in a list, named by their heading; the class of the list stays one the shared forced-colours check recognises.
- Stories change only where a row "Status" becomes a badge or a subheading makes a name appear twice. No expected result of behaviour changes. The stories of "Staff" and "Access requests" get the shared look checks if they lack them.
- Help: `staff-management` and `complaints-portal-admin` (`uk`, `en`) were read; their steps stay true, so they do not change. The texts pinned by `scripts/help.spec.mjs` are untouched.
- 10c-3 changes `complaints.module.css` and the complaint card too; build on its result.

## 6. Non-functional requirements

| Area                   | Target                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility (NFR-03) | WCAG 2.2 AA: contrast 4.5:1 for text, 3:1 for edges of buttons and fields, icons and the focus frame (cards and dividing lines keep the pale decorative edge) |
| Widths (NFR-02)        | 320 to 1920 px, 200% zoom, larger text spacing, low windows, without sideways scroll                                                                          |
| Weight (NFR-05)        | Compressed JavaScript plus CSS of the portal at most 10 kB above the base; no new dependency                                                                  |
| Checks                 | Run locally (there is no CI); no shared check is loosened and no story opts out                                                                               |

## 7. Open items

To be confirmed by the human when approving the criteria.

- **Q-1. Access requests and staff: cards or a table like the complaint lists?** Recommended: cards (D-03). Each person has up to three buttons, several units and a review form, which fit a card and not a table row. A table would compare many accounts better and would be a larger change of the shared table part.
- **Q-2. How large are the pictures when deciding what the public sees?** Recommended: 160 x 120 px, the whole picture, no enlarging (D-04). Enlarging on press would be a new function.

Judged by the human, not by testers: whether it looks good.

## 8. As built

- Built as specified. Late answers: `withoutDialog` in `work.tsx`, used by `staff-pages.tsx`; "Reject" cannot be pressed while an approval is on its way.
- `packages/ui/src/form.module.css`: `scroll-padding` in every window, so that the focus frame stays whole.
- Runner: R1, R2, and the Tab walk measures lists that scroll inside a window that scrolls.
- The heading check of `complaint-layout.stories.tsx` (10c-3) now knows the subheadings of D-08.
