# Specification: stage1-look-base (slice 10a)

**Goal.** Residents, staff and platform administrators find the three applications unfinished (owner's remark HC-2). After this slice they share one clear look: larger headings, consistent buttons and fields, statuses told apart by colour, icon and word, a header with a mark, and finished pages for signing in. Nothing a person can do changes.

**Tier:** Standard. Specialist pass: accessibility only (`risk.md`).

**Sources,** in order of authority: `REQUIREMENTS.md` (NFR-01, NFR-02, NFR-03, NFR-05, AUTH-01 to AUTH-05, STF-01, STF-04, STF-05, SLA-03, HIS-06, ROLE-02), `reviews/reconcile.stage1-look-base.md`, `reviews/ba-business.stage1-look-base.md`, `reviews/ba-technical.stage1-look-base.md`, `risk.md`, `proposal.html` (values only; where it differs from this spec, this spec wins). Oracle: `acceptance-criteria.md`.

## 1. Scope

**In:** colours, type sizes, buttons, fields, statuses, icons, header and page width, one card for the pages used before signing in, the new order and one new text on the residents' sign-in page.

**Out:**

- New layouts for the map, object window, complaint form and pages (10b), staff lists and card, side menu, filter chips, moderation (10c), admin side menu, tabs, tables, badges for "Enabled/Disabled" (10d). These pages get the new parts in the old arrangement.
- Layouts of the help pages and the account page. No slice after 10a has them yet.
- Map colours, map drawing and map services. Dark theme. Font files, new dependencies, a logo or city emblem.
- Appearance snapshots (`TESTING.md` 5): after 10d, in 9f (D-4).
- HC-1 (message when two recovery codes are pasted): stays in the backlog.
- Any change of routes, actions, roles, permissions, messages, contracts, data or settings.
- The invented parts of the proposal: menu item "Мапа", sign-in introduction, "Ще немає запису? Зареєструватися", "Forgot your password?" beside the password label, hiding header links on a phone, short names "Портал" and "Панель".

## 2. Decisions

| ID  | Decision (agreed by the human on 2026-12-28)                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------ |
| D-1 | Residents' sign-in page: Google, "or by email", email and password, Diia last. One page and one text, so it stays in 10a |
| D-2 | The full application names stay; the map pin is a temporary mark                                                         |
| D-3 | Darker borders than in the proposal: `#6f838a`                                                                           |
| D-4 | Appearance snapshots come after 10d, in 9f                                                                               |

Defaults of the reconciliation (hold unless the human objects):

| ID    | Default                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------- |
| DEF-1 | Light look only. Select lists are 44 px high in Safari too (W-9)                                                  |
| DEF-2 | Icons in the header: the application mark and the residents' links only                                           |
| DEF-3 | "Forgot your password?" stays after the password field                                                            |
| DEF-4 | An early look at the sign-in page and the shared parts before the rest is built; one before/after page at the end |

Agreed by both analyses: look only; `packages/ui` keeps its token names, values change and missing ones are added; new parts are the icon, a general badge and a card variant of the page; every header link, the language switch and "Sign out" stay and wrap on a phone; the card is for every page used before signing in; nothing from another site; the large heading is limited to normal pages; the focus frame is never cut off; a story that takes the first `svg` as the priority flag must name the flag.

**Reading of "Diia last" (D-1, gap G1 of `risk.md`):** Diia is the last of the ways to sign in. It stands before the links "Create an account" and "Forgot your password?", and its status message moves with its button. The human confirms this by approving AC-06.

## 3. Behaviour

### 3.1 Pages that get the card

The page asks for the card. It is not derived from "nobody is signed in", so loading, unknown-address and no-access pages never show it.

| Application                                          | Page (route)                         | States that stay, inside the card                                                                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Residents                                            | Sign in (`/sign-in`)                 | notices "Google failed", "Google address not confirmed", "sign in again to delete"; field errors; refused sign-in with the link to send the confirmation again; temporary error; too many attempts; waiting; Diia "Coming soon"; Google on and off |
| Residents                                            | Register (`/register`)               | empty, field errors, errors from the server, waiting                                                                                                                                                                                               |
| Residents                                            | Check email (`/check-email`)         | with address, without address, sent again, error, waiting                                                                                                                                                                                          |
| Residents                                            | Confirm email (`/confirm-email`)     | form, wrong password, done, no link, expired or used link                                                                                                                                                                                          |
| Residents and portal                                 | Forgot password (`/forgot-password`) | form, errors, waiting, sent                                                                                                                                                                                                                        |
| Residents (`/reset-password`), portal (set password) | New password                         | form, errors, done, no link, expired or used link                                                                                                                                                                                                  |
| Portal                                               | Sign in                              | notices "expired" (also with kept work), "step expired", "codes lost"; errors; waiting; help link; the two links                                                                                                                                   |
| Portal                                               | Request access                       | loading and load error, form, field errors, units not available, button unavailable, waiting, done; help link                                                                                                                                      |
| Portal                                               | Two-step set-up                      | loading, load error, QR code, key, copy result, wrong code, waiting                                                                                                                                                                                |
| Portal                                               | Recovery codes                       | codes, copy result, checkbox error, waiting                                                                                                                                                                                                        |
| Portal and panel                                     | Code (`/2fa`)                        | app code, recovery code, errors, waiting                                                                                                                                                                                                           |
| Panel                                                | Sign in                              | notices "expired", "step expired"; errors; waiting; link to the portal for a forgotten password                                                                                                                                                    |
| Panel                                                | Set-up needed (`/setup-needed`)      | text, link to the portal, link to sign in again                                                                                                                                                                                                    |

One card style and one width everywhere: at most 27.5rem (440 px), centred, inner space 1.25rem below 768 px and 2rem from 768 px, radius `--radius-card`, shadow `--shadow`, a 1 px `--line` border (so the edge remains where shadows are not drawn). The header stays above it. The heading is inside `main`. Every link that stands on its own line is at least 44 px high. Nothing inside the card is hidden with `overflow: hidden`.

No card: the public help article, "account deleted", the map screen.

### 3.2 Residents' sign-in page

Order, top to bottom and in keyboard order:

1. Heading "Вхід" / "Sign in".
2. Notice, if any.
3. "Увійти через Google" (only when Google is enabled).
4. Divider "або поштою" / "or by email" (only when Google is enabled).
5. Form: its error message if any, email, password, "Увійти".
6. "Увійти через Дію", then its status message.
7. "Створити обліковий запис", then "Забули пароль?".

With Google off, 3 and 4 are absent and the form follows the heading or notice. Whether Google is enabled arrives after the page opens: when the button and divider appear, what was typed and the focus stay (the form is not rebuilt). The fields move down once; no empty space is reserved.

Portal and panel sign-in pages keep their present order.

### 3.3 Header

The mark (map pin, decoration) stands before the application name, inside the same link. Links wrap onto more lines; none is hidden, collapsed or moved into a menu. The current page has the tint background, `--accent-strong` text and bold. The chosen language keeps the tint and bold.

| Application, person             | Header contents                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| Residents, not signed in        | name, "Sign in", language                                                                |
| Residents, signed in            | name, "My complaints", "Account", language. "Sign out" stays on the account page         |
| Portal, before sign-in          | name, language                                                                           |
| Portal, executor                | name, "My profile", "Complaints", "Help", language                                       |
| Portal, controller              | the executor's links and "Unrouted"                                                      |
| Portal, portal administrator    | "My profile", "Complaints", "Unrouted", "Moderation", "Access requests", "Staff", "Help" |
| Portal, platform administrator  | as the portal administrator without "Moderation"                                         |
| Panel, before sign-in           | name, language                                                                           |
| Panel, platform administrator   | name, "Help", language, "Sign out"                                                       |
| Panel, signed in without access | name, language, "Sign out"                                                               |

The portal's labels are the existing texts, unchanged; "Sign out" stays on "My profile".

Residents' links have icons (sign in and account: person; my complaints: list). Portal and panel links have none (DEF-2).

### 3.4 Statuses

| Status        | uk / en                | Icon  | Text / background     |
| ------------- | ---------------------- | ----- | --------------------- |
| `OPEN`        | Очікує / Waiting       | clock | `#7a4a00` / `#fdf0d5` |
| `IN_PROGRESS` | У роботі / In progress | tool  | `#1c4b9c` / `#e4edfc` |
| `CLOSED`      | Вирішено / Resolved    | check | `#1b6238` / `#e0f3e6` |
| `REJECTED`    | Відхилено / Rejected   | cross | `#9b2c1c` / `#fbe7e3` |

A badge is a pill: icon 16 px, word 14 px bold, a 1 px transparent border. The same component serves residents and staff. "Priority" keeps its flag and word, has no pill and no background. Icons are decoration; the word always stands beside them.

### 3.5 Buttons and fields

| Part                                         | State                | Look                                                                                                                 |
| -------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| All buttons and links that look like buttons | size                 | at least 44 px high, radius `--radius`, weight 600                                                                   |
| Main                                         | normal / hover       | `--on-accent` on `--accent` / on `--accent-strong`                                                                   |
| Secondary                                    | normal / hover       | `--ink` on `--surface`, border `--field` / background `--accent-soft`                                                |
| Dangerous                                    | normal / hover       | `--on-accent` on `--danger` / on `--danger-strong`                                                                   |
| All                                          | focus                | 3 px `--accent` frame, 2 px outside the button                                                                       |
| All                                          | waiting              | opacity 0.6, progress cursor, no hover change, press does nothing, focus stays                                       |
| All                                          | unavailable          | opacity 0.6, "not allowed" cursor, no hover change, press does nothing, focus stays, the page says why (as now)      |
| Text, date, password, textarea, select       | normal               | visible label, at least 44 px, 1 px `--field` border, `--surface` background, text at least 16 px, radius `--radius` |
|                                              | hint                 | 15 px `--ink-soft`, read with the field                                                                              |
|                                              | focus                | the 3 px frame                                                                                                       |
|                                              | error                | `--danger` border of 2 px (as now) and the error text in `--danger`, bold, read with the field                       |
| Checkbox, radio                              | all                  | as now, `--accent` mark, row at least 44 px                                                                          |
| Radio group                                  | disabled             | as now                                                                                                               |
| File picker                                  | normal, hover, focus | a secondary button; the frame shows around the whole button                                                          |
| Select                                       | arrow                | redrawn chevron on the right, visible in forced colours; long option text does not run under it                      |

Text fields have no disabled state today and get none. The state message's own button ("Try again") is the same shared button.

## 4. Tokens

`packages/ui/src/tokens.css`. "Now" is empty for a new token.

| Token                             | Now                           | New                                         | Used for                                                                              |
| --------------------------------- | ----------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `--ink`                           | `#17303a`                     | `#11252c`                                   | text                                                                                  |
| `--ink-soft`                      | `#47606a`                     | `#52666e`                                   | hints, notes                                                                          |
| `--ground`                        | `#f7f8f5`                     | `#f3f5f4`                                   | page background                                                                       |
| `--surface`                       | `#ffffff`                     | `#ffffff`                                   | cards, fields, header                                                                 |
| `--line`                          | `#cfd8d4`                     | `#dde4e1`                                   | decoration only; the language switch uses the field border colour (`#6f838a`) instead |
| `--field`                         |                               | `#6f838a`                                   | borders of fields and secondary buttons                                               |
| `--accent`                        | `#0f5a63`                     | `#0b5c66`                                   | links, main button, focus frame                                                       |
| `--accent-strong`                 |                               | `#08444c`                                   | main button hover, current page                                                       |
| `--accent-soft`                   | `#dcebe9`                     | `#e3f0ef`                                   | tint: current, chosen, hover                                                          |
| `--on-accent`                     |                               | `#ffffff`                                   | text on accent and danger                                                             |
| `--danger`                        | `#9c2f1f`                     | `#9b2c1c`                                   | errors, dangerous button, priority                                                    |
| `--danger-strong`                 |                               | `#7c2316`                                   | dangerous button hover                                                                |
| `--waiting-ink`, `--waiting-bg`   |                               | `#7a4a00`, `#fdf0d5`                        | Waiting                                                                               |
| `--progress-ink`, `--progress-bg` |                               | `#1c4b9c`, `#e4edfc`                        | In progress                                                                           |
| `--resolved-ink`, `--resolved-bg` |                               | `#1b6238`, `#e0f3e6`                        | Resolved                                                                              |
| `--rejected-ink`, `--rejected-bg` |                               | `#9b2c1c`, `#fbe7e3`                        | Rejected                                                                              |
| `--radius`                        | `6px`                         | `10px`                                      | controls                                                                              |
| `--radius-card`                   |                               | `14px`                                      | the card                                                                              |
| `--shadow`                        |                               | `0 1px 2px #11252c14, 0 8px 24px #11252c1a` | the card                                                                              |
| `--backdrop`                      | literal `rgb(23 48 58 / 60%)` | `rgb(17 37 44 / 60%)`                       | behind dialogs                                                                        |
| `--text-title`                    | literal `1.375rem`            | `1.5rem`                                    | `h1` of normal and card pages below 768 px                                            |
| `--text-title-wide`               |                               | `1.75rem`                                   | the same from 768 px                                                                  |
| `--text-panel-title`              |                               | `1.375rem`                                  | `h1` in the map panel (unchanged size)                                                |
| `--text-heading`                  | literal                       | `1.25rem`                                   | `h2`                                                                                  |
| `--text-subheading`               | literal                       | `1.125rem`                                  | `h3`, card titles (also the two `1.0625rem`)                                          |
| `--text-body`                     | literal                       | `1rem`                                      | body, fields, buttons                                                                 |
| `--text-note`                     | literal                       | `0.9375rem`                                 | hints, notes                                                                          |
| `--text-badge`                    |                               | `0.875rem`                                  | badges                                                                                |

`code` and `pre` take the surrounding size (`font-family: ui-monospace, monospace; font-size: 1em`); browsers otherwise draw the set-up key at 13 px (by reading).

### Computed contrast (WCAG formula, computed for this spec)

Text, needs 4.5:

| Text on background | white | page `#f3f5f4` | tint `#e3f0ef` |
| ------------------ | ----- | -------------- | -------------- |
| `--ink`            | 15.85 | 14.48          | 13.57          |
| `--ink-soft`       | 6.03  | 5.50           | 5.16           |
| `--accent`         | 7.67  | 7.01           | 6.57           |
| `--accent-strong`  | 10.82 | 9.88           | 9.26           |
| `--danger`         | 7.58  | 6.92           | 6.49           |

White on `--accent` 7.67, on `--accent-strong` 10.82, on `--danger` 7.58, on `--danger-strong` 9.96. Badges: waiting 6.63, in progress 7.03, resolved 6.36, rejected 6.37.

Not text, needs 3 where the shape carries meaning:

| Pair                   | white | page | tint | map ground `#edf0ea` |
| ---------------------- | ----- | ---- | ---- | -------------------- |
| `--field` border       | 3.97  | 3.63 | 3.40 | 3.45                 |
| `--accent` focus frame | 7.67  | 7.01 | 6.57 | 6.67                 |

Decoration only (may be below 3): `--line` on white 1.29, on page 1.18; white card on page 1.09; tint on white 1.17 (so bold text also marks "chosen"); badge backgrounds on white 1.13 to 1.19 (word and icon carry the meaning). The frame around a main or dangerous button is read against the background thanks to the 2 px gap, which must stay. Inactive controls are exempt.

## 5. Technical design

No service, contract, schema, configuration, event or permission change. No migration; going back is a revert. Module boundaries stay: general parts at the root of `packages/ui`, complaint-specific ones in `ui/complaints`.

| Part                                | Files                                                                                                                                                                                                                                                                                                  | Change                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Tokens, base type                   | `packages/ui/src/tokens.css`                                                                                                                                                                                                                                                                           | values and new tokens of section 4                                                                    |
| Buttons, fields, page, card, dialog | `packages/ui/src/form.module.css`, `button.tsx`, `fields.tsx`, `page.tsx`                                                                                                                                                                                                                              | states of 3.5; `PageLayout` gets `card?: boolean`; `.page h1` size; select wrapper with the chevron   |
| Second button removed               | `packages/ui/src/state-message.tsx`, `ui.module.css`                                                                                                                                                                                                                                                   | `StateMessage` uses `Button`; both `.button` rules of `ui.module.css` go                              |
| Icon (new)                          | `packages/ui/src/icon.tsx`, `index.ts`, story                                                                                                                                                                                                                                                          | inline paths, `aria-hidden`, no `<title>`, `currentColor`, no `dangerouslySetInnerHTML`, no sprite    |
| Badge (new)                         | `packages/ui/src/badge.tsx`, story                                                                                                                                                                                                                                                                     | tone and icon                                                                                         |
| Status badge                        | `packages/ui/src/complaints/complaint-parts.tsx`, `complaints.module.css`                                                                                                                                                                                                                              | built on `Badge`; all seven uses change together; the file picker                                     |
| Header                              | `packages/ui/src/app-header.tsx`, `language-switch.tsx`, `ui.module.css`; `apps/citizen-web/src/site-header.tsx`, `apps/service-portal/src/portal-page.tsx`, `apps/admin-panel/src/panel-page.tsx`                                                                                                     | mark, icons, current page                                                                             |
| Card pages                          | `apps/citizen-web/src/{sign-in-screen,register-screens,site-header}.tsx`; `apps/service-portal/src/screens/{sign-in-screen,request-access-screen,two-factor-screens}.tsx`, `portal-page.tsx`; `apps/admin-panel/src/screens/sign-in-screens.tsx`, `panel-page.tsx`; `packages/ui/src/app/recovery.tsx` | pass `card`                                                                                           |
| Sign-in order and text              | `apps/citizen-web/src/sign-in-screen.tsx`, `packages/i18n/src/locales/{uk,en}.ts`                                                                                                                                                                                                                      | 3.2; key `auth.orByEmail`; divider lines drawn by CSS, the text is read                               |
| Old literals and sizes              | the other CSS modules of `packages/ui` and the applications                                                                                                                                                                                                                                            | use the tokens                                                                                        |
| Forced colours                      | `packages/ui/src/{form,ui,tabs}.module.css`, `complaints/complaints.module.css`, `apps/service-portal/src/portal.module.css`                                                                                                                                                                           | badge border; chosen tab also bold; chevron; `.qr` keeps black on white (`forced-color-adjust: none`) |
| Story to correct                    | `apps/service-portal/src/complaints/complaints.stories.tsx:68`                                                                                                                                                                                                                                         | look for the flag inside the priority mark; it must fail without the flag                             |
| Human checklist                     | `tests/human/checklist.md`                                                                                                                                                                                                                                                                             | remove the W-9 line about select lists                                                                |

**Stays as it is:** `packages/map/src/colours.ts`, the map drawing and `.map` background `#edf0ea` (`map-screen.module.css`), the map legend swatch colours (`panels.tsx` takes them from `MAP_COLOURS`; they must keep equal to the map), the black and white of the QR code, `.page` width (30rem) and `.wide`, the layouts of `.beside`, `.tabs` and lists, the 320 px map panel and object window.

**Compatibility:** `packages/ui` is internal to the monorepo; `card` is optional, so existing callers are unchanged. Token names stay.

**Tests** (`risk.md` section 5): a unit test that reads `tokens.css` and computes the pairs of section 4; stories for icon, badge in all tones, header with seven links, card, sign-in with Google on, off and arriving late; measured 44 px, including a select in WebKit; then all stories and all journeys in Chromium and WebKit once; lint and type check. Story and journey expectations change only for D-1 and the new text.

## 6. Non-functional

Contrast, keyboard and screen reader, reflow and zoom, forced colours, weight and origin: `AC-NFR-01` to `AC-NFR-05`. Weight baseline: gzip size of the built JS plus CSS of each application at `bc5cff7`, measured before code changes. NFR-05 (map in 3 s) is measured only if the weight limit is exceeded or a new request appears. Motion: none; if a colour transition is added, only under `prefers-reduced-motion: no-preference`. No change of security rules: field `type` and `autocomplete`, the Google path and return-path links stay.

## 7. Approval by eye (the human's judgement, not a criterion)

1. **Before code:** take the "before" pictures from `bc5cff7`.
2. **Early look:** the residents' sign-in page and one page with all buttons, fields and statuses, before the rest is built. A change of taste is cheap here.
3. **Final look:** one local page, before and after side by side, same page, data and width: three sign-in pages, registration, second factor, residents' map, one complaint, staff list, admin categories, one page with a field error; 1280 and 360 px in Ukrainian, sign-in pages also in English. Pages of 10b to 10d are labelled "new parts, old layout".
4. The human answers "yes" or "change this" for each page: does it look finished, are colours and spacing pleasant, do the three applications look like one family. Only remarks on 10a pages can block 10a; others go to 10b, 10c or 10d.

Also look once, without a change being expected: help pages, account page, dialogs, error and loading states, admin boundaries.

## 8. Risks

| Risk                                                                                              | Handling                                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| A shared change damages a page nobody looks at                                                    | all stories and journeys; AC-07; the smoke look of section 7                                                                                   |
| No automatic check sees an ugly result; snapshots come in 9f                                      | before/after page                                                                                                                              |
| Focus frame cut off by rounded containers                                                         | no `overflow: hidden` around controls; AC-NFR-02                                                                                               |
| Higher header or parts push the map, a message or a button out of a small window                  | watch the journeys and stories that depend on size (map at 360 x 640, focus at 320 x 256). A failure is a defect, not an expectation to change |
| Links unreachable on a phone                                                                      | links wrap; AC-04, AC-NFR-03                                                                                                                   |
| Google button appears late and moves the form                                                     | form not rebuilt; AC-06                                                                                                                        |
| A test stays green for the wrong reason                                                           | the priority flag story                                                                                                                        |
| Redrawn select arrow or QR code lost in a contrast theme (the QR case is not verified either way) | AC-NFR-04                                                                                                                                      |
| Loading and unknown-address pages flash a card                                                    | the page asks for the card                                                                                                                     |
| The owner expects the proposal's layouts                                                          | said here and on the before/after page                                                                                                         |
| The proposal's pictures of 10b to 10d read as agreed requirements                                 | they are not; see "For later slices" in the reconciliation                                                                                     |

## 9. Open items

None. The human approved the 10 kB limit of AC-NFR-05 with the criteria on 2026-12-28.

For information, nothing to decide in 10a: help and account pages have no later slice (assign before 10b); the side menu of 10d conflicts with the locked criteria of `stage1-help-admin` and one sentence of `panel-first-steps`; `TESTING.md` 5 asks for snapshots that do not exist until 9f.

## As built

Accepted by the human on 2026-12-29. Results: `reviews/acceptance.stage1-look-base.md`.

- **Parts:** `tokens.css`, `icon.tsx`, `badge.tsx`, `Divider`, `AppName`, `PageLayout card`, the wrapped list choice in `fields.tsx`. The three applications pass `card` on the pages of 3.1.
- **Residents' sign-in:** the order of 3.2, new text `auth.orByEmail`.
- **Checks in every story:** `packages/ui/.storybook/look-checks.ts` (sizes, 44 px, card, Tab walk, 320 px with text spacing, forced colours, pointer). `data-helper` marks controls that only a story has. A story asks for more with the parameters `card`, `header`, `forced`, `hover`.
- **Not in the plan:** the date field shows its own frame while a part of it has the focus (Safari); tabs have less inner space, so that both stay on one line; with forced colours only the chosen tab has a line; the map journey on a phone looks for the outline after the window closes, because it had found the text of the window.
- **Labels** such as "Type" and "District" stay at 15 px (decision of the human at the sign-off).
- **On a phone** the header of a signed-in resident takes four lines in Ukrainian; a shorter one belongs to 10b by decision of the human.
- **Open:** the W-9 line of `tests/human/checklist.md` stays until real Safari is seen after 10d, with VoiceOver, a real phone, Windows contrast themes and real zoom.
