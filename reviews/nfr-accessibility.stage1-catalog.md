# Accessibility pass: stage1-catalog

**Verdict: ACCEPTED** (0 blockers, 4 minor or moderate findings)

## Scope
- Target: WCAG 2.2 AA, `risk.md` section 3.2, AC-NFR-04, -05, -06.
- Environment: local acceptance copy `d`, headless Chromium (Playwright), axe-core from the repository (tags A and AA).
- Screens: access request form, request approval, staff list, role dialog, home page. `uk` at 360 px and `en` at 1280 px.
- Method: keyboard, accessibility tree, axe, screenshots, and the code of the changed screens. The two languages were each run at one width, not at both.

## Acceptance criteria

| ID | Result | Evidence |
|---|---|---|
| AC-NFR-04 | PASS for the screens reached | With district E hidden, unit marks, hint, errors and "could not be loaded" texts appeared in the chosen language; unit names followed the language; no keys or mixed language seen. "Unknown unit" (AC-25) was not reproduced live. |
| AC-NFR-05 | PASS | See below. |
| AC-NFR-06 | PASS with one gap | `scrollWidth` equalled the viewport at 360 px on the five screens, including the unknown state. At 320 px with a very long unit name and WCAG text spacing: no overflow on the form, staff dialog, request card and home page. "Unknown unit" labels were not checked live. |

### AC-NFR-05 evidence
- Accessible name is "Дорожня служба, Східний район (неактивний)" / "Road service, East District (inactive)". The mark is text.
- Role dialog: focus starts on the title; the inactive checkbox is reached by Tab with a 3 px outline; Space unticks and reticks it; it stays offered while the dialog is open; Escape returns focus to "Change role".
- The fieldset of the role dialog has `aria-describedby` pointing to the hint about the inactive unit, before anything is unticked.
- Saving without the inactive unit by keyboard: focus moves to the status message "Changes saved: Executor A.", and the card lists only the remaining unit.
- Approving a request with the inactive unit by keyboard: focus lands on the first checkbox, which is described by the error. A second submit does the same.
- All units unticked and saved: focus lands on a checkbox described by "Choose at least one unit."
- Access form: "no units" and a mocked server refusal of `unitIds` both move focus to a checkbox with the error.
- Pending: the submit button keeps focus, has `aria-disabled` and `aria-busy`; a second Enter on the access form sent no second request.
- axe: 0 violations on every state scanned (home, staff list, role dialog, dialog error, request card open and in error, access form errors, unknown states on the form, dialog and request card).

## Findings

### A1. Focus is lost after "Try again" for units (moderate, WCAG 2.4.3)
- Steps: stop `catalog-service`; on the access form choose Executor and a city (or open a request card); Tab to "Try again" and press Enter.
- Actual: focus goes to `body`, and stays there when the retry fails again and the button returns. On the access form it also stays on `body` when the retry succeeds, with nothing in a live region.
- The role dialog is less affected: focus goes to the dialog title.
- Cause: `packages/ui/src/app/loadable.tsx` replaces the error block, and with it the focused button, with the loading message. The component is shared; the unit states make it appear in these forms.
- Fix: keep the button mounted and busy while retrying, or move focus to the unit group afterwards.

### A2. The unavailable button does not say why (minor, related to WCAG 3.3.2)
- Steps: as above, Tab to "Save changes" or "Approve".
- Actual: the button is focusable and `aria-disabled="true"`, but has no description of the reason ("Approve" is described only by the person's name). Enter does nothing and announces nothing.
- Fix: add the ID of the "units could not be loaded" text to `describedBy` while `unavailable`.

### A3. "Units could not be loaded" is not announced or tied to the group (minor, WCAG 4.1.3, risk 3.2 item 4)
- Actual: the text is a plain paragraph inside the fieldset. The live alert says only "The service is temporarily unavailable. Try again a little later."
- Fix: make the paragraph part of the fieldset description, or give it `role="status"` in a region that is already present (`assignment-fields.tsx`).

### A4. A refused unit gives a generic error (minor, WCAG 3.3.3)
- Steps: approve a request that holds an inactive unit.
- Actual: "Перевірте це значення." / "Check this value." It does not say that the inactive unit is the reason, or to untick it. Focus goes to the first checkbox, not the inactive one, and no checkbox has `aria-invalid`.
- The AC-NFR-05 wording is met. Fix: a specific text for this reason, and `aria-invalid` on the marked control in `packages/ui/src/fields.tsx`.

## Stories (risk 3.2 item 5)
Stories for inactive, unknown, refused and not-loaded states exist in `home`, `staff`, `requests` and `request-access` story files. This was read from the source; Storybook tests were not run.

## Not checked
- A real screen reader (VoiceOver, NVDA): announcements are inferred from the accessibility tree and live regions.
- "Unknown unit" labels after the catalog database is recreated (AC-25).
- Real browser zoom (320 px reflow used instead), forced colours, touch, browsers other than Chromium.
- Both widths for each language; maps and the citizen application (out of scope).

## Data and environment
- District E was hidden and is `ACTIVE` again. The units of `ex-a` were restored (both `ACTIVE`). The two test access requests were rejected. Audit records of these actions remain.
- `catalog-service` was stopped and started, `identity-service` restarted; gateway, catalog and identity answered 200 afterwards.
- Two recovery codes of copy `d` were used (`pa-a`, `ex-a`).
- Scripts, screenshots and two browser session files (`pa.json`, `ex.json`, test-account cookies) are in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/a11y3`. The pipeline guard later blocked writing there as outside this agent's allowed paths. The earlier shell heredoc writes had not been blocked. After the block no further scripts were written there, and the remaining checks ran as inline code. The session files should be deleted by someone allowed to.
