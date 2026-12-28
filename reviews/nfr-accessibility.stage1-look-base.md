# Accessibility pass: stage1-look-base (slice 10a), round 1

**Verdict: REJECTED.** Blockers 0, majors 1, minors 3.

Target: WCAG 2.2 AA. Own copy (87xx ports), Chromium of `@playwright/test`, headless, axe-core 4.14.1. Scripts, logs and pictures: `reviews/acceptance-state/stage1-look-base/nfr/`.

## Criteria

| Criterion | Verdict | Evidence |
|---|---|---|
| AC-NFR-01 contrast | PASS | No text under 4.5:1 on any measured page. Text under the pointer: lowest 6.57. Focus frame: 3 px, lowest 7.01 against its background. Field, secondary button and language switch border `#6f838a`: 3.97 on white, 3.63 on the page. Error red 7.58. Badge colours measured as specified (6.36 to 7.03). No icon under 3:1; list arrow visible. |
| AC-NFR-02 keyboard and screen reader | PASS (minor 2) | Tab order equals the visual order; residents' sign-in correct with Google on, off and arriving late (typed text and focus stayed). The heading takes the focus after client-side navigation. After a failed submit the focus goes to the first invalid field; hint and error are in `aria-describedby`. Icons and mark are `aria-hidden`; a status reads as its word; "Coming soon" is in a status region. VoiceOver speech: not mine. |
| AC-NFR-03 widths, languages, zoom, reflow | PASS | `uk` and `en`: pages before sign-in at 1280, 360, 640 x 480, 320 x 256 and 320 with text spacing; signed-in roles at 1280, 640 x 400 (200% zoom), 360 and 320 with spacing. No sideways scroll of a page, no clipped or covered text or control. The help table scrolls inside its own region. |
| AC-NFR-04 forced colours | **FAIL** (major 1) | Buttons, fields, badges, card, current page, chosen language, select arrow, checkbox, focus frame and QR (black on white in dark) are told apart, dark and light. The chosen tab is not. |
| AC-02 (large targets, not by colour alone) | PASS | Buttons, text, date and list-choice fields measure 44 px; checkbox rows 44 px. Error: 2 px red border plus bold message. Waiting button: opacity 0.6, progress cursor, keeps focus and frame. |
| AC-03 (not by colour alone) | PASS | Clock, tool, tick and cross, each with its word, for resident and executor, `uk` and `en`; "Priority" has flag and word and no pill. In forced colours badges keep an edge and Priority has none. |

axe: no WCAG violation. One best-practice item (`page-has-heading-one`) on the unknown-address page of the residents' site; that page's source is not changed by this slice.

## Defects

### 1. Major: in forced colours the chosen tab looks like the other tab (AC-NFR-04)

Where: residents' object window, tabs "Object history / My complaints" (`packages/ui/src/tabs.module.css`). These are the only `role="tab"` controls in the product.

Steps:
1. Sign in as a resident, turn on forced colours (dark or light).
2. Open a district, search for an address, open the object.
3. Look at the two tabs.

Actual: both tabs have a 3 px underline, because the system paints the `transparent` border of the unchosen tab. The only differences are weight 700 against 600 and two system colours of the underline (dark: `#ffffff` chosen, `#1aebff` not; light: `#000000` and `#37006e`), neither of which says which one is chosen. Pictures: `shots/tabs_fc_dark_en.png`, `shots/tabs_fc_light_uk.png`, `shots/fc_dark_res_object.png`.

Expected: the chosen tab differs from the others; the specification kept the underline as its mark.

Suggested fix:

```css
@media (forced-colors: active) {
  .tab:not([aria-selected='true']) {
    border-bottom-color: Canvas;
  }
}
```

Note on reading: AC-NFR-04 names "a tabbed admin page". The admin city sections are links, not tabs, and the current one is clear there (700 against 400). If the human takes the criterion to mean only those, this defect drops to a finding outside the criterion.

### 2. Minor: the lower side of the focus frame can fall outside the window after Tab

When Tab scrolls the page, the browser brings the control itself into view, not the 5 px of frame around it. Seen on residents' sign-in at 360 x 480 ("Sign in": frame ends at 485 of 480), request access at 1280 x 640 (645 of 640), recovery codes at 1280 x 800 (805 of 800). Three sides stay visible (`shots/edge_res_signin.png`). The frame's size and offset are as at `bc5cff7`. Fix: `html { scroll-padding-block: 0.5rem; }`.

### 3. Minor: the same inside the object window list

At 1280 x 800, tabbing through "Nearby" clips the lower 5 px of the frame at the window's scroll edge. A page that gets its new layout in 10b. Fix: `scroll-margin` on the list links.

## Observations, no defect counted

- In forced colours an invalid field has the same 1 px edge as a valid one (the second pixel is a `box-shadow`, which is dropped). The message below it still says what is wrong.
- Links inside unchanged pages are 18 to 24 px high (complaint numbers, "Back to the list", help links, "All help articles"). Not buttons or fields, and not on card pages.
- The first method of forced-colour pictures (`shots/fc_*`, switching the scheme on an open page, and full-page captures) gave half-painted images. Judge by `shots/fc2_*`, `tabs_fc_*` and `fc_dark_res_object.png`.

## Not covered

- VoiceOver speech, real Safari, real Windows contrast themes (a person, later). WebKit was not run.
- The "button unavailable" state (units not available) was not produced on a real page.
- Too-many-attempts, expired and notice states were looked at in one language and at 1280 only; "step expired", "codes lost" and "expired with kept work" were not produced.
- Moderation card with a decision to take, rejection-reason and category forms, route dialog, session warning dialog.
- AC-NFR-05 (weight and origin): not an accessibility criterion, not measured.
- Known and not repeated: the backlog minors, the portal administrator's long header on a phone.

## State left in the copy

Clock of complaint-service restored to real time. Added: complaints 100003 to 100007 of `r2@` in several statuses (open ones are now marked priority, from the clock move), staff accounts `nfr-a@` to `nfr-f@example.test`. Sessions of the people used were ended.

## Process note

The pipeline guard blocked one command (an in-place edit that changed nothing). It was dropped; later scripts were written with the Write tool. Before that, the first scripts and two logs had been written by shell redirection, all inside this pass's own folder.
