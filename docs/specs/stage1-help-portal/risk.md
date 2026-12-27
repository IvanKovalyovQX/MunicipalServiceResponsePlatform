# Risk triage: stage1-help-portal (slice 8c-1)

Date: 2026-12-26, code at `2998e18`. By reading only: nothing was run. Inputs: REQUIREMENTS (DOC-01 to DOC-06, NFR-01 to NFR-03), `reviews/reconcile.stage1-help.md` (all answers agreed), both BA reports, the articles, targeted reads of the portal code. `spec.md` was not available. `SP` is `apps/service-portal`, `UI` is `packages/ui`.

## 1. Tier: Standard

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. One static article gets a page without sign-in (Q-4). No server rule, session, CSRF or gateway change; the role filter is for clarity (Q-3) |
| Migrates existing data | No |
| Breaks a contract a deployed consumer uses | No. No API or event change |
| The human asks | No |

It becomes Critical if the design adds a public or role-checked endpoint, or changes session, CSRF or gateway code.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes, low | Articles filtered by `me.role`; `staff-access` without sign-in; `/help` joins the return path after sign-in (`access.ts`, `toPortalPath`) |
| `pii` | no | The articles hold placeholders, no personal data; the search text is not stored or sent |
| `money` | no | No quota or payment |
| `data-integrity` | no | No schema, write or concurrency |
| `external-input` | yes, low | `{slug}` from the address and the search text; article files come from the repository only |
| `perf` | no | About 84 KB of text in the repository, at most 9 articles for a role, no request added by search |
| `ui` | yes | New section, renderer, search, menu entry and links (DOC-01, DOC-03, DOC-04) |
| `public-contract` | no | `/help/{slug}` is used only by the application itself |

## 3. Risks

| ID | Likelihood | Effect | Risk | Handling | AC? |
|---|---|---|---|---|---|
| R-1 | high | high: misleads staff | **A corrected or new text is still untrue.** `help.spec.mjs` proves that sentences exist, not that they are true. The new priority and deadline text can state a number that is a city setting (ADM-08) | Name the corrections and new topics in the spec. No fixed deadline or threshold in the text. Each statement checked against code in review and against screens in acceptance, in both languages | **yes** (topics and roles) |
| R-2 | high | medium: unfinished work lost | **A link reloads the portal.** Q-8 links open a new tab, but the own renderer in `UI` has no router: a plain `<a href>` between articles (D-7), in the list or in "not found" reloads the application. `WorkProvider` keeps request drafts and an open dialog in memory only, and `beforeunload` does not guard those two (`work.tsx`) | Navigation inside Help goes through the router; the renderer receives the link element or a callback from the application | **yes**: unfinished work survives opening Help from the menu and moving between articles |
| R-3 | medium | medium: dead end | **Cross-links and roles disagree.** An article for several roles that links to an article of one role leads others to "not found". In public `staff-access`, any link leads a signed-out reader to sign-in | A check over all articles: every target is visible to every role of the source; `staff-access` has no link that needs sign-in | **yes** |
| R-4 | medium | medium: feature looks broken | **Search misses.** Matching the Markdown source misses a phrase across `**bold**` and finds `roles` or `slug`; apostrophes `’ ' ʼ` differ; stripping combining marks after NFD turns `й` into `и` and `ї` into `і` | Search the shown title and text, after the role filter; NFC, lower case, one apostrophe. Data-driven unit tests with Ukrainian words | **yes** |
| R-5 | medium | medium: text lost or garbled, silently | **Renderer subset.** `<address>` and `<name>` in code must show as text; `--` commands, table cells, numbered lists with nested text, a new syntax in a later article | React elements only, no `dangerouslySetInnerHTML`; all 22 files parsed in a test; unknown syntax fails it (D-8) | **yes** |
| R-6 | medium | medium: reader thrown to sign-in or blank page | **The public page has three states:** signed out, signed in, session check failed or slow. Reusing `Protected` redirects guests; skipping it for staff loses the menu and the session warning | The article shows in all three states. A signed-in person keeps menu and warning. Links to it from "Sign in" and "Request access" must not lose a typed form | **yes** |
| R-7 | medium | low: wrong page | **Return after sign-in.** `toPortalPath` sends unknown addresses to `/`. A new pattern that is too wide weakens the foreign-address refusal. A slug looked up in a plain object (`/help/constructor`) can crash | Exact pattern; all present refusals kept in the specs; look up in a list or `Map` | **yes** |
| R-8 | medium | medium: old text shown | **Stale build.** `docs/help` is outside the inputs of `turbo.json`, so a cached build keeps the old text, also the one the testers open | Declare the input; prove that a changed article changes the next `pnpm build` | build check, not an AC |
| R-9 | low | low | **Too much is bundled.** A wide glob would publish any later file under `docs/help` to everyone, and the loader in the main `UI` entry would grow `citizen-web` | Only `{uk,en}/*.md`, front matter roles checked against the role list; separate export; compare the `citizen-web` build | no (review) |
| R-10 | medium | medium | **Tables and commands on a phone.** Three columns of long text, unbroken commands; a scrolling block must be reachable by keyboard | Stories with the real `settings` and `platform-admin-setup` articles at 360 px | NFR-1 |
| R-11 | low | low | **Accepted steps and known limits** | `access.spec.ts` menu lists, `home.stories.tsx`, story link lists, `help.spec.mjs` sentences, `ARCHITECTURE.md`. The Storybook language filter already skips `code`: render commands as `code`, do not widen the filter. Files are readable by anyone who loads the application (Q-3, accepted): no secrets in articles | no |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | `auth`, `external-input` present, no new mechanism and nothing secret | See below |
| performance | **no** | no `perf` trigger | - |
| accessibility | **yes**, narrow | `ui` | Only the Help list, search, article, "not found", public `staff-access`, the new menu entry and links: one `h1` and ordered headings; tables with header cells; focus on the heading after opening an article; number of results and "nothing found" announced; search has a label; link names say which article and that a new tab opens; keyboard only, including scrolling blocks; 360 px in `uk` and `en` with the seven-entry menu of a portal admin. No audit of the working screens themselves |

**Security: why not.** No server change. Tests and code review cover the role filter in list, search and direct address, the guest on every `/help` address except `staff-access`, the return-path refusals and the absence of raw HTML. Run the pass if the diff touches `session.ts`, gateway or service code, renders HTML from a string, or adds a dependency for Markdown.

## 5. NFR criteria needed

1. **Page.** At 360 px in `uk` and `en`, no page-wide horizontal scroll on any article; wide tables and commands scroll inside their own focusable area; the automated WCAG 2.2 AA check reports no violations.
2. **Keyboard and announcement.** Menu, search, result, article and back work by keyboard only; opening an article moves focus to its heading; the search result count or "nothing found" is announced.
3. **Both languages.** Every article of the role renders completely in `uk` and `en` with no raw Markdown, front matter or text of the other language outside commands.

## 6. Exploratory charters

1. Explore the corrected and new articles with each of the four roles beside the real screens and a city with changed settings, to discover statements that are untrue, missing or name a button that the role does not see.
2. Explore Help with unfinished work (request draft, open staff dialog, closing with files) through the menu, article links, browser Back and the new-tab links, to discover lost work or a surprising leave warning.
3. Explore a help tab left open beside a working tab across the session warning, expiry, sign-out and sign-in of another role, to discover articles of the previous role, a lost address or an interrupted reading with no way back.
4. Explore search as a person who does not know the article wording (full word forms, two words, apostrophes from a phone keyboard, button names, pasted phrases, language switch with text in the field), to discover expected articles that are not found and a hint that does not help.
5. Explore `staff-access` as a new or locked-out employee on a phone, from "Sign in", "Request access" and a pasted address, to discover steps that cannot be followed from there or a lost form.
