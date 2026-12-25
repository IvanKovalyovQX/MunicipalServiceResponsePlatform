# Code review: stage1-queue, part B (portal screens), product code, round 1

**Verdict: CHANGES REQUESTED.** Blockers: 0. Major: 2. Minor: 7.

Scope: uncommitted changes against HEAD in `apps/service-portal/src/**` (without stories, specs and story-kit), `apps/service-portal/vite.config.ts`, `package.json`, `packages/ui/src/**` and `apps/citizen-web/src/**`.

All findings come from reading the code. Nothing was reproduced in a browser.

## Major

### CB-1. The transfer form shows one category or district and sends another
- **Where:** `apps/service-portal/src/complaints/place-fields.tsx:44-74` (`withPresent` adds only the card's own value), with `use-actions.ts:182-184`.
- **Scenario:** EX1 chooses category X in "Transfer". X is disabled meanwhile. Sending answers 422 `CATEGORY_DISABLED`, the category list is read again, and X is no longer an option. The form still holds X. A React `<select>` whose value matches no option selects the first enabled option, so the field now shows, for example, "Roads" beside "This category is no longer available. Choose another one.". Sending again sends X and is refused again. If the person wants "Roads", it already looks chosen, so no change event comes; they must pick something else and then go back.
- The same happens when a kept draft is reopened after its category was disabled, or its district is no longer listed.
- **Impact:** the documented recovery path for "Transfer refused" (spec 4.10) misleads every time it is used. The server refuses a disabled category, so nothing wrong is saved.
- **Confidence:** high. The fallback is in `updateOptions` of the installed react-dom 19.3.1. `ReasonField` (line 104) and `FilterPanel` (lines 67-78) already guard against this; `PlaceFields` does not.
- **Fix:** when the held value is not among the options, show an empty choice with a placeholder and require a new one, as `ReasonField` does.

### CB-2. After a conflict, the form keeps a district or category that the person never chose
- **Where:** `apps/service-portal/src/complaints/use-actions.ts:155-163`; it is not undone at `171-181`.
- **Scenario:** a complaint is in category C1, district D1. PA-A opens "Transfer" and changes only the category to C2. Another admin transfers the complaint to D2. PA-A sends: `placeOf` writes D1 into the form as if it had been chosen, and the answer is 409 `VERSION_CONFLICT`. The card is read again and shows D2, but the form now holds D1. PA-A sends again and the complaint goes to C2 **and back to D1**, which undoes the colleague's transfer and may choose the wrong unit.
- **Impact:** wrong routing is saved. The field does show D1, but nothing says that it differs from the present district.
- **Confidence:** high on the mechanism. It needs two people working on one complaint.
- **Fix:** keep the explicit pair only while `sentVersion` is set. After a definite answer, restore the values the person had before sending (empty means "keep the present one").

## Minor

### CB-3. The confirmation window can send a version the person has not reviewed
- **Where:** `use-actions.ts:153-154` (`card.version` is taken when the request is sent), `refresh.ts:9-19`, `action-form-view.tsx:80-92`.
- **Scenario:** PA-A opens "Reject complaint No. N?" and switches to another window. Meanwhile a colleague takes or transfers the complaint. On return the card is read again behind the modal window without any message. "Reject" is sent with the new version and succeeds, so the "changed" message of B-12 never appears. Rejection is final.
- **Confidence:** high on the mechanism; the situation is rare.
- **Fix:** remember the version when the window opens and send that one, or close the window with the "changed" message when `card.version` changes.

### CB-4. The focus is lost when a card stops being available on refresh
- **Where:** `apps/service-portal/src/complaints/complaint-card.tsx:79-88`.
- **Scenario:** EX1 presses "Refresh" on a complaint that was transferred to another unit. The answer is 404, `card` becomes undefined, and the focused button is removed. The focus falls to the page body and nothing is announced. The same happens when the refresh on return removes a focused "Take" button or form field.
- **Rule:** AC-NFR-03 ("never left on the page body"), AC-NFR-04.
- **Confidence:** high.
- **Fix:** after such a change, if `document.activeElement` is the body, move the focus to the heading or to the "not available" text.

### CB-5. "Your session has ended" is still shown after signing in again
- **Where:** `use-actions.ts:171-181` (the 401 is stored as `form.error`), `action-form-view.tsx:116-120`.
- **Scenario:** EX1 sends a form after the session has expired. He signs in again and returns to the card. The open form shows "Your session has ended. Sign in again.", and this alert also asks for the focus on mount, competing with the page heading.
- **Rule:** AC-61 (the form is as it was left), AC-NFR-03.
- **Confidence:** high for the stale text, medium for which element ends up with the focus.
- **Fix:** do not store a 401 in the form; the sign-in page already explains it.

### CB-6. A file that disappears while processing stays "Processing" for ever
- **Where:** `packages/ui/src/complaints/draft-files.ts:210-212`.
- **Scenario:** a file in the closing form is being processed. It is removed in another tab, or EX2 signs in on this tab and the next state request, made with EX2's session, answers 404. The watch ends silently. The file keeps the state "processing", is never marked as stalled, and gets no "Check again". "Mark as resolved" stays unavailable with "Wait until every file is ready.". In the second case EX1 signs in again and finds the form stuck although the file may be ready.
- The comment there says that sending will name the file. That holds for the resident's form, but closing cannot be sent until every file is ready.
- **Confidence:** high. The way out is "Remove" and a new upload.
- **Fix:** on 404, mark the file as stalled (so "Check again" appears) when `giveUpMs` is finite, or give it a failed state.

### CB-7. Files of one unfinished closing are offered, and can be deleted, in another
- **Where:** `apps/service-portal/src/complaints/evidence-field.tsx:41-48, 89-97` (`used` covers only this form).
- **Scenario:** EX1 has ready files in the closing form of P1 and opens the closing form of P2. The files of P1 are listed under "Your earlier files" without a name. "Remove" deletes them on the server, while the form of P1 still shows them as ready. Closing P1 then fails with "The file ... is no longer available".
- **Confidence:** high. The refusal names the file, so it can be repaired by uploading again.
- **Fix:** leave out files that are in the person's other drafts (`work(me.id).complaints`).

### CB-8. The previous person's unfinished work still causes messages for the next one
- **Where:** `apps/service-portal/src/work.tsx:66-73, 85`; used in `sign-in-pages.tsx:35-39`.
- **Scenario:** EX1's session ends with a typed comment, and EX2 signs in on the same tab without opening a form. EX1's work is still in memory (intended, no content is shown). But when EX2 closes the tab, the browser warns about unsaved changes, and when EX2's session expires, the sign-in page says that unfinished work is kept. EX2 has none.
- **Confidence:** high. No text or file is exposed.
- **Fix:** clear the work when another person has signed in, or compare the owner with the signed-in person in both places.

### CB-9. A year with five digits replaces the whole filter panel while typing
- **Where:** `apps/service-portal/src/complaints/filters.ts:17-21`, `complaint-list.tsx:44-58`, `filter-panel.tsx:143-159`.
- **Scenario:** in a date field that accepts longer years (Chrome does without `max`), the person types one digit too many. The value `20261-03-04` goes into the address, `readFilters` returns null, and the panel with the focused field is replaced by "The filters in the address are not valid.". The focus is lost, and "Clear filters" drops all other filters too.
- **Confidence:** medium, not tried in a browser.
- **Fix:** set `max="9999-12-31"` on the date fields, or do not put an invalid day into the address.

## Checked, no finding
- **Return address:** `toPortalPath` accepts only the portal's own origin, known sections and card addresses. `//host`, `/\host` and dot-segment forms become `/`. The "Back to the list" address from the history state passes through it too.
- **Repeats:** the first `version` is kept after a network error or 5xx, survives 401, 429 and `CSRF_REJECTED`, and is dropped after a definite answer. A repeat stays possible when the action is not offered or the card is 404.
- **Late answers:** `settle` changes nothing once the work belongs to another person. Card and list keys contain the staff ID.
- **Refresh and a successful action:** a card request already on its way is cancelled before the card is read again.
- **Button availability:** comes from `actions` of the server; controller and platform admin get none.
- **Privacy:** no comment, file or complaint text is written to browser storage. The history state holds only the list address.
- **Texts:** I saw no hard-coded interface text in the new screens.
- **Resident app:** `storeFile`, `useFocusAfterWindow` and `toPaged` keep their behaviour after the move. New props of the shared components default to the old behaviour.

## Checks run
- `node .claude/hooks/guard.mjs verify stage1-queue`: criteria intact, exit 0.
- Reading of the diff and the new files, and of the installed react-dom and query-core sources for CB-1 and the refresh order.

## Not checked
- No tests, type check, linter, build or browser run, as instructed.
- Tests, stories, help articles, the pact and AC-to-test traceability (the other reviewer).
- Layout at 360 px and 200% zoom, contrast, and real screen reader output.
- Word-for-word comparison of the Ukrainian texts with spec 4.10.
- Whether file storage accepts uploads from the portal's origin (CORS): my search of the infrastructure files found no setting for it.
- Services, contracts and the gateway (part A), beyond what the spec says about their answers.
