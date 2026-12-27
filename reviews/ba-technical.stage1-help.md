# Technical analysis: stage1-help (slice 8c)

Lens: architecture and implementation. Code at `2998e18`. No test suite was run. One `turbo --dry` listing and three read-only counting scripts were run.

## 1. Inputs reviewed

- `docs/app-core/`: `REQUIREMENTS.md` section 10, `SLICES.md`, `README.md` (stages), `ARCHITECTURE.md` (services, repository, data, admin API), `app.md`; `docs/PROJECT-SPECIFICATION.md`, targeted.
- All 11 English articles in full. The Ukrainian ones by script (front matter, syntax, button names) and by targeted search. `scripts/help.spec.mjs`.
- `apps/admin-panel/src`: router, `Protected`, header, city pages, settings form, `paths.ts`, `session.ts`.
- `apps/service-portal/src`: router, `Protected`, `access.ts` and its test, header, home screen, `work.tsx`.
- `packages/ui` (page, header, exports, Storybook test runner), `packages/i18n`, `turbo.json`, `ci.yml`, the gateway's admin routes, the `catalog-service` migrations.

**Not inspected:** the Ukrainian wording as a reader; every sentence of every article against the screens; `citizen-web` beyond its imports; production hosting (none exists in the repository).

## 2. Requirement to implementation

| ID | Today | Status | What would change |
|---|---|---|---|
| DOC-01 Help section | 11 articles in two languages are files. No route, menu entry or screen. `catalog-service` has no help table in its five migrations, and the gateway has no help route | NOT IMPLEMENTED (texts exist) | A section in both applications, shared code in `packages/ui` |
| DOC-02 by role | `roles` in the front matter of every article; the pairs are checked. Executor 2, controller 2, portal admin 3, platform admin 9 | PARTIAL | Filter by `me.role`, which both applications already have |
| DOC-03 two languages | Pairs of files, checked by `help.spec.mjs` | PARTIAL | Show the article of the page language |
| DOC-03 search | None. The word rules in `geo-service/src/domain/search-text.ts` are private to that service | NOT IMPLEMENTED | Search in the browser |
| DOC-04 links | None. "Complex screens" is not defined | NOT IMPLEMENTED | Links on the pages chosen in Q-5 |
| DOC-05 updated docs | Each slice updated its articles. Some statements are missing or wrong (C-5) | PARTIAL | Correct those texts |

## 3. Feasibility and boundaries

### F-1. How the articles reach the applications

| Option | Effort | Consequence |
|---|---|---|
| **A. Built into the applications from `docs/help`** (recommended) | 0 services, no contract, no migration | Texts always match the released screens (DOC-05). A correction needs a release. No access control by the server |
| B. `help_article` in `catalog-service` with a read API | 2 services, 2 applications, migration, import of files, contract, pacts, permission matrix | Exceeds the slice limit. Needs rules for files against edited rows. Useful only with an editor |

A is feasible: both applications are Vite, and `packages/ui` is consumed as TypeScript source. All 22 files are 84 KB, about 21 KB compressed; the main scripts are 532 KB (panel) and 602 KB (portal) uncompressed. Loading `docs/help` through Vite from a workspace package was **not tried**; prove it first in the build, `vite dev` and Storybook.

Placement: a separate entry such as `@msrp/ui/help`. Not the main entry of `packages/ui` and not `packages/i18n`: `citizen-web` loads both, and i18n loads every text at start.

### F-2. What belongs to a later stage

`README.md` puts "Documentation editor" in stage 3. So `/admin/help-articles` is stage 3, and `help_article` with its `version` only makes sense with it. No ADM requirement mentions editing help. `ARCHITECTURE.md` already calls the files "initial help articles", which fits A now and an import later.

### F-3. Safe rendering

The articles use a small part of Markdown: headings 1 to 3, paragraphs, one level of bulleted and numbered lists, tables, bold, and one kind of code block. There are no links, images, inline code, quotes or HTML. `<address>` and `<name>` occur only inside code blocks and must appear as text.

- Build React elements only; never `dangerouslySetInnerHTML`.
- A small parser of this subset needs no dependency. A Markdown library plus a table extension would be a new dependency, which `app.md` makes a question if major (Q-7).
- With an own parser, a test must fail on any syntax it does not know. Otherwise a later article breaks silently.
- Every article repeats its title as `# heading`, and `PageLayout` already renders the `h1`. The first heading must be dropped, or the page has two.

### F-4. Navigation and session

- `toPanelPath` accepts only city addresses, and `toPortalPath` only `PORTAL_PATHS` and complaint cards. Without a change, a help address is lost after sign-in and the person lands on the first page.
- Both `Protected` components fit. The portal's takes a `PortalPath`, so `/help` joins `PORTAL_PATHS`, `canOpen` and the menu titles.
- The panel header has no menu; the portal has one per role.
- Reading sends no requests, so the 30-minute limit runs on, with the existing warning. No change needed.

## 4. Conflicts and gaps

| # | Severity | Finding | Evidence |
|---|---|---|---|
| C-1 | HIGH | Two applications are named and the limit is one. See section 9 | Slice limits, `SLICES.md` |
| C-2 | HIGH | **Stale builds.** Turbo does not see `docs/help`: neither `build` nor `test:unit` of either application has a help file among its inputs. After a text correction a cached build would keep the old text. The inputs must be declared, or the articles moved into a package | `turbo --dry`, `turbo.json` |
| C-3 | MEDIUM | **Role division is not protection.** With option A, anyone who can load the application's files can read every article, including the two server commands in `platform-admin-setup`. The articles hold no secrets that I found. Invariant 4 concerns services, so it is not broken, but the human should accept this knowingly (Q-2) | `docs/help/en/platform-admin-setup.md` |
| C-4 | MEDIUM | **`staff-access` is needed by people who cannot sign in**: requesting access, first sign-in, lost phone, forgotten password. Behind sign-in it cannot help them (Q-3) | `docs/help/en/staff-access.md` |
| C-5 | MEDIUM | **Texts to correct before they are shown** (Q-6). (a) `routes` says only a portal administrator sees complaints in "Unrouted", and `departments` says the same of units without executors. Controllers of the city and platform administrators see both, and `complaints-view` says so for "Unrouted". (b) No article explains why a complaint is a priority; decision D-14 of `stage1-deadline` sent this to 8c. (c) `departments` promises a unit "within about a minute", the product specification 2 minutes (B-18) | `access.ts`, `postgres-staff-reads.ts` lines 24 to 45, `staff-requests.ts` line 57, `backlog.stage1-admin-departments.md` |
| C-6 | MEDIUM | **A link can lose typed data.** The panel's settings form keeps its values in the page and has no warning on leaving; the page's existing city links have the same effect. The portal keeps unfinished work above the router, so moving inside it is safe (Q-5) | `settings-form.tsx`, `work.tsx` |
| C-7 | MEDIUM | **Ukrainian word forms.** Matching the start of a word finds "категорі" in 6 articles but "категорія" in 2; "причин" in 4, "причина" in 1. Apostrophes also differ: the articles use `’`, keyboards often give `'` (Q-4) | Count over `docs/help/uk` |
| C-8 | MEDIUM | **Tables on a phone.** No table component exists. Tables have up to three columns with long text; the page must not scroll sideways at 360 px. A scrolling table must be reachable by keyboard | `test-runner.ts`, `settings.md` |
| C-9 | LOW | **The Storybook check would refuse one article.** In Ukrainian it rejects two Latin words in a row; `platform-admin-setup` contains `pnpm staff:create-admin`. Exempt code blocks narrowly, without weakening the check elsewhere | `test-runner.ts`, `wrong` filter |

## 5. Drift between documents and code

| Place | Problem | Rely on |
|---|---|---|
| `ARCHITECTURE.md` line 178 against 353 and `README.md` | The table is marked "step 8", the endpoint "later", the editor stage 3. Neither is built | `README.md`: stage 3. Correct line 178 in this slice |
| `ARCHITECTURE.md` line 71 | `catalog-service` "owns" help articles. It has none | Code. Mark as stage 3 |
| `PROJECT-SPECIFICATION.md` lines 27 and 186 | Say moderation and reopening are not built; line 7 admits this is outdated | Code: built and accepted (6b). The help articles describe both |
| `.claude/CLAUDE.md` | Says `PROJECT-SPECIFICATION.md` does not exist yet | It exists. Outside this slice |

## 6. Regression risks

- **Portal menu:** `access.spec.ts` compares the exact menu of each role, `home.stories.tsx` the exact links. Both must change deliberately. A portal admin gets a seventh menu entry; check 360 px.
- **Panel pages:** `settings.stories.tsx` and `reasons.stories.tsx` read all links inside `main`. A help link there changes the lists they see.
- **Return after sign-in:** the address rules protect against foreign addresses. Extend them by exact pattern and keep all present refusals in `access.spec.ts` and `session.spec.ts`.
- **Article checks:** `help.spec.mjs` compares exact sentences, and its routes test reads the accepted `stage1-admin-routes` specification. Correcting C-5 may touch checked sentences; change the check only with the approved text.
- **Resident application:** must not grow. Compare its build before and after.
- No service, event, pact or migration changes with option A.

## 7. Questions

**Q-1. Where do the articles come from in stage 1?**
A. Built into the applications from `docs/help`; table, API and editor stay in stage 3. B. `catalog-service` with a read API now.
**Recommended: A.** Consequence: a text correction needs a release; `ARCHITECTURE.md` is corrected.

**Q-2. How strict is the division by role?**
A. Each person sees and finds only the articles of their role; another article's address shows "not found". The files are not secret. B. Everyone signed in sees all articles, grouped by role. C. The server refuses articles of other roles (needs Q-1 B).
**Recommended: A.** Consequence: articles must never contain secrets; the specification says so.

**Q-3. Can `staff-access` be read without signing in?**
A. Yes, only this article, in the portal, linked from "Sign in" and "Request access". B. No.
**Recommended: A.** Consequence: one public page and one more criterion. With B, the people it is written for cannot read it.

**Q-4. How does search work?**
A. In the articles of the person's role and the page language, over title and text; every typed word must match the start of a word; case and apostrophe style do not matter; title matches come first; a clear message when nothing is found. B. A, plus tolerance for Ukrainian word endings. C. Titles only.
**Recommended: A**, with a hint to type the beginning of a word. Consequence: "категорія" finds fewer articles than "категорі". B needs a word-ending rule or a library and more tests.

**Q-5. Which screens link to help, and how?**
Proposed list. Portal: complaint list, "Unrouted" and complaint card (the article of the role), "Moderation", "Access requests", "Staff". Panel: categories, departments, routes, settings, rejection reasons.
A. This list, opening in a new tab, with the link saying so. B. This list, in the same tab. C. Forms and dialogs too.
**Recommended: A.** Consequence: nothing typed is lost (C-6). Links lead to an article, not to a section of it.

**Q-6. How far does "complete documentation" go here?**
A. Correct the three points of C-5, and have one person compare each article with its screens during acceptance. B. Only show the existing texts. C. Rewrite and extend all articles.
**Recommended: A.** Consequence: known errors are not published; other findings go to the backlog unless they mislead.

**Q-7. Own small renderer or a Markdown library?**
A. Own renderer of the used subset, with a check that refuses other syntax. B. A library with a table extension.
**Recommended: A.** Consequence: no dependency; links or images in articles need an extension later.

**Q-8. Split the slice?**
A. Two slices, section 9. B. One slice with a recorded exception to the limit.
**Recommended: A.**

**Q-9. Does a platform admin see the same articles in both applications?**
A. Yes, all nine in both. B. Each application shows only articles about itself.
**Recommended: A.** Consequence: no new field in the articles; the texts already name the application they describe.

Defaults, no answer needed unless you disagree: address `/help` and `/help/{slug}` in both applications; "Help" is the last menu entry; switching the language keeps the article; search text is not kept in the address; an unfinished search is not saved.

## 8. Lower-priority notes

- `platform-admin-setup` is for whoever runs the server, also before any administrator exists. It stays useful in the repository; showing it is harmless under Q-2 A.
- `staff-access` describes the portal's session only. The panel has the same limits; one sentence could say so.
- Automatic comparison of bold words in articles with interface texts is possible: only a few, mostly emphasis or inflected forms, do not match today. Not required.
- If articles are loaded separately from the main script, a failed load needs its own message and retry. At 21 KB compressed, loading them with the application is simpler.

## 9. Split

| Slice | Contains | Estimated criteria |
|---|---|---|
| **8c-1, staff portal** | Shared loader, renderer, search and list in `packages/ui`; `/help` in `service-portal`; roles, languages, links from portal screens; the public article (Q-3); build inputs (C-2); corrections of `ARCHITECTURE.md` and all of C-5 | 9 to 10 |
| **8c-2, admin panel** | The same section in `admin-panel`, header entry, return after sign-in, links from five pages | 4 to 5 |

All four roles use the portal, so 8c-1 alone delivers DOC-02 and DOC-03 in full. DOC-01 and DOC-04 are complete only after 8c-2. `SLICES.md` needs the split recorded.

Tier: **Standard** fits. With Q-1 A no rule of permissions, personal data or contracts changes. Q-1 B or Q-2 C would need a new assessment.

## 10. Verdict

**MINOR QUESTIONS.** Nothing blocks the work technically. Q-1, Q-2, Q-3 and Q-8 must be answered before the specification; the others have safe defaults.
