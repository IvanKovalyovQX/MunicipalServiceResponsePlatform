# BA technical: stage1-look-base (slice 10a)

Method: documents, code and stories were read; contrast was computed with the WCAG formula. Nothing was started and no test was run. Statements marked "by reading" were not tried in a browser.

## 1. Inputs reviewed

- `docs/app-core/SLICES.md` rows 10a to 10d and line 120, `docs/specs/stage1-look-base/proposal.html`
- `docs/PROJECT-SPECIFICATION.md` (searched for look, header, help and sign-in statements), `REQUIREMENTS.md` NFR-01 to NFR-05, `TESTING.md` 5, locked criteria of `stage1-sign-in` and `stage1-help-admin` in this area
- `packages/ui/src` (styles, components, account forms), the frames and sign-in screens of the three applications, all ten CSS modules, `packages/map/src/colours.ts`
- `packages/ui/.storybook`, stories that depend on layout, `tests/e2e/src`, `tests/human/checklist.md`, `docs/help` (searched)

**Not inspected:** bodies of most stories, logic of filters, forms and moderation, API and performance test code in detail. No screen was looked at.

## 2. How it works now, and requirement to code

**Styling now**

- One token file, `packages/ui/src/tokens.css:1-11`: eight colours and one radius. It is imported by the three `main.tsx` files and by `packages/ui/.storybook/preview.tsx:4`. All stories therefore show a change of the tokens at once.
- The other styles are CSS modules: six in `packages/ui`, four in the applications. They use the tokens almost everywhere (about 130 uses).
- **One-off values:** six font sizes written in place (0.9375rem ten times, 1.125 five, 1.25 four, 1.0625 two, 1.375 and 1 once); `#fff` in `form.module.css:154,169` and `ui.module.css:7`; the backdrop `rgb(23 48 58 / 60%)` in `form.module.css:216`; `#edf0ea` in `map-screen.module.css:12`; black and white of the QR code in `portal.module.css:4-5`, **which must stay**.
- **Doubles:** a second button in `ui.module.css:1-14`, used only by `StateMessage`; "card" exists three times (`panel.module.css:8`, `portal.module.css:26`, `.entry` in the staff `complaints.module.css:19`); the "mark" three times.
- There are no icons except one inline flag (`apps/service-portal/src/complaints/facts.tsx:23`), no shadows, no transitions, no `prefers-*` or `forced-colors` rules.

**Smallest way:** keep the token names and change their values; add the few that are missing (`--field`, `--accent-strong`, four pairs for states, `--radius-card`, `--shadow`, type sizes). Renaming would touch every module without a visible result.

| ID  | Requirement (SLICES row 10a) | Code                                                                                                                   | Status                    |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| R1  | Colours                      | `tokens.css`; literals above                                                                                           | Extend                    |
| R2  | Type sizes                   | `tokens.css:29` (`h1`), sizes in the modules                                                                           | Extend                    |
| R3  | Buttons                      | `button.tsx`, `form.module.css:131-173`; `buttonClass` for links; `StateMessage`                                       | Extend, remove the double |
| R4  | Fields                       | `fields.tsx`, `form.module.css:30-130`; the file picker in `complaints.module.css:151-166`                             | Extend                    |
| R5  | Statuses                     | `StatusBadge` in `packages/ui/src/complaints/complaint-parts.tsx:6-11`, colours in `complaints.module.css:47-56,85-92` | Extend                    |
| R6  | Icons                        | None                                                                                                                   | New                       |
| R7  | Page frame and header        | `app-header.tsx`, `page.tsx:60-88`, `language-switch.tsx`, `ui.module.css:15-73`                                       | Extend                    |
| R8  | Sign-in pages                | See below                                                                                                              | Extend                    |

**Status badge.** Seven places use the one component, so all change together: `complaint-lists.tsx:79` and `:128`, `complaint-view.tsx:39`, `followed-view.tsx:40`, `joining.tsx:112` (residents); `facts.tsx:19`, `waiting-list.tsx:133` (portal). The admin panel has no badge: "enabled/disabled" is plain text (`category-card.tsx:32`, `reason-card.tsx:27`), and `routing-block.tsx:35,57` has its own mark. These belong to 10d.

**Header.** `AppHeader` is used by `site-header.tsx:13`, `portal-page.tsx:29` and `panel-page.tsx:42`, so by every page of every application, including the map screen (`map-screen.tsx:35`).

**Sign-in pages**

| Application | Screens                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| Residents   | sign-in, register, check email, confirm email (`sign-in-screen.tsx`, `register-screens.tsx`), forgot and reset password |
| Portal      | sign-in, request access, two-step set-up, recovery codes, code, forgot and set password                                 |
| Panel       | sign-in, code, set-up needed (`sign-in-screens.tsx`)                                                                    |

Forgot and set password are shared: `packages/ui/src/app/recovery.tsx`, six uses of `PageLayout`.

**New components:** `Icon` (inline paths, always hidden from screen readers); `Badge` with a tone and an icon, on which `StatusBadge` is built; a card variant of `PageLayout`. A general `Card` for content is needed only from 10b on; in 10a its tokens are enough.

## 3. Feasibility and boundaries

- Feasible inside `packages/ui` and the frame files of the applications. No service, contract, sign-in rule, map colour or new dependency is needed.
- `StatusBadge` knows complaint statuses and stays in `ui/complaints`; the general `Badge` goes to the root of `packages/ui`.
- **Fonts, CSP, network.** The font is the system one now and in the proposal: no file, no request. A search of the repository found no Content-Security-Policy. With inline SVG components nothing is loaded from outside. The proposal's `<use href="#id">` needs a hidden sprite on every page; components with paths do not.
- **Bundle.** The CSS of the existing builds is 2.3 to 3.0 kB compressed for each application, the main scripts 186 to 215 kB (builds found on disk, possibly not of the present source). A dozen icons and the new rules should add a few kB at most (estimate), so NFR-05 is not expected to be at risk.

## 4. Conflicts and traps

| #   | Level  | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C-1 | HIGH   | **The proposal hides the header links on a phone** (`.top .nav{display:none}` below 760 px) and shows only an icon that is not a link. Copied literally, "My complaints", "Account" and the portal menu could not be reached at 360 px (NFR-02). The links must stay and wrap, as now (`ui.module.css:15-27,38-43`).                                                                                                                                                                                                 |
| C-2 | HIGH   | **The proposal cuts off the focus frame.** `.lang{overflow:hidden}` hides an outline that lies 2 px outside the language buttons; `.card{overflow:hidden}` around tables and `.tabs{overflow:auto}` can do the same later. No check found would notice: the only story about a visible frame is the one of the map (`complaint-map.stories.tsx:39-53`).                                                                                                                                                              |
| C-3 | MEDIUM | **The sign-in page of the proposal changes more than the look.** Google and Diia move above the form, "Forgot?" moves between the two fields in the Tab order, and there are new texts ("або поштою", the introduction, "Ще немає запису? Зареєструватися"). Diia only says "Coming soon" and Google can be off (`sign-in-screen.tsx:43-55`), so the first button could be one that does nothing. The journeys use the exact names "Create an account" and "Sign in with Google" (`sign-in.spec.ts:40,79`). See Q-1. |
| C-4 | MEDIUM | **The new field border is at the limit:** 3.33 on white, 3.04 on the page, 2.85 on the tint; needed 3. axe does not check borders. `#6f838a` gives 3.97, 3.63 and 3.40.                                                                                                                                                                                                                                                                                                                                              |
| C-5 | MEDIUM | **A larger `h1` hits the map panel.** `h1` is styled globally (`tokens.css:29`), and the map panel is 320 px wide (`map-screen.module.css:36`), without the word breaking that `.page` has (`form.module.css:9`). 28 px there may overflow with long district names. Put 1.75rem on `.page`, from 768 px, and leave the panel to 10b.                                                                                                                                                                                |
| C-6 | MEDIUM | **A story would pass for the wrong reason.** `complaints.stories.tsx:68` looks for the first `svg` of an entry to prove the priority flag. With an icon in the badge, which comes first (`facts.tsx:19`), it stays green even without the flag. It must look inside the priority mark.                                                                                                                                                                                                                               |
| C-7 | MEDIUM | **The card must be asked for, not derived.** "Nobody signed in" is also the state of loading and unknown-address pages (`apps/admin-panel/src/pages.tsx:52,176`, `apps/service-portal/src/staff-pages.tsx:61,219`). Derived from it, a card would flash while the application starts.                                                                                                                                                                                                                                |
| C-8 | LOW    | Icons must not add text. Stories compare the exact text of header links (`apps/admin-panel/src/story-kit.tsx:115-118`), and the runner reads every text node for the wrong language (`test-runner.ts:21-36`). So no `<title>` in icons.                                                                                                                                                                                                                                                                              |
| C-9 | LOW    | Side menus of the proposal (screens 4 and 5) belong to 10c and 10d. Locked criteria of `stage1-help-admin` (lines 16-17, 31) name the **header** link "Help"; 10d needs a decision of the human about them.                                                                                                                                                                                                                                                                                                          |

**Edition gating, schema, configuration, published contracts:** not affected.

## 5. Accessibility

**Text, needed 4.5: every proposed pair in the table passes.**

| Pair                                     | Ratio                 | Pair                                                         | Ratio        |
| ---------------------------------------- | --------------------- | ------------------------------------------------------------ | ------------ |
| Ink on white / page / tint               | 15.85 / 14.48 / 13.57 | White on accent / hover                                      | 7.67 / 10.82 |
| Soft on white / page / tint              | 6.03 / 5.50 / 5.16    | Dark accent on tint (current link)                           | 9.26         |
| Soft on done panel `#f5fbf7` / row hover | 5.75 / 5.75           | Waiting badge                                                | 6.63         |
| Accent on white / page / tint            | 7.67 / 7.01 / 6.57    | In progress badge                                            | 7.03         |
| Danger on white / page / tint            | 7.58 / 6.92 / 6.49    | Resolved badge                                               | 6.36         |
| White on danger                          | 7.58                  | Rejected badge                                               | 6.37         |
| Disabled mark, soft on page              | 5.50                  | White on photo label (lightest photo colour of the proposal) | 10.07        |

**Not text, needed 3 where the shape itself carries meaning**

| Pair                                                   | Ratio              | Meaning                                                                                                  |
| ------------------------------------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------- |
| Field border on white / page / tint                    | 3.33 / 3.04 / 2.85 | C-4                                                                                                      |
| Secondary button border `#b9c6c2` on white / page      | 1.76 / 1.61        | Allowed, as the text names the button, but with dark text it hardly looks like one. Use the field colour |
| Line on white / page; card on page                     | 1.29 / 1.18; 1.09  | Decoration only                                                                                          |
| Tint on white / page                                   | 1.17 / 1.07        | Must not be the only sign of "chosen": keep the bold text                                                |
| Badge background on white                              | 1.13 to 1.19       | The word and icon carry the meaning                                                                      |
| Focus frame on white / page / tint                     | 7.67 / 7.01 / 6.57 | Good                                                                                                     |
| Focus frame on accent / danger button                  | 1.00 / 1.01        | Good only because of the 2 px gap: keep `outline-offset`                                                 |
| Focus frame on map ground / building / selected object | 6.67 / 3.38 / 1.80 | The accent hardly changes, so practically as today                                                       |

- **Icons:** decoration, `aria-hidden`; the word always stays beside them (`stage1-complaints` spec, line 256: statuses in words).
- **Targets:** keep 44 px. Links on their own line of the sign-in pages have no minimum height today (`sign-in-screen.tsx:56-59`); give them 44 px. In Safari select lists are lower than in Chrome (W-9, `checklist.md:23`), see Q-4.
- **Forced colours** (by reading): backgrounds disappear, so a badge needs a transparent border, which then becomes visible. For the same reason the chosen tab, marked only by the colour of its line (`tabs.module.css:11,21-24`), may already be indistinguishable now.
- **Reduced motion:** nothing moves now. If the 0.12 s background change comes, only under `prefers-reduced-motion: no-preference`.
- **200% zoom:** sizes in `rem`, no fixed heights, no sticky header. Stories depend on what is inside a small window (`settings.stories.tsx:378-405`, `department-form.stories.tsx:94-108`, `routing.stories.tsx:456-473`). Larger gaps, fields of 48 px or larger headings can break them, and that would be a real defect, not a test to adjust.

## 6. What 10a changes on pages of 10b to 10d

| Pages | Change by itself                                            | In between                                                                                                                    |
| ----- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| All   | Colours, radius, buttons, fields, dialogs, messages, header | New parts in the old arrangement: consistent, but still plain                                                                 |
| 10b   | Badges in lists, object window and complaint pages          | Map beside the 320 px panel stays; the object window has the same 320 px (`form.module.css:236`), so neither may change alone |
| 10c   | Badges in the queue and card; the old flag beside new icons | Up to seven menu links in the header still wrap                                                                               |
| 10d   | Forms, cards                                                | "Disabled" and "missing" marks keep their old shape with new colours                                                          |

Nothing should become unusable if C-1, C-2 and C-5 are kept. Do **not** widen `.page` (30rem) or change the layout of `.beside`, `.tabs` or the lists in 10a.

## 7. What depends on the present markup and look

- **Stories:** 511 in 45 files (counted by search), each played in two languages, then checked at 360 and 1280 px for width, language and axe. They catch text contrast and overflow. They do **not** catch border contrast, a cut focus frame, targets below 44 px or an ugly page.
- **Journeys, Chromium and WebKit:** they find things mostly by role, name and text, never by class. Safe if names, heading levels, `main`, the banner, `article`, `section` and `dialog` stay. Sensitive to height: the map at 360 x 640 must be 95% in sight (`map-object.spec.ts:126`), the focus 90% in sight at 320 x 256 (`keyboard-object.spec.ts:61`). A sticky header would endanger both.
- **Map pixels:** `fixtures/canvas.ts` looks for `#17303a` in the picture of the map. The new ink `#11252c` is outside its tolerance and map colours stay, so 10a should not disturb it. 10b, with panels above the map, can.
- **Heading focus:** `page.tsx:25` looks for `main h1`; inside the card this still holds.
- **Help articles:** a search found no statements on colours or icons. `panel-first-steps.md:47` (both languages) says the language buttons and "Help" are at the top: true after 10a, to be changed in 10d. Bold names of two articles are compared with the interface texts (`articles.spec.ts`), so renamed buttons can fail there.
- **Human checklist:** goes by names, not by look; no change for 10a, except line 23 if select lists are fixed. Its remaining steps wait for 10d.

**Drift between documents and code**

| Document                                                                 | Code                           | Correct                                                                                           |
| ------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `TESTING.md:138` asks for snapshots of about 40 pages                    | No screenshot comparison found | The code shows the present state. A known gap that matters now: nothing automatic guards the look |
| `PROJECT-SPECIFICATION.md` has no description of colours, type or badges | `tokens.css`, components       | The code. After acceptance a short section is worth adding                                        |
| `PROJECT-SPECIFICATION.md:246,449` on headers                            | Matches                        | Both                                                                                              |

## 8. Order, tests, size

1. **Tokens and type**, with a unit test that reads `tokens.css` and computes the contrast of the pairs in section 5.
2. **Icon, Badge, StatusBadge**; correct the story of C-6.
3. **Buttons and fields**; `StateMessage` uses `Button`.
4. **Header and language switch**; then the card variant of `PageLayout`.
5. **Sign-in pages** of the three applications and the shared recovery screens.

| Layer    | Tests                                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit     | Contrast of the tokens                                                                                                                                                                                                                |
| Stories  | New: icon, badge in all tones, header with seven links, sign-in card. Focus frame visible and not cut off on the language switch; 44 px for buttons, fields and standalone links. Then **all** stories, because the package is shared |
| Journeys | No new ones. All existing ones in Chromium and WebKit once, before acceptance                                                                                                                                                         |
| By eye   | Pictures of about 12 screens at 360 and 1280 px, before and after, including untouched pages of 10b to 10d; forced colours and 200% zoom on the sign-in page and one list                                                             |

**Size (estimate):** 20 to 25 product files, 300 to 450 changed lines, plus about 200 lines of stories and tests. No migration; going back is a normal revert.

**One slice is enough**, with about 11 criteria: colours; type; buttons; fields; badges; icons; header at 360 px with every link; sign-in card in three applications; accessibility (contrast, focus, targets, forced colours); untouched pages stay usable; behaviour, texts and journeys unchanged. If the human wants the new order and texts of the sign-in page (Q-1), or snapshots (Q-3), split: 10a-1 tokens, parts and frame; 10a-2 sign-in pages.

## 9. Regression risks, highest first

1. The shared package changes every page at once, and no automatic check sees an ugly result.
2. The focus frame gets lost through `overflow: hidden`.
3. Longer or higher parts push buttons and messages out of a small window.
4. Links become unreachable on a phone.
5. Tests stay green for the wrong reason (C-6), or get weakened to fit the new sizes.

## 10. Open questions

1. **Order and texts of the sign-in page?** Recommended: keep the order and all texts, and change only the look: card, full-width buttons, a line between the form and the other ways. Consequence: no new translations, the journeys stay. Otherwise: new `uk` and `en` texts to approve, a new Tab order, and Diia near the top while it does nothing.
2. **Which pages get the card?** Recommended: all of the table in section 2, not only `/sign-in`; request access and recovery codes in the same card, somewhat wider. Otherwise people cross from the new look to the old one in the middle of signing in.
3. **Snapshots of the look now?** Recommended: no, only pictures for the human. Snapshots would be replaced three times by 10b to 10d; decide after 10d.
4. **Make select lists 44 px high in Safari too (W-9)?** Recommended: yes, as fields are in this slice. The list that opens stays the one of the system. Checklist line 23 is then removed.
5. **Darker borders than in the proposal** (`#6f838a` for fields and secondary buttons)? Recommended: yes; a small difference to the eye, and it leaves a margin.
6. **Icons in the menus now?** Recommended: in 10a the application mark and the resident links; the portal and panel menus in 10c and 10d, where they are rebuilt.

## 11. Readiness

**MINOR QUESTIONS.** Nothing blocks 10a. Q-1 and Q-2 decide its size and should be answered before the criteria are written; for the others the recommended answers can be taken.

Lower priority: the backdrop colour should follow the new ink; shadows are invisible in forced colours, so cards keep their border; the proposal's 40 px segment buttons and the search field without its own frame are for 10b.
