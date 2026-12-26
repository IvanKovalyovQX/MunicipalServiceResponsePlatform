# Accessibility pass: stage1-admin-settings, round 1

**Verdict: ACCEPTED.** Blockers 0, majors 0, minors 2.

## Scope and method
The "Settings" page of a city in the admin panel and the link to it (AC-NFR-01; `risk.md` section 4). Target WCAG 2.2 AA.
Local disposable copy at `http://localhost:8775`, headless Chromium, keyboard only for the journeys, `uk` and `en`.
Window 360 x 640; also 320 x 640, 640 x 360 (equal to 200 % zoom of 1280 x 720) and 200 % root text size at 360 x 640.
Names and descriptions were read from Chromium's accessibility tree; announcements were observed as DOM changes in live regions; axe-core 4.14.1 (WCAG A and AA tags) was run on the live page.

How the states were produced:
- Real: saves, wrong values found by the page, 409 (save as root through the control page), general failure (`catalog-service` stopped).
- Stubbed in the browser only: network failure, server-returned field errors, failing reading after a save and "Try again", city found unknown by a save, stored values that are not whole days or MB.

The copy was reset at the end; no service is stopped.

## AC-NFR-01 (accessibility part)

| Check | Result | Evidence |
|---|---|---|
| Link reached and used by keyboard from the categories; four city links | PASS | Tab, Enter; focus on the screen heading; "Settings" is `aria-current=page`; each link 44 px high; current one bold and darker |
| Page title, language | PASS | "Settings: Test City – Admin panel", "Налаштування: Тестове місто – Панель адміністратора"; `lang` follows |
| Each field named with setting and unit | PASS | All seven, both languages, names equal 4.4 |
| Range hint announced with the field | PASS | Accessible description, for example "From 1 to 365."; the odd-value text is part of it |
| Error announced with the field | PASS | Description "From 1 to 90. Enter a whole number from 1 to 90.", invalid state set; empty field "Fill in this field." |
| Group sentence read with its group | PASS | Groups "Times", "Complaints", "Photos and video" carry their sentence as description; same in `uk` |
| Focus after a save (changed, unchanged; Enter and Space) | PASS | Screen heading; message in the window |
| Focus after a conflict | PASS | Screen heading; message in the window; typed value replaced by the current one |
| Focus after wrong values | PASS | First wrong field (page-found and stubbed server errors); typed text kept. Enter again in that field announces its error in an assertive region |
| Focus after a general failure | PASS | Stays on the pressed button or field, inside the window; alert in the window; typed values kept |
| Focus when the button is gone (failed reading, "Try again" success, unknown city) | PASS | Screen heading in all three; "Try again" that still fails also leaves the focus there |
| Messages announced | PASS (DOM) | Saved and conflict in a persistent `role=status`; failures in `role=alert` |
| Everything by keyboard | PASS | Order: all cities, four links, seven fields, Save, then the header; no trap. A second press while saving sends nothing (one PUT) |
| Focus visible | PASS | 3 px solid `#0f5a63` outline on each stop |
| 360 px, `uk` and `en`, no horizontal scroll (360 x 640 failed save) | PASS | `scrollWidth` 360 in all states; also 320 px |
| Contrast | PASS | axe: no violation on loaded, saved (`en` first run), wrong values, conflict, failure, failed reading. One "incomplete" colour check on the failure state (element overlapped); text `#17303a` / `#47606a` on light ground |
| Zoom 200 % | PASS | No horizontal scroll and nothing cut off at 640 x 360 or with 200 % text; wrong field, failure and save behave as above |
| axe A / AA on the page | PASS | No violations |
| New stories have no axe violation | NOT RUN | No test suites in this pass |
| Help files | NOT RUN | Outside this narrow scope; `docs/help/{uk,en}/settings.md` exist, content not read |

## Findings

### m-1 (minor): heading word breaks in the middle at 200 % text
- Reproduce: `uk`, 360 px, text size 200 %, open "Settings". The heading wraps as "Налаштуванн / я: Тестове / місто".
- Nothing is lost or hidden. Similar to departments B-10, there about dialogs.
- Suggested: `hyphens: auto` or a smaller heading size on narrow windows.

### m-2 (minor): at 200 % text the "Saved" message is only partly in the window
- Reproduce: 360 x 640, text size 200 %, press "Save" with the keyboard. Focus is on the heading; the message spans 568–762 px in `uk` and 513–659 px in `en`.
- The message is announced and starts inside the window, after the title and the four links. At normal size it is fully visible.
- Suggested: none needed now; backlog.

## Seen again, not repeated
The message of the last save stays above the form during a later wrong-value or failed save, including "Changed meanwhile ... Nothing of yours was saved" (backlog B-04). Waiting on "Save" is not announced (categories B-16). Neither is worse here.

## Still to be confirmed with a real screen reader (NVDA, JAWS, VoiceOver iOS/macOS, TalkBack)
- That the long group sentence is actually read on entering a group (support for a description on `fieldset` differs), and that its length is tolerable.
- That after a save or a conflict the message is heard although the focus moves to the heading at the same moment (polite region).
- That the alert of a general failure, inserted together with its text, is read, also when it repeats.
- That with two wrong values only the first is heard on focus; the second is found on reaching its field.

## Not covered
Sign-in and other pages; Firefox and WebKit; forced colours and reduced motion; physical devices and browser zoom (emulated by window and text size).

## Note on the run
Screenshots are in `/private/tmp/claude-501/s/779546237886/scratchpad/a11y-nfr/`. Early in the run helper scripts were written there with shell heredocs; when the pipeline guard blocked a shell edit, the remaining checks were run in the pass's headless browser tool instead.
