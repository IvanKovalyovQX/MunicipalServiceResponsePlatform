# Test plan: stage1-help-portal (slice 8c-1)

Base: commit `2998e18`. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, `reviews/reconcile.stage1-help.md`, `docs/app-core/TESTING.md`, the code and the existing tests. No test suite was run for this plan; statements about the code come from reading it, and the search examples of AC-05 and AC-06 were checked with a throwaway script over the present article files. Section 9 lists wording to settle before the approval; the plan assumes the proposed wording.

Short names: SP = `apps/service-portal/src`, UH = `packages/ui/src/help` (new).

## 1. Layer map

The layer in the table is the main one of the criterion (used in the counts); parts in other layers are named in the file column. "Unit" covers pure functions, the article files and build settings; "integration" covers Storybook stories with `play` (components and real portal routes).

New files: **parser** = `UH/markdown.spec.ts`; **search** = `UH/search.spec.ts`; **content** = `UH/articles.spec.ts`; **views** = `UH/help.stories.tsx`; **pages** = `SP/help-pages.stories.tsx`. Existing: **access** = `SP/access.spec.ts`; **help script** = `scripts/help.spec.mjs`; **texts** = `packages/i18n/src/complaint-texts.spec.ts`.

| AC-ID | Behaviour (short) | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Menu entry, list of the role, order | integration | Rendered menu and list of the real routes | pages; content (order per role); access (menu) | `ui` |
| AC-02 | Address, rendering, language, related | integration | What the renderer puts on the page | views; pages; parser | `ui` |
| AC-03 | Not found; return after sign-in | integration | Page of the real route; the return rule is a pure function | pages; access | `ui` |
| AC-04 | Public article, links before sign-in | integration | Three session states of one route | pages; `SP/screens/sign-in.stories.tsx`, `request-access.stories.tsx` | `ui` |
| AC-05 | What the search finds, in which order | unit | Pure function over the real articles | search; views (typing, number) | `ui` |
| AC-06 | Nothing found, empty query, language, nothing sent | integration | State and announcements of the list | views; pages (no request, field empty on return) | `ui` |
| AC-07 | Links on working screens, work kept | integration | Each screen state is a story already | access (screen and role table); existing screen stories; pages | `ui` |
| AC-08 | Deadline and list sections | unit | Words of files, names against i18n | help script; content | `ui` |
| AC-09 | Corrected articles | unit | Words of files | help script | `ui` |
| AC-10 | A changed article reaches the next build and test run | unit | Build inputs and parser error | help script (turbo inputs); parser | `automated` |
| AC-NFR-01 | Texts, 360 px, keyboard, axe, all articles parse | integration | Story runner: axe, width, language | views; pages; parser; texts | `ui` (axe and parsing by the automated tests) |

### 1.1. Test titles

`A01` stands for `stage1-help-portal AC-01`; titles in the files use the full form with the requirement IDs.

| File | Titles |
|---|---|
| parser | `A02 D-16: headings, paragraphs, lists, a table, bold and code are read`; `A02: <address> and <name> and a pipe inside code stay text`; `A10 D-16: syntax that is not supported names the file and the line` (table: link, image, inline code, italics, quote, HTML, nested list, `####`, rule); `A-NFR-01: every article in uk and en is parsed` |
| search | `A05 DOC-03: every part must be found, inside a word too, without regard to capitals`; `A05: title matches come first, then the order of the role`; `A05: the apostrophes ’ ' ʼ ‘ ′ are one, composed and decomposed letters are one`; `A05: bold marks, table bars and front matter are not searched, a phrase across bold is found`; `A05: examples of the criterion on the real articles`; `A06 D-03: articles of other roles are never found` |
| content | `A01 ROLE-01: each role has exactly these articles in this order`; `A01: every article file is in the order list, and every role in front matter exists`; `A02 D-15: see is the same in both languages, as in 4.3, and every target is readable by every role of the source`; `A02: the first heading of each article is its title`; `A04: staff-access names no other article`; `A08: the names in bold in the list section are interface texts of that language` |
| views | `ListExecutor`, `ListPlatformAdmin`, `SearchFound`, `SearchNothing`, `SearchBlank`, `SearchKeptOnLanguageChange`, `ArticleComplaintsExecutor` ... one story for each of the 11 slugs, `WideTableAt360`, `CommandAt360`, `KeyboardOnly`, `UnknownSlug`, `SlugConstructor` |
| pages | `MenuExecutor`, `MenuController`, `MenuPortalAdmin`, `MenuPlatformAdmin`, `OtherRoleArticle`, `GuestSentToSignIn`, `PublicForGuest`, `PublicWhileChecking`, `PublicCheckFailed`, `PublicSignedIn`, `PublicSessionEnds`, `ArticleSessionEnds`, `RelatedAndBack`, `UnsentWorkSurvivesHelp`, `TypingSendsNothing`, `QueryGoneAfterLeaving` |
| access | `A01 D-09: <role> sees and opens only its sections` (existing table, extended); `A03 D-12: returns after sign-in from <value> to <path>` (existing table, extended); `A07 DOC-04: <screen> as <role> opens <article>` |
| help script | `A08 SLA-02: the complaint articles have the approved deadline section, the portal admin also the list section`; `A09 D-06: departments and routes carry the corrected sentences and none of the old ones`; `A02: see is equal in both languages`; `A10 DOC-05: the tasks that read the articles declare docs/help as an input` |

### 1.2. What each part must show

- **AC-01.** `menuFor` gives `/help` last for all four roles. The list story compares the full array of link names and `href`s, so an extra or misplaced article fails.
- **AC-02.** For each article: exactly one `h1`; `h2`/`h3` as in the file; tables have header cells; bold is `strong`; the text of the page holds no `#`, `**`, `|`, `---` or `roles:` outside `code`. `RelatedAndBack` clicks in the real router, checks the heading focus and returns by "All help articles". Language switch keeps the address.
- **AC-03.** access rows: `/help`, `/help/complaints-executor`, `/help/complaints-executor?x=1` (query dropped), `/help/staff-access`, `/help/constructor` (allowed by the pattern), and refusals `/help/`, `/help/A`, `/help/a--b`, `/help/-a`, `/help/a/b`, `/help/../2fa`, `/helpx`, `https://evil.example/help`; every present row stays. `OtherRoleArticle` asserts that neither the title nor a sentence of `settings` is in the document. `SlugConstructor` shows "not found" without an error.
- **AC-04.** `PublicWhileChecking`: `getMe` never resolves. `PublicCheckFailed`: `getMe` fails with 502. Both show the whole article, no menu, the "Sign in" link. `PublicSignedIn`: menu, no "Sign in". `PublicSessionEnds`: after the end is recorded the article stays, the menu goes.
- **AC-05 and AC-06.** The examples of the criteria run against the real files, not fixtures. `TypingSendsNothing`: the count of `fetch` calls after the page has settled does not change while typing. The number and "nothing found" are in a live region that exists before its text changes.
- **AC-07.** access: the whole table of 4.5 including "no access" and no link for `/`, `/help`, `/2fa`. Stories: one link, its name, `href`, `target="_blank"`, added to the existing loading, empty, error and "not available" stories of the complaint list, complaint card, unrouted, moderation, requests, staff, sign-in, request access and `Received`. A helper `helpLink(canvas, globals, slug)` in `SP/story-kit.tsx`. Absence: `home.stories.tsx` (profile and "Section not available").
- **AC-07, work kept (W-4).** `UnsentWorkSurvivesHelp`: with a staff dialog open or a request draft, go through the menu to Help, an article, a related article and "All help articles", and back to the page. The dialog or draft is as left. A plain `<a href>` reloads the frame and fails the story.
- **AC-08, AC-09.** The words of 5.8 and the "New" and "Old" cells of 5.7 are read from `spec.md`, as the 8a-3 test reads table 5.6. The test asserts the number of rows read, so an empty read cannot pass. Present assertions about `routes.md` and `departments.md` stay; none of the replaced sentences is one of them.
- **AC-10.** The script reads `turbo.json` and requires `$TURBO_DEFAULT$` and `$TURBO_ROOT$/docs/help/**` for `service-portal#build`, `service-portal#test:unit` and `@msrp/ui#test:unit`, with `dependsOn`, `outputs` and `env` equal to the general task. It also requires that only `apps/service-portal` imports `@msrp/ui/help` and that no other `packages/ui` entry re-exports it. The behaviour itself is proved once by the build check of 7.3.
- **AC-NFR-01.** `WideTableAt360` and `CommandAt360` set `parameters.windowSize` to 360, then assert that the area is wider inside than outside, can be focused and has the name of 4.6. The runner checks 360 and 1280 px, both languages and axe on every story; its language filter is not widened.

## 2. Placement rules and support code

- Parsing, search, order, role and return rules are unit tests; page states and routing are stories. A check is not repeated at a second layer. The search examples are unit tests; stories show typing and announcements only.
- **No API, contract or E2E tests are added:** no endpoint, event or permission changes; the permission matrix is unchanged.
- **Route table.** `SP/main.tsx` builds its routes inline beside `createRoot`, so stories cannot render them. Move the table to `SP/routes.tsx` (as `apps/admin-panel/src/routes.tsx`) with the `AppShell`; `main.tsx` imports it. Without this AC-03, AC-04 and the router navigation of R-2 have no automated proof.
- **Stories with a session:** `spyOn(api, 'getMe')` with `queryClient.clear()` and `sessionStorage.clear()`, as `answerAs` of the panel; other lists through a `fetch` spy as in `complaints-pages.stories.tsx`.
- **Components** take role, language and links from the caller (spec 5.1), so `views` needs no router or server.

### 2.1. Proof that the arrangement was used

| Claim | Proof in the same test |
|---|---|
| Another role's article is hidden | The same slug is shown for a role that has it (`views`) |
| Nothing found because of the role | The same query finds a result for the portal admin |
| Public article with a failed or slow check | `getMe` was called |
| Typing sends nothing | The spy recorded the calls made on load |
| Work survives | The draft or dialog is asserted before leaving |
| Old sentence removed | The number of rows read from the spec is asserted |
| Wide area scrolls | `scrollWidth > clientWidth` before the focus assertion |

## 3. Existing tests and scripts

No assertion is removed or loosened.

### 3.1. Change deliberately

| File | Change |
|---|---|
| `SP/access.spec.ts` | `/help` added last to all four menu rows; new return rows and the screen table of 1.2 |
| `SP/screens/home.stories.tsx` | `/help` added to the four `menuOf` arrays; assert that no help link is on the profile and on "Section not available" |
| `SP/screens/sign-in.stories.tsx`, `request-access.stories.tsx`, `requests.stories.tsx`, `staff.stories.tsx` | New assertion of the help link. No present story there reads all links of the page; `request-access.stories.tsx` tabs below the new link, so its order is unchanged |
| `SP/complaints/complaints.stories.tsx`, `complaint-card.stories.tsx`, `SP/moderation/waiting-list.stories.tsx` | New assertion only; present link queries are by name or inside the list |
| `SP/story-kit.tsx` | `helpLink` helper |
| `scripts/help.spec.mjs` | The four new tests; every present check stays |
| `packages/i18n/src/complaint-texts.spec.ts` | New entry over `spec.md` `### 4.6` to `## 5.` (Ukrainian column first); used: the new `help` texts and `auth.signIn`. Put the new keys in a namespace of their own, so earlier entries stay exact |
| `turbo.json` | Inputs of 5.4, checked by the script |

### 3.2. Expected unchanged, rerun as guards

`packages/i18n/src/index.spec.ts` (both languages have the same keys); `SP` `session.spec.ts`, `work.spec.ts`, `complaints-pages.stories.tsx`, `complaint-drafts.stories.tsx`, `session-warning.stories.tsx`; `apps/service-portal/test/contract`; all other stories of `packages/ui`, citizen web and admin panel; `tests/e2e` (portal pages gain a menu entry and a link).

## 4. E2E budget

**Zero new journeys, no extension.** The story runner renders the real route table with the real session hooks, so menu, addresses, sign-in redirect, return rule, public access and navigation without reload are proved below E2E. That the loader works in `vite dev` and `pnpm build` is step 1 of the build (spec 5.2) and is seen again by both testers and the build check. A real new tab from a working screen is tried by `tester-b`; the automated test asserts the link's attributes. No Playwright planner or generator work.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:storybook`, `pnpm build`, `pnpm test:e2e`, `pnpm --filter service-portal test:contract`.

Not run, with reason: `test:api` and `test:integration` (no service, database, API or event change). If the diff touches `session.ts`, the gateway or a service, run them.

During development: the new files, `access.spec.ts`, `node --test scripts/help.spec.mjs`, `@msrp/i18n`, `@msrp/ui` unit, Storybook.

## 6. Deliberate breaks

Once, after the tests are green: make the change, see the test fail for that reason, revert, check `git diff`, record it in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | The list is not filtered by role | content; `ListExecutor` |
| 2 | An article is opened without the role check | `OtherRoleArticle` |
| 3 | Search ignores the role | search `A06` |
| 4 | Any part is enough instead of every part | search `A05` |
| 5 | Search over the Markdown source | search (bold phrase, `roles`) |
| 6 | NFD with combining marks removed (`й` becomes `и`) | search letters |
| 7 | Title matches not put first | search order; `SearchFound` |
| 8 | Return pattern `^/help` without an end | access refusals |
| 9 | A link in Help is a plain `<a href>` | `UnsentWorkSurvivesHelp` |
| 10 | The public article goes through `Protected` | `PublicForGuest`, `PublicCheckFailed` |
| 11 | Parser drops unknown syntax silently | parser `A10` |
| 12 | A code block is cut at `<` | parser; `CommandAt360` |
| 13 | A `see` target for one role only, or missing in `uk` | content; help script |
| 14 | The link is missing in the error state of the list | `complaints.stories.tsx` |
| 15 | Executor gets `complaints-view` on a screen | access `A07` |
| 16 | `docs/help` removed from the inputs | help script `A10` |
| 17 | The scrolling area has no `tabIndex` | `WideTableAt360` |

## 7. Acceptance and specialist passes

Each tester gets a disposable copy of its own (own databases, broker space, buckets and ports, `db:seed`, own PL) with a **control page**: stop and start `identity-service` and `complaint-service`, and API calls as a chosen person. One browser profile per person. Testers run no test suites.

| Tester | Criteria | Charters (`risk.md` 6) |
|---|---|---|
| `tester-a` (black box, sees no code) | AC-01, AC-02, AC-04, AC-05, AC-06, AC-NFR-01 | 4 (search without knowing the wording), 5 (new or locked-out employee on a phone) |
| `tester-b` | AC-03, AC-07, AC-08, AC-09 | 1 (texts beside the real screens, changed settings), 2 (unfinished work), 3 (help tab across session end and another role) |

AC-10 is not tried by hand (7.3).

### 7.1. What goes into the brief

`tester-a` reads nothing outside its allowed folders, so its brief holds: the addresses of portal, gateway, email stub and control page; the accounts and how to create PL; the criteria it covers; the tables of 4.1, 4.3 (`see`), 4.5 and 4.6 written out. It gets no source path.

| Criterion | Arrangement |
|---|---|
| AC-01 | Four profiles; note the menu of each role before the slice from the brief (the entries of `access.ts` at `2998e18`, written out) |
| AC-02 | PL; 360 px is not needed here |
| AC-03 | Sign out before each of the three guest addresses; use a fresh profile |
| AC-04 | Empty profile. Stop `identity-service` only for the direct address, then start it |
| AC-05, AC-06 | Give the queries as text to copy, with the ASCII apostrophe; network log open while typing |
| AC-07 | A complaint in the unit of EX, an `OPEN` one for PA, an unknown ID `00000000-0000-4000-8000-000000000000`; stop `complaint-service` last |
| AC-08 | The words of 5.8 written out; a city with the initial deadline |
| AC-09 | The "New" and "Old" cells of 5.7 written out. PL removes one route in the admin panel, a resident submits, then CT, PL and EX open the lists |
| AC-NFR-01 | 360 px in `uk` and `en`; keyboard only; the accessibility tree for the live region |

### 7.2. Specialist passes (`risk.md` 4)

- **Accessibility, narrow:** Help list and search, article, "not found", public `staff-access`, menu entry and help links: one `h1` and ordered headings; table header cells; focus on the heading after opening; number of results and "nothing found" announced; labelled search; link names say the article and the new tab; keyboard only, including scrolling areas; 360 px in `uk` and `en` with the seven-entry menu of a portal admin. No audit of the working screens.
- **Security and performance:** none, unless the diff touches `session.ts`, gateway or service code, renders HTML from a string, or adds a Markdown dependency.

### 7.3. Build check (AC-10 and risk R-9)

Run once by the developer and recorded in the pipeline report, in a separate copy: `pnpm build`, `pnpm test:unit`; add `Перевірка збірки 7391.` to `docs/help/uk/complaints-executor.md`; `pnpm build` (the portal task is not a cache hit, `apps/service-portal/dist` holds the sentence, the `dist` of `citizen-web` and `admin-panel` holds neither it nor `Якщо кодів не залишилося`); replace it by a Markdown link; `pnpm test:unit` fails, names the file and line, and is not a cache hit. Note the `citizen-web` output size against `2998e18`.

## 8. Test data and environment

The existing local stack; no new setting, role, stub or migration. Stories use the real article files and the portal's story data. Acceptance needs EX, CT, PA of "Test City", PL, and complaints created by the testers. No run against a shared environment.

### 8.1. NFR points and risks R-1 to R-8

| Item | Criterion | Automated test | Note |
|---|---|---|---|
| NFR page (360 px, scroll areas, axe) | AC-NFR-01 | views, pages | |
| NFR keyboard and announcement | AC-NFR-01, AC-06 | views | Screen reader itself: gap |
| NFR both languages | AC-02, AC-NFR-01 | parser; runner language check | |
| R-1 untrue text | AC-08, AC-09 (topics and words) | help script; content (bold names) | Truth is checked by review against code and by charter 1. Number "14": W-3 |
| R-2 reload loses work | none yet: W-4 | `UnsentWorkSurvivesHelp` | |
| R-3 cross-links and roles | AC-02 names the links | content | The rule itself has no criterion: it concerns future articles, so a test is enough |
| R-4 search misses | AC-05, AC-06 | search | |
| R-5 renderer loses text | AC-02, AC-NFR-01 | parser; views | |
| R-6 public page states | AC-04 (guest, signed in, service down) | pages | Slow check, session end and sent request: W-5, W-6 |
| R-7 return after sign-in | AC-03 | access; `SlugConstructor` | |
| R-8 stale build | AC-10 | help script; build check 7.3 | |

## 9. Gaps and SPEC-ISSUEs

All 11 criteria can be tested. The proposals W-1 to W-9 below were put into the criteria and the specification before the approval (2026-12-26). W-3: the sentence without "14" is used.

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| W-1 | AC-02 | PL opens the articles in `uk`, where `platform-admin-setup` has `<адреса>` and `<ім’я>`, not `<address>` and `<name>` | "shows both commands with `<адреса>` and `<ім’я>` in `uk`, `<address>` and `<name>` in `en`, as written". Same in spec 4.3 |
| W-2 | spec 4.2 | "Reading sends no requests, so it does not extend the session" contradicts the code: every protected page asks `GET /staff/me` when it opens and on return to the window, and that request counts as activity (`SP/session.ts`, `api.ts` `usesSession`) | "Searching and scrolling send no requests. Opening a help page checks the session as every page does, which counts as activity. Limits and warnings are unchanged" |
| W-3 | spec 5.8, AC-08 | "at first it is 14" states a default in an article; `risk.md` R-1 says no fixed deadline in the text. The sentence becomes noise or misleads where a city changed the setting | "Each city sets the number of days." / "Кількість днів задає кожне місто." If the human keeps "14", record it as accepted (`settings` already states it) |
| W-4 | AC-07 | No criterion covers `risk.md` R-2: unfinished work when Help is opened from the menu in the same tab | Add: "Given PA with an unsent transfer comment and an open staff dialog, when PA opens Help from the menu, follows articles and related articles and returns, then both are as left and the browser does not ask about leaving" |
| W-5 | AC-04, AC-07 | Spec 4.5 has the link also after a request is sent; no criterion says so. Spec 4.2 keeps the article visible while the session is checked; a tester cannot produce that reliably | Add to AC-04: "after G sends the request, the result page has the same link". Add as a last sentence: "By automated tests: the article is shown while the session is being checked" |
| W-6 | spec 4.2 | The session warning and the end of a session on `/help/staff-access` are not described ("protected help page" excludes it); no criterion uses the warning there | "When the session of a signed-in person ends on `/help/staff-access`, the article stays, the menu goes and 'Sign in' returns" |
| W-7 | AC-07 | Spec 4.5 also forbids the link on the second-factor, recovery-code and password pages | Add them to "have no such link", with "by automated tests" |
| W-8 | AC-10 | "A tester ... runs `pnpm test:unit`" conflicts with testers running no suites | "In a build check of the slice (recorded in the pipeline report): when the sentence is added ...". Acceptance check `automated` |
| W-9 | AC-NFR-01 | "Every interface text ... equals 4.6" cannot hold: menu entries, the portal header and working screens are not in 4.6. The automated part is mixed into what PL and G do | "every interface text added by this slice equals 4.6". Put "By automated tests: ..." as a sentence of its own |

Gaps, not automated: the truth of article texts (review and charter 1); a screen reader; the real opening of a new tab and the return of focus; the content of the production build (no suite builds it: check 7.3 and acceptance on `pnpm dev` only); the deep link `/help/{slug}` on a production web server (no production hosting in this slice); the rule that articles hold no secrets or personal data (D-03, code review of `docs/help`).

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 4 (AC-05, AC-08, AC-09, AC-10) | AC-01, AC-02, AC-03, AC-07, AC-NFR-01 |
| integration | 7 (AC-01, AC-02, AC-03, AC-04, AC-06, AC-07, AC-NFR-01) | AC-05 |
| contract | 0 | none |
| api | 0 | none |
| e2e | 0 | none |
| acceptance-only | 0 | |
| **Total** | **11** | |

Acceptance check: `ui` 10 (`tester-a` 6, `tester-b` 4), `automated` 1 (AC-10). Parts that are `automated` inside `ui` criteria: slow session check (AC-04), axe and parsing (AC-NFR-01), pages without a link (AC-07, W-7). E2E budget: 0.
