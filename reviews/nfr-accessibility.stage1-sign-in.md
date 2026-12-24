# NFR acceptance: accessibility, stage1-sign-in

**Current verdict (after round 3, below): ACCEPTED, 0 blockers. F1, F2 and F4 are fixed; F3 stays open (Low). No real screen reader was used.**

**Round 2 verdict: REJECTED, 2 blockers: F4 (new) and F2 (awaiting the human). F1 fixed.**

**Round 1 verdict: REJECTED, 2 blockers.** Both fail AC-NFR-05. F1 needs a code fix. F2 needs a human decision (fix or waive).

Target: WCAG 2.2 AA, `uk` and `en`. Environment: acceptance copy "d" (citizen web :4873, portal :4874), headless Chromium from Playwright, axe-core from the repository (tags wcag2a to wcag22aa and best-practice). Focus list: `risk.md` 2.3.

## AC results

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-01 (language) | PASS | With no saved language, the resident registration page and portal `/sign-in`, `/request-access`, `/forgot-password` opened in `uk` with `lang="uk"`. A switch to `en` on the resident pages changed text, title, `lang` and already shown field errors, and survived a reload. The public screens at 320 and 360 px had matching `lang` in both languages. Portal signed-in screens were checked in each language by preset, not by switching. |
| AC-NFR-02 (emails) | PASS | The eight types of spec 4.8 were seen in `uk` and `en`, with subject, body and HTML `lang` in that language, a plain-text part and descriptive link text where there is a link. No mixed-language text. |
| AC-NFR-03 (360 px) | PASS | No horizontal scroll or clipped control at 360 px (mostly also 320 px): public screens of both apps, request form with unit list, recovery codes, home, staff list, role, unblock and 2FA reset dialogs. Gaps are listed under "Not covered". |
| AC-NFR-04 (keyboard) | PASS | Register, confirm, sign in, recover (new password set), delete account, request access, approve, reject, set up 2FA, save recovery codes, change role, block, unblock and reset 2FA completed with Tab, Shift+Tab, Enter, Space and Escape. Focus was visible and the order logical. Dialogs take focus on their title, Escape and Cancel return it to the opener, and page changes move it to the `h1`. Limit: native `select` values were set programmatically. |
| AC-NFR-05 (A/AA, labels, errors, paste) | FAIL | axe: 0 violations and 0 incomplete on every scanned page and dialog. Fields have labels; errors are tied by `aria-describedby` and `aria-invalid`. Fails on F1 and F2. The screen reader part is NOT RUN. |

## Findings

### F1. A field error is not announced when focus is already in that field (Medium, blocker)
- WCAG 4.1.3 Status Messages (AA). Related: 3.3.1.
- Reproduce: open citizen web `/forgot-password`, Tab to Email, press Enter with the field empty.
- Evidence: focus stays on the input. The error "Fill in this field." appears and is linked, but the page has 0 `role="alert"` or `role="status"` regions. On `/register` (Enter in the empty email field) the error paragraphs have no role and no live ancestor.
- Cause: `useForm` (`packages/ui/src/app/use-form.ts`) announces only by focusing the first `[data-invalid]` control, which does nothing if it already has focus. `Notes` (`packages/ui/src/fields.tsx`) renders the error with no live semantics. By code, this applies to every form built on them.
- Fix: put the error text into a live region that already exists (a form-level summary or a persistent region per field), keeping the focus move. Add a story test for Enter in the invalid field.

### F2. The staff session ends after 30 idle minutes with no warning or way to extend it (Medium, blocker until decided)
- WCAG 2.2.1 Timing Adjustable (A).
- Reproduce: sign in as an approver, open a request and change role and units, advance the clock 29 minutes, then past 30, and press Approve.
- Evidence: no warning, dialog or status at 29 minutes. After the limit the portal goes to `/sign-in?...&notice=expired`. Typing and reading do not count as activity (spec 5.6: idle time is measured from the last protected request).
- What works: the notice explains the expiry, and after password and app code the chosen role and unit, or the open dialog, are restored. Nothing is submitted by itself.
- Judgement: SC 2.2.1 applies. Both limits (30 minutes idle, 12 hours absolute) are under the 20-hour exception. Keeping the draft does not satisfy it: the user cannot turn off, adjust or extend the limit, and the draft lives only while the tab stays open. Only the "essential" exception could cover it, and I found no recorded decision of that (DF-03 sets the timeout only). The resident 30-day session is outside the criterion.
- Fix: warn before the idle limit (at least 20 seconds, preferably 2 minutes) with an accessible "Stay signed in" action that makes a protected request. The 12-hour limit cannot be extended this way, so the human should record whether it is essential; alternatively record a waiver for both.

### F3. Status notices inserted together with their live region may not be announced (Low, not blocking, not verified)
- WCAG 4.1.3 (AA), risk only.
- Where: "sent again" on `/check-email` and the session-expired notice on portal `/sign-in`. `Alert` (`packages/ui/src/alert.tsx`) mounts `role="status"` already filled, which some screen readers skip. In the expired case focus moves to the `h1` and the notice follows it in reading order.
- Fix: keep an empty status region mounted and put the text into it, as the Diia message on `/sign-in` does.

## Other checks (focus list)
- `autocomplete`: `email`, `current-password`, `new-password`, `name`, `one-time-code` (numeric input mode). The recovery code field is `off`. No paste blocking seen in the source; a real paste and a password manager were not exercised.
- Titles are per screen ("screen – application") and follow the language.
- 2FA setup shows the key as text beside the labelled QR code. Recovery codes are a labelled list of text.
- Result notices after approve, reject, block, unblock, role change and 2FA reset take focus and name the person.
- Text spacing override (SC 1.4.12) on the request list at 320 px: no overflow or clipping.
- Reflow at 320 px covers 200% and 400% page zoom for the screens measured there.
- Target size: the targets under 24 px high that the script found are standalone text links; they meet 2.5.8 through the spacing exception.
- Contrast: axe found no failures; input borders and focus outline were clear in screenshots.
- Advisory, not a WCAG failure: `body` sets `font: 16px/1.5` (`packages/ui/src/tokens.css`), so a browser default font size preference does not scale body text. Use `1rem`.

## Not covered
- Real screen reader (VoiceOver, NVDA, TalkBack): NOT VERIFIED, including sign-in and 2FA.
- Real browser zoom, text-only zoom, Safari, Firefox, touch devices, forced colours.
- Successful copy to clipboard (headless Chromium refused it; the failure message was shown).
- Narrow width: reject dialog, account page and delete dialog, 2FA setup with QR code, and an open request card without the text spacing override.
- Google sign-in flow (stand-in page), map screens beyond the shared header, expired or used link screens, rate-limit and outage error states.
- axe on stories (run elsewhere).

## Notes
- One run did not receive the second confirmation email within 60 s after "Send again"; the rerun did. Cause not investigated.
- The clock of copy "d" was advanced and then reset. Test accounts with the `a11y` and `m-` prefixes remain.
- Scripts and screenshots: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/accessibility/`. Some screenshots and `staff2.json` there hold the 2FA key or recovery codes of a disposable test account; the guard did not allow deleting them.

## Round 2

Scope: retest of F1 and of the body text change to `1rem`, on acceptance copy "f" (citizen web :5373, portal :5374), headless Chromium. Only invalid forms were submitted, so no email was needed. F2 (awaiting the human) and F3 (open) were not retested.

**F1: FIXED. New finding F4 (blocker), caused by the text size change.**

### F1 retest: PASS
Checked in `uk` and `en` at 360 px on `/forgot-password`, resident `/sign-in`, `/register`, `/request-access` and the portal `/sign-in`.

| Check | Result |
|---|---|
| Enter in the already focused invalid field | The error text is put into the form's `aria-live="assertive"` region |
| Same error a second time | Region is emptied, then filled again in the next animation frame |
| Submit from the button, focus moves to the field | Region stays empty, so no double announcement |
| Unit checkbox group, Enter twice | Announced both times |
| Language switch (on `/forgot-password`) | Region is cleared; no text in the old language remains |
| Region | One per form, 1×1 px and clipped, no `tabindex`, not reached by Tab, no overflow at 360 px |
| axe on the five forms with errors | 0 violations |

This is DOM behaviour. Speech output with a real screen reader is NOT VERIFIED.

### Text size retest

On the public screens of both apps (with and without field errors), 2FA entry, home, requests and staff list, at 360 and 1280 px with root 16 and 24 px (signed-in screens at 360 px and 24 px only): no horizontal scroll, and no clipped or overlapping control except F4. The only automated hits were unit checkboxes scrolled out of their list box (false positives). Body text follows the root size. The automated layout check compared control boxes and did not catch F4; a screenshot did.

### F4. Unit names overlap each other when text is enlarged (Medium, blocker, new)
- WCAG 1.4.4 Resize Text (AA).
- Reproduce: portal `/request-access` at 360 px, set the root font size to 20 px or more, choose role Executor and a city.
- Evidence: text of neighbouring rows overlaps and is unreadable.

| Width, root size | Worst overlap `uk` | Worst overlap `en` |
|---|---|---|
| 360 px, 16 px (also 320 px) | 0 | 0 |
| 360 px, 20 px | 8 px | 8 px |
| 360 px, 24 px | 47 px | 16 px |
| 360 px, 32 px (200%) | 104 px | 63 px |
| 1280 px, 24 and 32 px | 0 | 0 |

- Screenshot: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/accessibility/r2-p-request-uk-360-24.png`.
- Cause: `.options` (`packages/ui/src/form.module.css`) is a grid with `max-height: 20rem` and a scroll. Its rows stay near the `min-height` of `.check` (44 px) instead of growing with wrapped text. It shows now because body text scales with the root size.
- By code, the same component is used in the approval card and the role dialog; those were not reproduced.
- Fix: add `grid-auto-rows: max-content` to `.options`. Injected into the page as a trial, it gave 0 overlap at 360 px with 16, 24 and 32 px. Add a story at 360 px with a large root size.

### Round 2 AC status
- AC-NFR-05: F1 no longer fails it. It still fails on F2 until decided, and on F4 (AA). The screen reader part is NOT RUN.
- AC-NFR-03: PASS at the default text size. F4 appears only with enlarged text.
- The round 1 advisory about `16px` body text is resolved.

### Not covered in round 2
- Real screen reader, real browser text settings or zoom (root size was set by script), Safari, Firefox.
- Resident account page (no resident exists and registration needs email), dialogs and the open request card, recovery codes, 2FA setup, the 2FA code field announcement.

Scripts: `reviews/acceptance-state/stage1-sign-in/a11y-f1.mjs`, `a11y-layout.mjs`, `a11y-units.mjs`, `a11y-units-fix.mjs`. The clock of copy "f" was moved forward by about a minute for the app codes.

## Round 3 (Change 1)

Scope: retest of F2 (session warning, DF-33), AC-88, AC-89, AC-NFR-03 and 05 for the new screens, and the changed refusal on the resident sign-in page. Acceptance copy "b", headless Chromium, browser and server clocks advanced together.

**F2: FIXED. F4: FIXED. No new blocker.** DF-33 records the 12-hour limit as a deliberate exception to WCAG 2.2.1. The idle limit is announced 5 minutes ahead and can be extended any number of times with one action.

### AC results

| Criterion | Result | Evidence |
|---|---|---|
| AC-88 | PASS | No warning at 24 min; warning at 25 min saying the session ends in 5 min. Focus goes to its title. Escape the first time and "Stay signed in" the second close it, and focus returns to the reject reason field with its text unchanged, under the still open reject dialog. After a choice there is no warning 20 min later and a new one at 25 min. Without a choice the portal goes to sign-in with the explanation. Screen reader announcement not heard (see below). |
| AC-89 | PASS | Unused tab shows no warning 26 min after its last action while the other tab was used 6 min before. About 5 min before the 12-hour limit: "cannot be extended", only "I understand", no offer to extend. |
| AC-NFR-03 (new screens) | PASS | Warning at 360 px and 320×256 (400% zoom): no sideways scroll. Sign-in refusal at 360 px: no overflow. |
| AC-NFR-05 (new screens) | PASS except the screen reader part, which is NOT RUN | axe 0 violations: idle warning `uk` and `en`, final warning `en`, ended page `en`, resident refusal `uk` and `en`. |

### Session warning
- Accessibility tree (`en`): role `alertdialog`, name "Are you still here?", description "There has been no activity for a while, so the session ends in 5 min."
- Keyboard: Tab and Shift+Tab move between the button and the browser's own controls only, never into the page or the dialog below. Focus is visible.
- Over another dialog: opens on top of the reject dialog; closing returns focus into that dialog. Without another dialog, focus returns to the button that had it.
- 200% text (root 32 px, 360 and 1280 px) and 400% zoom: the dialog scrolls inside itself where needed, and Tab brings the button into view.
- "Stay signed in" with the server unreachable: the dialog stays, shows the error in an alert, and stays open after two presses of Escape.
- Final warning: Escape closes it and focus returns to the previous button.
- Contrast: axe found none failing. Text `#17303a` on white and the white-on-`#0f5a63` button are well above 4.5:1.
- After the end: sign-in page, focus on the `h1`, message "Your session has ended...", with the kept-decision sentence when there was one.

### Resident sign-in refusal
- The `role="alert"` holds the message and the link "Send the confirmation email again" (`uk`: "Надіслати лист для підтвердження ще раз"). Focus stays in the password field; the link is two Shift+Tab presses back.
- Underlined, `#0f5a63` on white, at least 24 px high, no overflow at 360 px, axe 0.
- Link purpose is clear. Advisory, not a failure: the text reads as an immediate send, but the link opens `/check-email`, where the address must be entered again. "Get a new confirmation email" would describe it better.

### F4 retest: PASS
`.options` now has `grid-auto-rows: max-content`. Overlap of unit names on `/request-access` at 360 px: 0 px at root 20, 24 and 32 px in `uk`, and at 32 px in `en`.

### Still open
- F3 (Low, not verified): the session-ended notice is still a `role="status"` mounted already filled.
- Advisory: the sentence "Your unfinished decision is kept..." in the warning is not part of the dialog's description, so it may not be read when the dialog opens.

### Not run in round 3
- Real screen reader, so announcement of the warning, the ended message and the refusal is not verified. Real browser zoom or text settings, Safari, Firefox, touch.
- Final warning: in `uk`, at 360 px, at 200% text and at 400% zoom (same component as the idle warning).
- A background or sleeping tab, a clock set back, and the warning over the block, role or 2FA reset dialogs.
- Following the refusal link. F1 was not retested.

### Notes
- Scripts: `reviews/acceptance-state/stage1-sign-in/a11y-warn.mjs`, `a11y-rest.mjs`, `a11y-final.mjs`, `a11y-signin-probe.mjs`. They are not in `accessibility2/` as asked, because the guard blocks writes outside `reviews/`. Screenshots are in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/accessibility2/`. The round 2 scripts are no longer in that folder of `reviews/`.
- `a11y-final.mjs` stops at its 12-hour part because of a script error (the idle session had already expired); `a11y-rest.mjs` covers that part.
- The first helper sign-in timed out once before any clock move; a probe and the reruns signed in. Cause not investigated.
- The clock of copy "b" was already about 12 hours ahead at my first reading. My runs moved it much further and I did not reset it.
