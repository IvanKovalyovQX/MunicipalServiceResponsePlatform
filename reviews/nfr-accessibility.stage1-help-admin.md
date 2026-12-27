# Accessibility pass: stage1-help-admin (slice 8c-2), round 1

Date: 2026-12-27. Target: WCAG 2.2 AA. Disposable copy, admin panel `http://localhost:8775`, signed in as the platform admin, city "Test City". Headless Chromium, axe-core 4.14.1.

**Verdict: ACCEPTED. Blockers: 0. Majors: 0. Minors: 0.**

## Scope
Very narrow, per `risk.md` section 4: only what differs from slice 8c-1.

## AC-NFR results

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-01 (P2), the parts in the scope below | PASS | See the table of checks |
| AC-NFR-01, the rest: search and its announcements, tables and commands, the `settings` and `platform-admin-setup` articles, axe over the stories | NOT RUN | Outside the scope of this pass |

## Checks

| Check | Result | Evidence |
|---|---|---|
| Header with "Help" at 360 and 320 px, `uk` and `en` (`/help`, `panel-first-steps`, city `settings`) | PASS | Page scroll width equals window width. No header link or button clipped or outside the window. In `uk` the language switch and "Sign out" wrap to the second row; in `en` only "Sign out" does. Targets are at least 34 x 44 px |
| Keyboard order in the header | PASS | Name, Help, UK, EN, Sign out, then page content. Matches the order on screen |
| Visible focus | PASS | `:focus-visible`, solid 3 px `rgb(15, 90, 99)` outline on each stop |
| Current page marked on `/help` only | PASS | `aria-current="page"` and a different visual style on `/help`; no `aria-current` in the header on an article, "Article not found" or the five city pages |
| Focus on the `h1` after moving within the panel (`uk`, keyboard) | PASS | Header link from `settings`, from an article and from the city list; search list to `panel-first-steps`; related article; "All help articles" from an article and from "not found"; brand link; browser Back. The `h1` had focus with a visible outline, and the document title matched the page |
| Help link on the five city pages, `uk` and `en`: place | PASS | One link per page, directly after the `h1`, before "All cities" |
| Help link: accessible name | PASS | "Довідка: {article title} (відкриється в новій вкладці)" / "Help: {article title} (opens in a new tab)"; each title equals the `h1` of the article that opens |
| Help link: keyboard and new tab | PASS | One Tab from the heading, Enter opens the correct article in a new tab in the same language; the city page stays in the first tab with focus on the link |
| Help link at 360 and 320 px | PASS | Wraps inside 16 px margins, no sideways scroll, height 24 to 72 px, focus outline surrounds all lines (screenshot at 320) |
| `/help/panel-first-steps`, `uk` and `en`, 360 px | PASS | One `h1`, `h2` subheadings, real `ol`/`ul` lists, no Markdown signs, `lang` attribute follows the language, link texts are the article titles, no sideways scroll (also at 320) |
| "Article not found" at 360 and 320 px | PASS | No sideways scroll |
| axe, tags WCAG 2.0, 2.1, 2.2 A and AA (`uk`, 360 px): `/help` | PASS | 0 violations, 0 incomplete |
| axe: `/help/panel-first-steps` | PASS | 0 violations, 0 incomplete |
| axe: `/help/no-such-article` | PASS | 0 violations, 0 incomplete |
| axe: city `settings` with its help link | PASS | 0 violations, 0 incomplete |

## Findings
None. The accepted minors B-04 to B-06 of 8c-1 were not re-examined or counted.

## Not covered
- Screen reader listening; names and roles were read from the DOM and the accessibility tree only.
- Tables, commands, search announcement and the other articles (excluded by the scope).
- 200% text size, forced colours, reduced motion.
- Browsers other than Chromium.
- Help link while a city page is loading, empty or failing.
- axe in `en`, on the other four city pages, or at desktop width.

The account language was set back to `uk`. No product file was changed and no test suite was run.
