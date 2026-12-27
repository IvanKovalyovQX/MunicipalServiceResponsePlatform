# Code review: stage1-help-portal (slice 8c-1), round 1

**Verdict: CHANGES REQUESTED.** Blockers 0, majors 1, minors 3.

## Scope

Working tree against `2998e18`: `apps/service-portal`, `packages/ui/src/help`, `packages/ui/package.json`, `packages/i18n`, `docs/help`, `scripts/help.spec.mjs`, `turbo.json`, the `ARCHITECTURE.md` change. Not reviewed: `REQUIREMENTS.md`, `SLICES.md`, `reviews/pipeline.stage1-admin-reasons.md` (already approved), `reviews/acceptance-state/`.

No defect was found in product behaviour that breaks a criterion. The major is a missing proof for a P1 criterion.

## Findings

### M-1 (major): no test sees whether paragraphs, lists, table cells or bold of an article reach the page (AC-02, P1)

- **Where:** `packages/ui/src/help/help.stories.tsx`, `shows()` (from line 144); the code it should protect is `packages/ui/src/help/article-view.tsx:9-39` and `:53-63`.
- **Defect:** `shows()` compares the `h1`, the `h2`/`h3`, the links, the number of `table` and `pre`, the header cells, and the absence of Markdown signs. It never compares the text of the page with the article, and never looks for `strong`, `ul`, `ol` or filled `td`. The parser tests prove the parsed blocks, not what is rendered. `readByGuest` in `apps/service-portal/src/help-pages.stories.tsx:180` compares only the `h2` list, although its comment says "the whole article" (AC-04, P1).
- **Code changes that no test notices:**
  - `article-view.tsx:26`: `case 'paragraph': return null;`. Every article loses its paragraphs. Headings, tables, links and "no signs" still match.
  - `article-view.tsx:32`: `case 'list': return null;`, or `<ol>` swapped for `<ul>`.
  - `article-view.tsx:11`: `<strong>` replaced by `<span>`.
- AC-02 requires the "whole text: subheadings, lists and tables as such, bold words bold". Test plan 1.2 also says "bold is `strong`"; that assertion was not written. None of the 17 deliberate breaks covers it.
- **Confidence:** high, from reading every story and spec that renders an article, and the story runner (language, width, axe). The mutations were not run, because the regression uses this tree.
- **Suggested change:** in `shows()`, derive the expected content from `article.blocks` and compare it with the page: the texts of `p`, of `ul > li` and `ol > li`, of `th`/`td`, and the texts of `strong` with the bold parts, each in order. Then make the three breaks above once and record them.

## Minors (backlog, no effect on the verdict)

- **m-1. The parser accepts some syntax that it should refuse** (`packages/ui/src/help/markdown.ts:17`, `:110-123`; spec 5.3, D-16). Checked by running `parseArticle` on short inputs. Accepted without an error, and shown with the signs: `~~old~~`, `(_word_)`, `## Head ##`, and list items that start with another block (`- - a`, `- # a`, `- > q`). A line break made with two spaces at the end of a line is lost. No present article uses any of these. Suggestion: add `~~` and an underscore after any non-word character to `UNSUPPORTED`, refuse trailing `#` and trailing double spaces, and refuse a block sign at the start of an item, with rows in the table test.
- **m-2. The error names the first line of a paragraph, not the wrong line** (`markdown.ts:131`). `ok line` followed by `bad [a](b)` is reported at the line of `ok line`. No present article has a paragraph of several lines.
- **m-3. The session warning on the public article has no test** (`apps/service-portal/src/help-pages.tsx:96`; spec 4.2). Removing `<SessionWarning>` from `PublicArticle` leaves every story green. The code is correct, and no criterion names the warning there.

## What was checked and is in order

- **Unfinished work.** Links in the menu, list, article, related articles and "not found" are router links; `WorkProvider` stays above all routes. The route table in `routes.tsx` equals the old one plus the two help routes. Links on working screens have `target="_blank"`.
- **Session.** `useVisitor` holds the same hook and effect that `Protected` had. The public article shows for a guest, while checking and after a failed check; a recorded end of the session removes the menu and restores "Sign in".
- **Return paths.** The pattern is anchored; `/help/../2fa` is normalised before the check and refused; foreign addresses are still refused; a query is dropped.
- **Role filter.** List, search and direct address use `articlesFor`; `constructor` and `__proto__` are not found, because the lookup is in a list.
- **Search.** Every part, title first, role order, NFC, five apostrophes and visible text only match 4.4. The text is only in component state.
- **Articles.** The sentences of 5.7 and 5.8 were compared with `postgres-staff-reads.ts` (city and unit limits, order), `complaint.ts` (`isOverdue`), `settings.ts` (overdue run every 5 minutes, at most 10) and `refresh.ts`; no contradiction found. The city synchronisation ("2 minutes") rests on the specification, not on a new check. No other article keeps the corrected claims.
- **Other applications.** `@msrp/ui/help` is a separate entry, not re-exported, imported only by the staff portal. No existing component of `packages/ui` changed. `citizen-web` and `admin-panel` get only the interface strings of 4.6 through `packages/i18n`.
- **Existing assertions.** None weakened, removed or skipped. The menus gain `/help` last; every earlier return-path row stays.
- **`turbo.json`.** The three tasks keep `dependsOn`, `outputs` and `env` and gain the input. No other cached task was found that reads the articles.

## AC to test

| AC | Planned layer | Test found | Fails when the behaviour breaks? |
|---|---|---|---|
| AC-01 P1 | integration | `help-pages.stories.tsx:116-134`; `articles.spec.ts:17`; `access.spec.ts:6` | Yes |
| AC-02 P1 | integration | `help.stories.tsx` `shows()`, `CommandAt360`; `help-pages.stories.tsx:252`; `markdown.spec.ts:9`; `articles.spec.ts:49` | **Partly: M-1.** Headings, commands, related links yes; paragraphs, lists, cells, bold no |
| AC-03 P2 | integration | `help-pages.stories.tsx:137-177`, `:239`; `access.spec.ts:56` | Yes |
| AC-04 P1 | integration | `help-pages.stories.tsx:180-237`; `afterEach` of `sign-in.stories.tsx`, `request-access.stories.tsx` | States and links yes; the text of the article: M-1 |
| AC-05 P1 | unit | `search.spec.ts:13-73`; `help.stories.tsx` `SearchFound` | Yes |
| AC-06 P2 | integration | `help.stories.tsx` `SearchNothing`, `SearchBlank`, `SearchKeptOnLanguageChange`; `help-pages.stories.tsx:336`, `:350` | Yes |
| AC-07 P2 | integration | `access.spec.ts:32`; `expectHelp` in the `afterEach` of the screen stories; `help-pages.stories.tsx:283`, `:304` | Yes |
| AC-08 P2 | unit | `scripts/help.spec.mjs` (AC-08); `articles.spec.ts:77` | Yes |
| AC-09 P2 | unit | `scripts/help.spec.mjs` (AC-09) | Yes |
| AC-10 P2 | unit | `scripts/help.spec.mjs` (AC-10, two tests); `markdown.spec.ts:44-84`; build check in the pipeline report | Yes |
| AC-NFR-01 P2 | integration | `help.stories.tsx` `WideTableAt360`, `CommandAt360`, `KeyboardOnly`; `help-pages.stories.tsx:252`; `markdown.spec.ts:86`; `complaint-texts.spec.ts` | Yes |

E2E budget 0 is kept.

## Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-help-portal`: "acceptance criteria intact", exit 0.
- Run: a throwaway script outside the repository that calls `parseArticle` with short inputs, exit 0 (evidence for m-1 and m-2).
- Not run: test suites, build, lint, type check, Storybook (the regression runs in this tree). The green results and the AC-10 build check are the developer's, read from the pipeline report.

## Result

**CHANGES REQUESTED**: 0 blockers, 1 major (M-1), 3 minors.

---

# Round 2

**Verdict: PASS.** Blockers 0, majors 0. Open minors 3, unchanged, in the backlog (B-01 to B-03).

## Scope

M-1 and the lines of its fix: `packages/ui/src/help/help.stories.tsx:146-169`, `:192-203`; `apps/service-portal/src/help-pages.stories.tsx:183-186`. By file times, these two are the only source files under `apps`, `packages`, `docs/help` and `scripts` changed since the round 1 report.

## M-1: FIXED

- `shows()` compares every `p`, `li` (with its `UL` or `OL`), `th`, `td` and `code` in `main` with the blocks of the article, by exact text and in order, and separately every `strong` with the bold parts. The list of related articles is left out by `nav` and is checked by the links assertion. A missing, extra, moved or wrongly tagged piece fails.
- The expected values come from the parsed blocks, not from the page. The parser has its own tests (`markdown.spec.ts`, `articles.spec.ts`).
- `readByGuest` looks for every line of the article text in `main`. It does not check order or bold; `StaffAccess` in `packages/ui` does that for the same article and component.
- The logs of the deliberate breaks agree with the content of the articles:

| Break | Failed of 41 | Stories that stay green among the articles, and why |
|---|---|---|
| none | 0 | |
| `paragraph` returns null | 15 | none: 11 articles and 4 public stories fail |
| `list` returns null | 14 | `PlatformAdminSetup`, which has no list |
| `<ol>` as `<ul>` | 9 | `PlatformAdminSetup` and `ComplaintsView`, which have no numbered list |
| `<strong>` as `<span>` | 10 | `PlatformAdminSetup`, which has no bold |

## The fix itself

No new blocker or major. No assertion was removed or weakened; no skip, wait or retry was added. AC-02 and AC-04 in the table of round 1 are now "Yes" without a reservation.

## Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-help-portal`: "acceptance criteria intact", exit 0.
- Read, not run: the developer's script `m1.py` and logs `m1-*.log`.
- Not run: suites, build, Storybook, lint, type check, as the task asks.

## Result

**PASS**: 0 blockers, 0 majors, 3 minors in the backlog.
