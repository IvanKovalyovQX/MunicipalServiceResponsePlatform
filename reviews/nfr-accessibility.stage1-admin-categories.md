# Accessibility pass: stage1-admin-categories (round 1)

**Verdict: ACCEPTED. Blockers: 0. Majors: 0. Minors: 7.**

Standard: WCAG 2.2 A and AA. Scope: the new screens of the admin panel (`risk.md` 4, `test-plan.md` 7.2, AC-NFR-01, `spec.md` 4.4, help of 5.8). Portal and resident site not tested. Environment: acceptance copy k (panel :4775, control :4790), headless Chromium, 2026-12-26.

## AC results

| AC | Result | Evidence |
|---|---|---|
| AC-NFR-01 | PASS, with minors 1-7 | Below. "Story axe" was not rerun; axe 4.14.1 was run on the real pages instead |

## What was checked

- **Keyboard:** sign-in, code and recovery screen, cities, category list, add, edit, disable, enable, delete. Logical tab order; 3px focus outline (#0f5a63) on controls. Dialogs take focus on the title, Escape closes them. Tab past the last control of a modal dialog passes through the browser/body and returns (native `<dialog>`), the page behind is not reached.
- **Focus return:** Escape and Cancel path returns to the opener (add, disable, delete); save returns to "Edit: ..."; add returns to "Add category"; disable, enable, delete and "already gone" put focus on the H1; "Changed meanwhile" returns to "Edit: ...".
- **Announcements:** field errors are linked by `aria-describedby` with `aria-invalid`, first invalid field takes focus, a repeat is announced by the assertive region; duplicate name at the field; wrong password `role=alert`; "Too soon" is an alert that takes focus; done, "changed meanwhile" and "gone" messages are in a `role=status` region that is always present; load error `role=alert` with "Try again", focus stays at the content place after retry. Row buttons name their category. Cards are articles labelled by H2.
- **Titles and language:** title and `html lang` follow uk/en on the screens sampled; focus goes to the H1 after navigation.
- **Texts:** sampled texts match 4.4 (field errors, hint, last enabled, disable, delete, done, too soon, changed, gone, no access, setup, idle).
- **Colour:** state is written as text (Enabled/Disabled); field errors have text; pressed language has `aria-pressed`, fill and weight.
- **axe (wcag2a/aa, 21a/aa, 22aa):** no violations on list (uk), disable dialog, add dialog with errors, sign-in, 2FA code, setup needed, no access, cities, idle warning.
- **Reflow and targets:** no horizontal scroll or clipped text at 360, 640x400 (200% of 1280) and 320 px on the list and add/edit/disable/delete dialogs in both languages, with 80-character unbroken names; text spacing override at 360 px; cities and sign-in at 320 px. No target under 24x24. Dialogs scroll vertically.
- **Idle warning:** `alertdialog` with the text in the description, focus on its title over an open add dialog; "Stay" and Escape return focus to the field, the draft is kept.
- **Last enabled category:** warning shown (list response reduced to one enabled category in the browser only).
- **Help** `docs/help/{uk,en}/categories.md`: one H1, H2 sections, a table with headers; same content in both languages; button names, the 10 seconds, limits and last-category warning agree with the screens. The Disable, Edit and Delete steps do not name their buttons (Add and Enable do); wording suggestion only, not counted.

## Findings (all minor)

"Shared" means the component existed before this slice.

1. **Pressing Escape twice while a request is pending hides the dialog for good** (WCAG 2.1.1, 4.1.3). Shared `packages/ui/src/dialog.tsx`; the pending guard is new in `screens/confirm-dialog.tsx` and `screens/category-form.tsx`.
   Reproduce: open "Disable", press Disable, make the answer slow and failing (503 after 3 s), press Escape twice. One Escape: the dialog stays and shows the error. Two: the browser closes the native dialog, `close()` ignores it because `form.pending`, and React keeps it mounted (`dialog` in DOM, not open). The error is never seen or announced, and every "Disable" button then does nothing until a reload (or until another kind of dialog replaces the state). From the code the same happens to add/edit (Add and all Edit buttons) and delete, where a slow "could not check" is the likeliest trigger; only disable was reproduced. A successful answer recovers by itself. No data loss, so minor.
   Fix: in `Dialog`, call `showModal()` again if `onClose` left it mounted, or let the screens unmount on a native close.
2. **A general save error pushes the focused "Save" out of view** (2.4.11, 2.4.7). New form on shared `Form`. At 360x640, stop `catalog-service`, Edit, Save: the alert is inserted at the top of the dialog and the focused button moves to y=673, below the window. The alert itself was visible and announced. Fix: pass `failureText` so the alert takes focus, as the delete dialog does.
3. **An "Enable" failure is shown far off screen** (usability; announced, so no strict 4.1.3 failure). New. At 360 px, "Enable" on a lower card with `catalog-service` stopped: the message is at y=-1714, nothing changes near the focused button. A successful edit also reports above the list, out of view. Fix: scroll the notice into view or focus it.
4. **Confirmation and hint texts are not the dialog's description** (1.3.1, best practice). Shared `Dialog` (only `warning` is linked). Focus starts on the title and Tab goes to "Cancel", so a screen reader user may pass the category name, the "last enabled category" warning, or the edit hint. Fix: `aria-describedby` for these paragraphs.
5. **Fields for the other language have no `lang`** (3.1.2 AA). New. "Name/Examples in Ukrainian" in the English panel and "in English" in the Ukrainian panel are read with the wrong voice. Fix: `lang` on the four inputs (`TextField` needs the prop).
6. **Waiting on Save, Disable, Delete, Enable is not announced** (4.1.3). Shared `Button`: `pending` sets only `aria-busy` and `aria-disabled` with the same text, dimmed. Loading messages also appear together with their `role=status` region (shared `StateMessage`), so they may not be read.
7. **Title repeats itself while loading:** "Панель адміністратора – Панель адміністратора" on first load (2.4.2). New use of shared `PageLayout`.

## Not checked

- No real screen reader (VoiceOver, NVDA); announcements were judged from the DOM and ARIA.
- Chromium only; no forced-colours mode; zoom emulated by window width, not browser zoom.
- Contrast relies on axe and the colour tokens, not on a separate measurement of focus rings and borders.
- Not exercised: the non-extendable session warning, the "session expired" notice after the end of a session, a successful recovery-code sign-in, rate-limit messages, the department loading error inside a dialog.
- Stories and their axe run were not rerun.

## Test data

Own categories ("X1 ...") were deleted; no X1 row remains. `catalog-service` was started again, nothing is stopped, the session warning setting is normal.
