# Risk: stage1-look-base (slice 10a)

Based on `reviews/reconcile.stage1-look-base.md`, both BA reports, `REQUIREMENTS.md` and targeted reads of the code. Nothing was started and no test was run.

## 1. Risk labels

| Label                                        | Applies | Reason                                                                                                                                  |
| -------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`                                         | **yes** | Shared tokens, buttons, fields, badges and header in `packages/ui` change every page of three applications; sign-in order changes (D-1) |
| `auth`                                       | no      | Sign-in screens are rearranged, but routes, links, actions, messages and permissions stay                                               |
| `pii`                                        | no      | Recovery codes, TOTP key and QR code get the card; what is shown, stored or sent does not change                                        |
| `money`, `data-integrity`, `public-contract` | no      | No service, schema, contract or configuration change                                                                                    |
| `external-input`                             | no      | No new input; icons are fixed paths in code                                                                                             |
| `perf`                                       | no      | No dependency, font or request; a few kB of CSS and SVG (estimate of the technical BA)                                                  |

## 2. Specialist passes

| Pass          | Required? | Triggered by | Focus                                                                                                                                                                                            |
| ------------- | --------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| security      | **no**    | none         | No rule changes. Code review checks: field `type` and `autocomplete` unchanged, `googlePath` and return-path links unchanged, no `dangerouslySetInnerHTML` in icons, nothing from another origin |
| performance   | **no**    | none         | Code review compares the built size with `bc5cff7`. Run the NFR-05 map measurement (`tests/perf`) only if the limit of criterion N3 is exceeded or a new request appears                         |
| accessibility | **yes**   | `ui`, NFR-03 | Section below                                                                                                                                                                                    |

### Accessibility: what needs a specialist by hand

axe and the story runner (360 and 1280 px) do not judge these:

- Contrast that is not text: field and secondary button borders (D-3), badge icons, select arrow, focus frame on every background, hover and selected states.
- Focus frame visible, not cut off and not covered on every stop by keyboard, above all the language switch, the card edges, links in alerts, dialogs.
- Reflow at 320 px (400% zoom), 200% zoom, text spacing (WCAG 1.4.10, 1.4.4, 1.4.12).
- Forced colours: badges, current page and language, chosen tab (marked only by line colour already today), icons, checkboxes, select arrow, "or by email" divider, the QR code in a dark contrast theme (not verified either way).
- Screen reader, one pass in `uk` and `en`: icons and the mark are silent, header link names unchanged, heading focus after navigation, field hint and error still read, the divider and the Diia "Coming soon" message.
- Order of focus equals visual order on the residents' sign-in page, with Google on and off.
- Colour not alone: the four statuses, and priority against "Rejected", also in greyscale.
- Targets of 44 px for buttons, fields, select lists in Safari and links on their own line.

## 3. NFR criteria needed

The BA's proposed criteria already cover contrast, 44 px, both languages at 360 and 1280 px and 200% zoom before sign-in. Add only:

- **N1 Reflow.** At 320 CSS px, with WCAG text spacing, the pages before sign-in and every header have no sideways scroll and no clipped or covered text or control, and every header link works. NFR-03 requires it; NFR-02 and the story runner stop at 360 px, and the card takes more width away.
- **N2 Forced colours and focus.** In forced colours every button, field, badge, current page, chosen language and select arrow can still be told apart; in both modes the focus frame is whole on every control of the header and the pages before sign-in.
- **N3 Weight.** No new runtime dependency and no request to another origin; compressed JS plus CSS of each application grows by at most 10 kB against `bc5cff7` (proposed limit).

## 4. Gaps and traps to settle

| #   | Gap                                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | D-1 "Diia last" does not say whether Diia stands before or after "Create an account" and "Forgot your password?". The reconcile also says "Forgot" stays after the password field; today it is below Diia (`sign-in-screen.tsx`) |
| G2  | D-1 with Google off: the "or by email" line must be absent, and the page starts with the email field. The new text exists in `uk` and `en`                                                                                       |
| G3  | The Diia message is a `role="status"` region that must stay mounted and stay next to the button after the move                                                                                                                   |
| G4  | 44 px select lists in Safari probably need `appearance: none`, which removes the system arrow. The new arrow must survive forced colours and long option text must not run under it                                              |
| G5  | "No colours of the old look outside the map" must not touch the map legend: its swatches (`map-legend.tsx`) have to stay equal to `packages/map/src/colours.ts`                                                                  |
| G6  | The card is asked for by the page, not derived from "nobody signed in", or loading and unknown-address pages flash a card                                                                                                        |
| G7  | Help pages and the account page get new parts and no layout; they need a smoke look although no later slice owns them                                                                                                            |
| G8  | Nothing automatic guards the look until 9f (D-4). The before/after pictures are the only check, so take "before" from `bc5cff7`                                                                                                  |

## 5. Regression scope

- **Static and unit:** lint, type check, unit tests of `packages/ui` and the applications, including a token contrast test.
- **Stories:** all of them, both languages, because the package is shared. An expectation changes only for D-1 or the new text. Fix the priority flag story that takes the first `svg` (`complaints.stories.tsx:68`), and see that it fails without the flag.
- **Journeys:** all, Chromium and WebKit, once before acceptance. Watch the height-sensitive ones (map at 360 x 640, focus at 320 x 256) and names compared with help articles.
- **Not needed:** contract, API and database suites; load tests.
- **By eye:** one page of each later slice (map with object window, staff queue and card, moderation, admin categories and boundaries), dialogs, error and loading states, help, account.

## 6. Exploratory charters

1. Explore the residents' sign-in page with keyboard only, a password manager, Google on and off, a wrong password and a Google failure notice, at 360 x 640 on a real phone, to discover order, message or autofill problems that stories do not see.
2. Explore the whole first sign-in of a staff member (request access, password link, two-step set-up, recovery codes, code) scanning the QR code with a real phone, also in dark contrast mode, to discover an unreadable code, broken rows of codes or a step that falls out of the new look.
3. Explore every header as each role in Ukrainian at 320 and 360 px and at 200% browser zoom, on the map screen too, to discover unreachable links or a header that pushes the map and its panel out of sight.
4. Explore lists, filters, forms and dialogs of the untouched pages with long district names, long category names and many statuses, in Safari and Chrome, to discover clipped text, overflow of the 320 px panel and buttons pushed out of a small window.
5. Explore one screen of statuses and priority marks in forced colours and greyscale to discover states that can no longer be told apart.

## Summary

Labels: `ui`. Passes: accessibility only; security and performance not required.
