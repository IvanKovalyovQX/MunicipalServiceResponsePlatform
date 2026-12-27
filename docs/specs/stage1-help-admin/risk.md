# Risk triage: stage1-help-admin (slice 8c-2)

Date: 2026-12-27, code at `8dd30b4`. By reading only: no test suite was run. Inputs: REQUIREMENTS (DOC-01 to DOC-06), `reviews/reconcile.stage1-help.md`, `reviews/ba-technical.stage1-help.md`, the 8c-1 risk, backlog and accessibility reports, targeted reads of the panel, `ui/src/help`, the articles and `scripts/help.spec.mjs`. `spec.md` was not read. `AP` is `apps/admin-panel/src`.

## 1. Tier: Standard (confirmed)

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. Help stands behind the existing `Protected`; no server, session or CSRF change. `paths.ts` only learns two more addresses of the panel |
| Migrates existing data | No |
| Breaks a contract a deployed consumer uses | No. No API or event change |
| The human asks | No |

It becomes Critical if Help in the panel is opened to a signed-out visitor or to another role than the platform admin, or if session or gateway code changes.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes, low | Help under `Protected` (`AP/pages.tsx`); `/help` joins the return path after sign-in (`toPanelPath`) |
| `pii` | no | Articles hold placeholders; the search text is not stored or sent |
| `money` | no | No quota or payment |
| `data-integrity` | no | No schema, write or concurrency |
| `external-input` | yes, low | `{slug}` and `returnTo` from the address, search text |
| `perf` | no | About 85 KB of text built in, search in memory, no new request |
| `ui` | yes | Three pages, header link, five help links, one new article |
| `public-contract` | no | The addresses are used only by the application itself |

## 3. Risks

| ID | Likelihood | Effect | Risk | Handling | AC? |
|---|---|---|---|---|---|
| R-1 | high | high: misleads the admin | **The first-steps article is untrue or in a wrong order.** It is new text about setup, where a wrong order sends complaints to units without executors (`departments`). No script can prove it true | Approve the text in the spec, both languages. No setting values in it. Each step checked against the screens of the panel and the portal | **yes** (text, order, role) |
| R-2 | high | medium: reader looks for screens that are not there | **Two applications, one text.** The new article also appears in the portal, and `complaints-view` and `staff-management` say "Open **Complaints**" and "Open **Staff**" without naming the portal; read in the panel, those screens do not exist | The new article names the application at every step and never says "here". For the old ones, say in the spec whether a sentence is added or the gap is accepted | **yes** for the new article |
| R-3 | high | medium: dead end | **The header link follows `person`.** `NoAccessScreen` also passes `person` to `PanelPage`, so a signed-in non-platform-admin would get a "Help" link that only shows "no access" again. D-1 says "every signed-in role", but the panel admits one | Link only for the platform admin; `/help` and `/help/{slug}` stay inside `Protected` | **yes** |
| R-4 | medium | low to medium: wrong page | **Return after sign-in.** A wide pattern weakens the refusal of foreign addresses; a lost one drops the reader on the city list, also from a new tab after the session ended | Exact pattern beside `CITY`; all present refusals kept in `session.spec.ts`; a missing or malformed slug refused. Carried through `/2fa` | **yes** |
| R-5 | medium | medium: typed values lost | **Known point.** The settings form keeps values only in the page. The header "Help" link, and links inside Help after Back, do not restore them, like the existing city links. The five page links open a new tab, so they are safe | Accept, and say so at approval. The new-tab links must be real `target="_blank"` links. A leave warning is a backlog item, not this slice | **yes** (new tab keeps values) |
| R-6 | medium | medium: reload | **Plain links in the panel.** Results, related articles and "All help articles" must be router links; `ArticleView` and `HelpSearch` take the link from the application | As `help-pages.tsx` of the portal, without its public article | no (review, story) |
| R-7 | medium | medium: old text in a build | **Turbo inputs.** `admin-panel#build` and `#test:unit` need `docs/help`. A package entry without the general task's other fields drops `dependsOn` or `outputs` | Extend the list in `help.spec.mjs` AC-10, which compares both | build check |
| R-8 | high | low | **Accepted 8c-1 checks must change on purpose.** `help.spec.mjs` asserts that the panel does not import `@msrp/ui/help`; article counts and lists of the portal PA grow by one; `settings.stories.tsx` and `reasons.stories.tsx` read all links inside `main` | Change only those lines, keep the `citizen-web` assertion. Name them in the test plan so review does not read them as weakened tests | no |
| R-9 | low | low | **Cross-links to the new article.** A `see` from an article of more roles (`staff-access`) leads others, and guests, to "not found" | The 8c-1 check over all articles must cover the new one | no |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | `auth`, `external-input` present, no new mechanism, nothing secret | - |
| performance | **no** | no `perf` trigger | - |
| accessibility | **yes**, very narrow | `ui` | Only what differs from 8c-1: the panel header with "Help" at 360 and 320 px in `uk` and `en`; focus on the heading after moving within the panel; the five help links (place in the page, name with article and new tab, keyboard); the new article; one axe run each on list, one article and "not found" in the panel shell. Do not repeat tables, commands, search announcement or other articles |

Security tests and review cover the role gate and the return-path refusals. Run a security pass if the diff touches `session.ts`, `Protected`, gateway or service code, or renders HTML from a string. The accepted minors B-04 and B-06 of 8c-1 are not new findings.

## 5. NFR criteria needed

1. **Narrow screen.** At 360 px in `uk` and `en`, the header with "Help", the five city pages with their help link, and the new article have no page-wide horizontal scroll, and the automated WCAG 2.2 AA check reports no violations on the new pages.
2. **Keyboard and focus.** Header link, search, result, article, back and page links work by keyboard only; an article opened in the same tab moves focus to its heading; each page link names its article and says that a new tab opens.
3. **Both languages.** Every article of the platform admin, the new one included, renders completely in `uk` and `en` in the panel, with no raw Markdown or missing text.

## 6. Exploratory charters

1. Explore the first-steps article with a new platform admin's eyes and a city with no departments, executors or routes, following it literally in both languages, to discover a missing, impossible or wrongly ordered step.
2. Explore the panel's articles (`complaints-view`, `staff-management`, `staff-access`) beside the panel's screens, to discover instructions that name a button or page that exists only in the portal, or session words that mislead.
3. Explore half-filled settings and open dialogs with the header link, the page link, browser Back and a language switch in the help tab, to discover values lost without the reader expecting it.
4. Explore help addresses with an ended session, sign-out in another tab, a second-factor step that times out and a new tab from a city page, to discover a lost return address or an article left on screen after sign-out.
5. Explore the panel with an executor, a controller and a portal admin account, typing `/help` and `/help/{slug}`, to discover a link or page that leads nowhere or shows articles of a role the panel does not serve.
