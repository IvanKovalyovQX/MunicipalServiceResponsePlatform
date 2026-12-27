# NFR accessibility: stage1-help-portal (round 1)

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. Minors: 2.

## Scope and environment
- Narrow pass from `risk.md` section 4 and `test-plan.md` 7.2; criterion AC-NFR-01 (WCAG 2.2 A and AA).
- Staff portal `http://localhost:8774` (disposable copy), headless Chromium, Playwright 1.66.1, axe-core 4.14.1.
- PL, PA, EX and a signed-out guest, in `uk` and `en`, at 360 and 320 px; 200% text at 1280 and 360 px (root font size set to 200%, not browser zoom).
- No tester or reviewer report was read. No test suite was run.

## AC-NFR results

| Part of AC-NFR-01 | Result | Evidence |
|---|---|---|
| No page-wide horizontal scroll | PASS | `scrollWidth` not above the window width on the list, both search states, every article of PA (3), PL (9) and EX (`complaints-executor`), "not found", "Complaints", and the guest "Sign in" and `staff-access`, at 360 and 320 px. Seven-entry PA menu wraps in both languages |
| Wide tables and commands scroll in their own named area by keyboard | PASS | Checked on `settings`, `platform-admin-setup`, `staff-management`, `categories`, `routes`, `complaints-view` at 360 and 320 px: each area is reached by Tab, has the name "Table: ..." or "Command: ...", a 3 px focus outline, and arrow keys reach the far edge; the page does not move |
| Keyboard: menu, search, result, article, back, links | PASS | Tab order follows the page; every stop had a visible outline. Menu "Help", a search result, "All help articles", related links, the public "Sign in" link and the help links on "Sign in" and "Complaints" work with Enter |
| Focus on the new heading after a link in the same tab | PASS | `h1` focused after: menu, result, back link (also from the public article), related links (`departments` to `categories` to `staff-access`, `departments` to `routes`, `platform-admin-setup` to `staff-access`), public article to "Sign in"; also after browser Back. A new tab starts at the document, as expected |
| Result number and "nothing found" announced | PASS (DOM) | `role=status` is present and empty before typing, and the same node receives "Знайдено статей: N" / "Articles found: N" and the "nothing found" text. No screen reader was run |
| Labelled search with hint | PASS | `label` "Пошук у довідці" / "Search the help"; `aria-describedby` holds the hint of 4.6 |
| Link names | PASS | "Довідка: {title} (відкриється в новій вкладці)" / "Help: {title} (opens in a new tab)"; results and related links are the article titles |
| Headings, tables | PASS | Exactly one `h1` on every page checked, no skipped level; every table has `th scope="col"` and no empty header cell |
| Page language, interface language | PASS | `html lang` and the page title follow the switch |
| Contrast | PASS | No axe violation. axe left `color-contrast` incomplete for the two code blocks of `platform-admin-setup`; checked by hand: `rgb(23,48,58)` on white, well above 4.5:1. Focus outline `rgb(15,90,99)` on a near-white ground |
| axe on each page | PASS | WCAG 2.0, 2.1 and 2.2 A and AA tags, 360 px: no violation on any page above |
| 200% text | PASS | No page scroll and no clipped text on `/help`, `settings`, `platform-admin-setup`, `complaints-view`, `staff-access` (signed in), `staff-management`, "not found", "Complaints" |
| "By automated tests" clause (stories with axe, parser on all articles) | NOT RUN | Test suites were outside this task |

## Findings

### M-1 (minor): on a phone the other columns of the `settings` table are easy to miss
- Reproduce: PL, `en`, 360 px, `/help/settings`, section "The settings".
- Evidence: the scrolling area is 326 px wide and the first column alone is 340 px (the three columns are 340, 107 and 96 px). Only "Setting" and the setting names are visible; no part of the next column shows. In `uk` the first column is 289 px, so about 37 px of the next one shows. In the browser used here there is no visible scrollbar at rest.
- Why minor: a data table may scroll (WCAG 1.4.10 exception), AC-NFR-01 asks for exactly this area, and it works by touch, pointer and keyboard.
- Suggested fix: limit the width of the first column on narrow screens (`packages/ui/src/help/help.module.css`, `.scroll th, .scroll td`, together with `min-width: 34rem`), or add a visible cue that the table continues.

### M-2 (minor): at 200% text on 360 px a long heading word breaks in the middle
- Reproduce: PL, `uk`, 360 px, text size 200%, `/help/settings`.
- Evidence: in the `h1` the last letter of "Налаштування" wraps to the next line. Nothing is lost or clipped, so no criterion fails.
- Suggested fix: none required; `hyphens: auto` on headings would read better. It comes from shared page styles, probably older than this slice (not verified).

No pre-existing barrier in the header or the language switch was found.

## Not covered
- Real screen reader (VoiceOver, NVDA) and speech of the status region; real phone and touch; Firefox and Safari; forced colours.
- Keyboard activation of every link on all nine articles; Tab walk of the "not found" page (its link is the same component as on articles).
- Help links on "Request access" (before and after sending), on moderation, requests and staff screens, and in empty or error states.
- 200% text on the guest pages; browser zoom.
- Session warning or session end while reading an article.
- Working screens themselves (excluded by `risk.md`).

## Notes on the run
- No product file, test or spec was changed and no data was created. The language of the three accounts was switched during the run and set back to `uk`; the sessions were left to expire.
- Working files: scripts and screenshots in `/private/tmp/claude-501/s/779546237886/scratchpad/a11y-8c/`, a few screenshots in `/Users/ivn/Documents/github/mspr/.playwright-mcp/` (git-ignored).
- The first scripts, and the first stub of this report, were written with shell redirection before the guard blocked an in-place edit. After that block only the Write tool was used for files; the remaining checks ran in the Playwright tool.
