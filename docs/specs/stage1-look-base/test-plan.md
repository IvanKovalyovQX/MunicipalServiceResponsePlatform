# Test plan: stage1-look-base (slice 10a)

Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `docs/app-core/TESTING.md`. Baseline: commit `bc5cff7` (HEAD when this plan was written). Nothing was started or run.

## 1. Layer map

`integration` means a Storybook story played by the test runner in Chromium (`TESTING.md` 1). `ui` is the black-box tester with a headless browser. Letters in the last-but-one column point to section 2.

| AC-ID     | Behaviour (short)                     | Layer           | Why this layer                                                            | Test location (planned) | Acceptance check |
| --------- | ------------------------------------- | --------------- | ------------------------------------------------------------------------- | ----------------------- | ---------------- |
| AC-01     | Type sizes                            | integration     | Needs real layout and computed styles                                     | R1                      | both             |
| AC-02     | Buttons and fields, states            | integration     | Component states; real hover and focus                                    | R1, R2, S1, W1          | both             |
| AC-03     | Status badges, priority               | integration     | Component colours, icon, word                                             | S2, S3                  | both             |
| AC-04     | Header per role                       | integration     | Headers are components with a role prop; no back end needed               | S4                      | both             |
| AC-05     | One card before sign-in               | integration     | Every state of 3.1 can be drawn by props or a fake                        | R3, S5, B1              | both             |
| AC-06     | Residents' sign-in order, late Google | integration     | Order and late prop are component behaviour                               | S6                      | both             |
| AC-07     | Everything else unchanged             | integration     | Existing stories and journeys already prove the actions                   | E1, U2, B1              | both             |
| AC-NFR-01 | Contrast                              | unit            | Arithmetic on token values; axe in stories proves which text uses them    | U1, R0                  | automated        |
| AC-NFR-02 | Keyboard, screen reader               | integration     | Focus order, frame and accessibility tree are observable in a story       | R4, S6, B1              | both             |
| AC-NFR-03 | Widths, languages, zoom, reflow       | integration     | Runner already plays both languages at 360 and 1280                       | R0, R5                  | both             |
| AC-NFR-04 | Forced colours                        | integration     | The runner can emulate the media feature in Chromium                      | R6                      | both             |
| AC-NFR-05 | Weight and origin                     | acceptance-only | One-off comparison with `bc5cff7`; a permanent size test is not asked for | M1                      | both             |

## 2. Checks

"Red first" is how each new check is shown to be able to fail. By default, write the check before the change and run it on the old styles. Where the old code already passes, use the temporary change named, see red, and revert it. Record each red run in the pipeline log.

### Unit and static

| ID  | Check                                                                                                                                                                                                                                                                                                    | Location                                                                                                          | Red first                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| U1  | Reads `tokens.css`; computes every pair of spec section 4: text 4.5, non-text 3, including tint (current, chosen, hover), hover backgrounds, the four badges and `--field` on map ground. Expected pairs are written in the test. The formula is checked with black on white = 21. A missing token fails | `packages/ui/src/tokens.spec.ts`                                                                                  | On old tokens (tokens missing). Also set `--field` to `#dde4e1` once |
| U2  | No old token value (`#17303a #47606a #f7f8f5 #cfd8d4 #0f5a63 #dcebe9 #9c2f1f`, `rgb(23 48 58`) in CSS or TSX of `packages/ui/src` and `apps/*/src`. `packages/map/src/colours.ts` is outside the scan; the legend takes its colours from there                                                           | `scripts/look-colours.spec.mjs` (run by `test:unit` without the turbo cache, so application CSS changes are seen) | On old code                                                          |

### Runner checks, applied to stories by the runner

Location: new `packages/ui/.storybook/look-checks.ts`, called from the existing `test-runner.ts` inside its language and width loop. No appearance snapshots.

| ID  | Check                                                                                                                                                                                                                                                                                       | Applies to                                                                                                                                     | Red first                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| R0  | Existing: overflow, clipped content, axe, other-language text                                                                                                                                                                                                                               | all stories                                                                                                                                    | already in place                                                    |
| R1  | `h1` 24 px at 360 and 28 px at 1280 (22 px in the map panel); no visible text under 14 px; fields and body text at least 16 px (hints and notes 15 px, badges 14 px, see SPEC-ISSUE 2); `code` and `pre` included; `.maplibregl-*` excluded                                                 | all stories                                                                                                                                    | Old `h1` is 22 px                                                   |
| R2  | Every button, text-like field and select is at least 44 px high (map controls excluded)                                                                                                                                                                                                     | all stories                                                                                                                                    | Set `.input` min-height to 36 px once                               |
| R3  | `parameters.card: true`: `main` at most 440 px, centred, 1 px border, under the header, no `overflow: hidden` inside; standalone links at least 44 px. `card: false`: none of the card border or width                                                                                      | the sign-in, registration, recovery and access-request story files; `false` on loading, unknown-address, no-access and account-deleted stories | Old pages have no card. For `false`: give one such page `card` once |
| R4  | Real `Tab` through the page: order matches top-to-bottom, left-to-right; every stop has the 3 px frame with 2 px offset; the frame is not clipped by an ancestor or covered (hit test on its four sides)                                                                                    | stories with `card` or `header`                                                                                                                | Add `overflow: hidden` to the card once                             |
| R5  | At 320 px, and with line height 1.5, paragraph spacing 2em, letter spacing 0.12em, word spacing 0.16em forced by an injected style: no sideways scroll, nothing clipped or overlapped                                                                                                       | stories with `card` or `header`, both languages                                                                                                | Give one card child `width: 360px` once                             |
| R6  | `emulateMedia` forced colours, dark and light: buttons, fields and badges have a border; current page, chosen language and chosen tab differ in a non-colour property; the select chevron is rendered; QR stays black on white; the focus outline is present. Emulation is reset afterwards | stories with `parameters.forced` (S1, S2, S4, the two-step set-up, one tabbed admin story)                                                     | Remove the badge border and the chosen-tab bold once                |

Any story that depends on a width must set `parameters.windowSize`. The runner leaves the viewport of the previous story in place, and the English run does not resize after a story.

### Stories (new or extended)

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Location                                                                                                                                                                                   | Red first                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| S1  | All buttons and fields: main, secondary, danger colours as computed values written in the story; waiting and unavailable have opacity 0.6, the right cursor, keep focus and do not call `onClick`; hint and error are the field's accessible description; error border 2 px; select with a very long option does not run under the chevron. With `parameters.hover` the runner moves the real pointer and compares the background (changes; does not change when waiting or unavailable). `userEvent.hover` does not apply CSS `:hover`, so do not use it | new `packages/ui/src/controls.stories.tsx`                                                                                                                                                 | Old colours; hover: remove one `:hover` rule once                                |
| S2  | Four badges, both languages: word, the named icon (the `Icon` should expose its name as a data attribute), icon `aria-hidden`, text and background colours, 14 px bold; priority has no background and no pill, and keeps flag and word                                                                                                                                                                                                                                                                                                                   | new `packages/ui/src/badge.stories.tsx`, `icon.stories.tsx`; priority in `complaint-card.stories.tsx`                                                                                      | Old badges have no icon                                                          |
| S3  | Existing list story, flag check corrected (section 4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `apps/service-portal/src/complaints/complaints.stories.tsx`                                                                                                                                | Remove the flag `svg` from `facts.tsx` once                                      |
| S4  | One story per person of the spec 3.3 table: exact ordered link names written as literals (not from `menuFor`), name, mark `aria-hidden` inside the name link, language switch, "Sign out" only in the panel; current page has tint, colour and bold; icons on residents' links only; every link visible and not inside a collapsed container, at 360 and 1280                                                                                                                                                                                             | new `header.stories.tsx` in each of `apps/citizen-web/src`, `apps/service-portal/src`, `apps/admin-panel/src`; residents' map header covered by `header: true` on `map-screen.stories.tsx` | Old header has no mark. Drop one link from a header once                         |
| S5  | `parameters.card` on the existing story files; add a story only for a state of spec 3.1 that has none (compare the list of exports with 3.1)                                                                                                                                                                                                                                                                                                                                                                                                              | `sign-in`, `registration`, `account`, `request-access` stories of the three applications                                                                                                   | R3 on old pages                                                                  |
| S6  | Google on: the DOM and Tab order of spec 3.2; Google off: no link, no "or by email", first field is email; Diia message is in a `status` region mounted before the press, directly after the button; Google arrives late after typing: value and focus stay                                                                                                                                                                                                                                                                                               | `apps/citizen-web/src/sign-in.stories.tsx`                                                                                                                                                 | Old order fails. Late Google: put `key={String(googleEnabled)}` on the form once |
| W1  | `controls.stories.tsx` in WebKit: select, date and buttons at least 44 px (`--browsers webkit` passed to `run-tests.mjs`; not yet tried in this repository, confirm early)                                                                                                                                                                                                                                                                                                                                                                                | same file                                                                                                                                                                                  | Remove the select restyle once                                                   |

### Acceptance-time comparisons (not committed)

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                              | How                                                                                                                           | Red first                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| B1  | Text and role inventory, old against new, for every story present in both builds: Playwright `ariaSnapshot()` in `uk` and `en` (roles, names, link addresses, messages; no pixels). Allowed differences: `auth.orByEmail` and the order on the residents' sign-in page. Proves "everything the state has today is still there" and "same names"                                    | Build the old Storybook now, before any code change, and keep the output outside `storybook-static`; script in the scratchpad | It must report the two allowed differences; if it reports none, it is broken                    |
| M1  | For each application: production build of `bc5cff7` and of the result with `tests/human/src/build-app.mjs` (no `.env`), sum of gzip sizes of all `.js` and `.css`, difference at most 10 kB (not yet approved). `git diff bc5cff7 -- '**/package.json' pnpm-lock.yaml` shows no new runtime dependency. Built CSS and HTML contain no `@import`, `url(` or `src` to another origin | Old side from a `git worktree` of `bc5cff7`                                                                                   | Compare a build against itself (0), then against one with a large dummy module (over the limit) |

## 3. Black-box tester (`ui`, headless)

On a running local system with invented data, in `uk` and `en`, at 360 and 1280 px. The tester does not rerun stories.

- AC-01, AC-02: measure sizes and compare button and field computed styles across the three applications.
- AC-03: the same complaint as resident and executor; all four statuses; priority beside "Rejected".
- AC-04: header of each role, the panel without access, the residents' map.
- AC-05: the reachable states of each page before sign-in; loading and unknown-address pages have no card.
- AC-06: Google on; Google off and late by intercepting `GET /api/v1/auth/providers` in the browser.
- AC-07: the actions of today on map, form, lists, card, moderation, admin pages, help, account, dialogs; guest signs in and returns to the object.
- AC-NFR-02: keyboard only through headers and pages before sign-in; after navigation the focus is on the heading.
- AC-NFR-03: additionally a 640 px wide window (the equivalent of 200% on 1280).
- AC-NFR-04: forced colours emulated, screenshots looked at.
- AC-NFR-05: record all requests while opening the pages; no other origin for font, icon, style or script.

## 4. Existing tests and files that change

| File                                                           | Change                                                                                                               | Why it is not weaker                                                                                                                                      |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/service-portal/src/complaints/complaints.stories.tsx:68` | `first.querySelector('svg')` becomes the `svg` inside the element with the text of `queue.label.priority`            | With the badge icon, the first `svg` is the status clock, so the old line would pass without a flag. The new line names the flag and must fail without it |
| `apps/citizen-web/src/sign-in.stories.tsx`                     | Adds the order, divider and late-Google checks (S6). No existing assertion encodes the old order, so none is removed | Only additions. Diia stays outside the `form`: `EmptyFields` and `Submitting` expect one button in it                                                     |
| `packages/ui/.storybook/test-runner.ts`                        | Adds R1 to R6                                                                                                        | Existing overflow, clipping, language and axe checks stay                                                                                                 |
| `tests/human/checklist.md`                                     | Remove the W-9 line (select lists in Safari), only after W1 and the real Safari look pass                            | A known defect is fixed, not hidden                                                                                                                       |

No journey expectation, contract or API test should need a change. A failure in the height-sensitive journeys (`map-object.spec.ts` at 360 x 640, `keyboard-object.spec.ts` at 320 x 256) or in the routing, settings and department stories that measure positions is a defect, not an expectation to edit.

## 5. E2E budget

**0 new journeys.** Nothing here needs a back end or a cross-system flow that stories cannot draw. The existing journeys run as regression only.

## 6. Accessibility pass, by hand (`nfr-tester`, then the human where marked)

- Non-text contrast on screen: field and secondary borders, badge icons, chevron, focus frame on every background, hover and chosen states.
- Focus frame whole on the language switch, card edges, links in alerts, dialogs.
- **Human:** real browser zoom 200% and 400%; real Safari for select height (Playwright WebKit is not Safari).
- **Human:** screen reader, one pass in `uk` and `en`: heading announced after navigation, mark and icons silent, header link names unchanged, hint and error read with the field, status read as its word, divider and Diia message.
- **Human, if available:** a Windows contrast theme, dark and light, and the QR code scanned with a real phone.
- Greyscale: four statuses, and priority against "Rejected".
- Order of focus against what is seen on the residents' sign-in page, Google on and off.

## 7. Regression

**During the build,** affected only: `pnpm --filter @msrp/ui test:unit`; `node --test scripts/look-colours.spec.mjs`; `pnpm --filter @msrp/ui build:storybook` once, then `node packages/ui/.storybook/run-tests.mjs <story file name>` for the changed parts (rebuild after source changes); type check and unit tests of the touched package. A change to `tokens.css`, `form.module.css` or the runner is broad: run all stories.

**Once before acceptance,** the complete relevant set on the frozen tree:

| Step                   | Command                                      |
| ---------------------- | -------------------------------------------- |
| Static                 | `pnpm lint`, `pnpm typecheck`                |
| Unit                   | `pnpm test:unit`                             |
| Build and sizes        | `pnpm build`, then M1                        |
| Stories, `uk` and `en` | `pnpm test:storybook`; then W1 in WebKit     |
| Journeys, Chromium     | `pnpm test:e2e`                              |
| Journeys, WebKit       | `pnpm test:webkit` (`NOT RUN` is not a pass) |

**Not run, with the reason:** contract, API and integration or database tests (no service, contract, schema, configuration or permission changes); load tests and the NFR-05 map measurement (no new request or dependency is expected; run `tests/perf` only if M1 exceeds the limit or a new request appears).

**Can run at the same time:** lint, type check, unit tests (including U1, U2) and the two builds for M1.

**Run alone, one after another:**

- Stories: the runner has timing limits, and both story runs use the same `storybook-static` output.
- Chromium journeys, then WebKit journeys: same service ports, databases and test clock.
- No file edits while journeys run, and none of this while the human is using `pnpm try:system`.

## 8. Test data and environment

- Stories: existing fakes and `packages/ui/src/complaints/story-data.ts`; long names for the select and header cases. No real personal data.
- Journeys and `ui` tester: local stack (`infra:up`, migrate, seed) with the Google stub. The tester needs one account per role, complaints in all four statuses and one priority.
- WebKit installed for W1 and `test:webkit`.
- Baseline outputs (old Storybook, old builds) taken before the first code change.

## 9. Gaps and SPEC-ISSUES

1. **AC-NFR-05:** the 10 kB limit is still "proposed"; there is no `APPROVED` file. Approve a value before the lock.
2. **SPEC-ISSUE, AC-01:** "ordinary text at least 16 px" does not say whether hints and notes are ordinary text; spec section 4 makes them 15 px. R1 assumes they are not ordinary text. **Outcome:** settled before the lock: hints, notes and status words may be smaller than 16 px, never under 14.
3. **SPEC-ISSUE, AC-02 and AC-NFR-01:** it is not said whether the language switch is a secondary button. Its border is `--line` (1.29 on white); tint and bold mark the choice. The plan treats it as not a secondary button. **Outcome:** settled before the lock: the switch gets the darker border and must reach 3:1; check it with the other borders.
4. **SPEC-ISSUE, AC-NFR-04:** "every button has a visible edge" does not say whether tabs count; they have an underline edge only. The plan treats a tab as a tab, told apart by line and bold.
5. **AC-NFR-02 cannot be fully proven by any automated layer or headless agent:** "announced", "not read" and "read with it" need a real screen reader. Stories prove only focus, `aria-hidden`, names and descriptions.
6. **AC-NFR-04, AC-NFR-03, AC-02:** emulated forced colours, a narrowed window and Playwright WebKit stand in for Windows contrast themes, browser zoom and Safari. The real ones are by hand (section 6).
7. **AC-01, AC-07:** "any page" is proven on the pages and states that have stories, plus the tester's walk. A page with neither is not covered.
8. **No permanent guard for appearance** until the snapshots of 9f. B1 and M1 are one-off.

## Counts

- Criteria: 12. Layers: unit 1, integration 10, acceptance-only 1, contract 0, api 0, e2e 0.
- Acceptance check: `ui` only 0, `automated` only 1 (AC-NFR-01), both 11.
- E2E budget: 0 new journeys.
