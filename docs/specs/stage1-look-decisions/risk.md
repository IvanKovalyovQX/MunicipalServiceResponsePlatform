# Risk triage: stage1-look-decisions (10c-4)

Scope: the new look of the moderation decision form, "Access requests" and "Staff": appearance, order and layout only; no change of services, contracts, permissions or rules. Out: the complaint page around the form, lists of complaints, complaint beside the list. The spec and the criteria of this slice were not read; nothing was run.

**Tier: standard.** No rule of sign-in, permission, personal data or contract changes, so not critical. Not fast: the three places give access, take it away and publish residents' text and photos, and a layout mistake there acts on a real person.

## 1. Risk labels

| Label            | Evidence                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`             | New form of `requests-screen.tsx`, `staff-screen.tsx`, `decision-form.tsx`, `portal.module.css`                                                    |
| `auth`           | Approve, reject, block, unblock, role and second-factor buttons are placed again (STF-02, STF-03, STF-06). "Approve" is one press, no confirmation |
| `pii`            | Staff and applicants' names and emails (`holder-details.tsx`); the form decides what the public sees of a resident's text and files (PRV-04, -06)  |
| `data-integrity` | Double sending if the new layout rebuilds a form while it waits: `useForm` keeps `busy` and `pending` inside the form                              |

Not applicable: `money`, `external-input` (same fields and limits), `perf` (same requests; see G-8), `public-contract`.

## 2. Specialist passes

| Pass          | Required? | Triggered by                                                                 | Focus                                                                                                                              |
| ------------- | --------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| security      | no        | `auth`, `pii` are display only: same requests, same data, same server checks | Code review and testers check that each button sends the ID of its own row or card                                                 |
| performance   | no        | No `perf` trigger                                                            | -                                                                                                                                  |
| accessibility | **yes**   | `ui`: rows or cards with actions, a form that opens, windows, radio groups   | Names of repeated buttons, table semantics if used (also Safari), focus, keyboard, 320 px, 200% zoom, text spacing, forced colours |

If the diff changes `staff-pages.tsx` (handlers), `use-decision.ts`, `decision.ts`, `work.tsx`, `api.ts`, `access.ts` or a service, the security answer becomes yes.

## 3. NFR criteria needed

1. **The action belongs to a visible person or file.** At every width, each action stands inside the row or card that shows the person's name and email; its accessible name or description says whose it is, also with two people of the same name. The opened review, with "Approve", is visibly part of that one request. A choice "Show" or "Hide" stands with its own picture and file name and cannot be read as belonging to the neighbour. Opening, closing or finishing one entry, and reading the list again, does not put another person's button under the pointer without a change that can be seen.
2. **Nothing begun is lost or sent twice.** Turning 1280 -> 1023 -> 1024 -> 360, also with a review open, a window open or a request on its way: chosen role, city and units, the typed reason, the choices and the comment stay, field errors stay, the sending button stays pending, one request is sent, and the focus is never on `body`. After a window closes the focus is on its button or on the result message.
3. **Widths, long values, keyboard.** At 320, 360, 768, 1023, 1024 and 1280 px, 200% zoom, larger text spacing, forced colours, both languages, with a 100-character name and email without spaces, an executor with many long and inactive units, and a request and account of every role: no sideways scroll of the page, nothing cut off or covered, the focus order is the visible order.

## 4. Gaps the criteria must cover

Each needs a criterion or a recorded "not in this slice".

| #    | Gap                                                                                                                                                                                                                                                                                                                                              | Evidence                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| G-1  | **Namesakes.** The windows of block, unblock, reset, role and reject name the person by name only, so two people with one name cannot be told apart at the last step. Adding the email there is new text: the human decides                                                                                                                      | `ConfirmDialog`, `RejectDialog`; `{ name }`                |
| G-2  | **Asked and chosen.** The entry shows what was requested, the open form what will be given (STF-03). A column or line headed "Role" or "Units" must not read as already granted after the approver changed it                                                                                                                                    | `HolderDetails holder={request}`; `AssignmentFields`       |
| G-3  | **Rebuilding.** Two element trees by width (as in `DataList`) would remount the review form and `RejectDialog`, which live inside the entry: pending and errors lost, a second send possible. Keep the same elements, or move the state up. `DataList` itself needs a link per entry and opens on a press beside it: unfit for rows with actions | `use-form.ts`; `use-wide.ts`; `data-list.tsx`              |
| G-4  | **The preview of a file is cropped** to 96 x 72 px (`object-fit: cover`). The admin can show a face or a plate that the crop left out. Say the size, show the whole picture, and keep the way to see it large. Pending, hidden and processing states stay said in words                                                                          | `.decision > img`; PRV-04                                  |
| G-5  | **Order within the decision form.** "Save" stays after all choices, the comment and the note about old links; no choice is folded away or behind tabs; "Show all" stays secondary and sends nothing. The left-over decision ("Save" / "Close", unknown outcome, kept text) is restyled and tested too                                            | `Form`, `LeftDecision`; `complaint-card.tsx` `Unavailable` |
| G-6  | **No fact or state lost**: email, role, city, units (also unknown, inactive), request date, status, second factor, "own account" with no buttons; loading, empty, error with "Try again", the three or four result messages, units not loaded, "Save" or "Approve" not available with its reason                                                 | both screens; DF-15, D-04                                  |
| G-7  | **Unfinished work stays visible.** A request with a kept, opened review comes back opened; a kept window comes back after sign-in; a kept decision shows its choices. No new default hides them                                                                                                                                                  | `work.tsx`; `newDraft`; STF-04                             |
| G-8  | **Order and length stay the server's** (by ID), every page is read and shown: no client sorting, filtering or "more". The human should expect long tables; search would be a new feature                                                                                                                                                         | `api.ts` `this.all`                                        |
| G-9  | **Checks and stories.** Staff and request stories and the `sign-in` journey find entries by role `article`; `reopen-journey` finds `section` by heading. The forced-colours edge check does not cover `portal.module.css` `.cards`. Change selectors without weakening, add the edge check, show it failing; emails in stories stay invented     | `staff.stories.tsx`; `sign-in.spec.ts`; `look-checks.ts`   |
| G-10 | **Emails stay where they are**: as text on the two pages; not in addresses, `title`, button names, live announcements, the browser console                                                                                                                                                                                                       | `holder-details.tsx`; app invariant 8                      |

Order of work: the decision form stands on the complaint page that 10c-3 (todo) rearranges, and 10c-2 is not committed. State which page the form is judged on, and do not edit `complaint-card.tsx` layout here.

Existing behaviour, backlog unless the human asks (not a change of look): Escape or "Cancel" closes a window while its request runs, and the late answer then closes whatever window is open by then (`staff-pages.tsx` sets `dialog: undefined` without comparing the ID); collapsing and reopening a review while it is being sent allows a second send, which the server refuses as already decided, so the approver is told that someone else decided.

A change in `packages/ui` needs the whole story suite. The project has no CI, so story and journey runs need local evidence.

## 5. Exploratory charters

1. Explore "Access requests" with two namesakes, several reviews open, a second approver deciding one of them and a return to the window, to discover an approval or rejection that reaches another person than the one looked at.
2. Explore "Staff" with sixty accounts, long names and emails, at 1024 to 1280 px and on a phone by finger, to discover buttons of one row read or pressed as those of the next, and a lost place after an action.
3. Explore approve, reject, block, role and "Save" of a decision with a slow or lost connection, double press, Enter held, Escape, turning the phone and collapsing while sending, to discover a second request, a lost message or a window closed for another person.
4. Explore the decision form with many similar photos, a video, a file still processing, hidden evidence of an earlier closing and a complaint rejected meanwhile, to discover a choice made for the wrong file or a begun decision that disappears.
5. Explore all three with a keyboard and a screen reader, window by window and into "Try again", to discover repeated "Block" or "Review" with no name, a focus on the page body, or a result that is not announced.
