# Business analysis: stage1-help (slice 8c)

Analyst: `ba-business`. Date: 2026-12-26. Code: commit `2998e18`. Requirements: DOC-01 to DOC-05.

**Verdict: MINOR QUESTIONS.** The goal is clear and the articles exist. The slice must be split, and seven questions need an answer.

## 1. Inputs reviewed

- `docs/app-core/`: `REQUIREMENTS.md`, `README.md`, `SLICES.md`, `app.md`; the help parts of `ARCHITECTURE.md`; a search for help in `TESTING.md` (nothing found).
- `docs/PROJECT-SPECIFICATION.md`: sections 1, 5, 6, 12 and the parts about unfinished work.
- `docs/help/en`: all 11 articles read. `docs/help/uk`: headers, structure and button names compared, not proofread.
- `scripts/help.spec.mjs`; earlier specs and backlogs where they mention help.
- Code: routes, menus, sign-in return paths and unfinished work in `apps/service-portal/src` and `apps/admin-panel/src`; the settings form.

Not inspected: services, the gateway, e2e tests, and every statement of the articles against the code. No test was run and no screen was opened.

## 2. What exists

| Requirement | Status | Evidence |
| --- | --- | --- |
| DOC-01, "Help" section | Not implemented | No help route in `apps/service-portal/src/main.tsx` or `apps/admin-panel/src/routes.tsx`; no help text in `packages/i18n` |
| DOC-01, "complete documentation" | Partial | 11 articles; gaps in G-3 |
| DOC-02, by role | Partial | Each article names its `roles`; nothing uses them on a screen |
| DOC-03, `uk` and `en` | Content implemented | 11 pairs with the same number of headings; `help.spec.mjs` checks pairs, slugs and roles |
| DOC-03, searchable | Not implemented | No search |
| DOC-04, links from screens | Not implemented | No link to help on any screen. The articles have no links to each other either |
| DOC-05, updated with the feature | In force as a rule | Definition of done in `app.md`; article checks in `help.spec.mjs` |

Every bold button or label in the articles, in both languages, occurs in the interface texts. Only four bold warnings do not, and they are not labels.

### Who needs what

| Role | Articles now | Works in |
| --- | --- | --- |
| Executor | 2: working on complaints, access | Portal |
| Controller | 2: viewing complaints, access | Portal |
| Portal admin | 3: managing complaints, staff, access | Portal |
| Platform admin | 9: five about the panel, viewing complaints, staff, access, setup by command | Portal and panel |
| Person without an account yet | 0 reachable, although `staff-access` is written for them | Portal, before sign-in |

## 3. Quality of the requirements

| ID | Assessment |
| --- | --- |
| DOC-01 | Ambiguous: "complete" has no measure. Testable once there is a list of screens and their articles |
| DOC-02 | Ambiguous: "divided by role" may mean grouped or restricted (Q-2) |
| DOC-03 | Languages clear. "Searchable" does not say in what, in which language, or how words match (Q-5) |
| DOC-04 | Ambiguous: "complex screens" is undefined (Q-4) |
| DOC-05 | A process rule, not a behaviour. It can only be traced to the article checks and the definition of done |

## 4. Gaps

- **G-1. People who cannot sign in cannot read the article for them.** `staff-access` explains requesting access, the first sign-in, a lost phone and a forgotten password. All of these happen before sign-in. DOC-01 does not say whether Help needs sign-in. → Q-3
- **G-2. Opening help can destroy unfinished work in the admin panel.** The portal keeps drafts across pages (`work.tsx`). The panel does not: the settings form holds its values in the component (`settings-form.tsx`), and nothing asks before leaving. A link that opens in the same tab loses the typed values. → Q-4
- **G-3. The articles are not complete for the features of stage 1.** → Q-6
  - No article says what makes a complaint a priority (SLA-01 to SLA-04). Executors and controllers only read that priority ones come first.
  - `complaints-portal-admin` does not describe the list, its filters, its order or the deadline. `complaints-view` does, but is not marked for portal admins.
  - The panel has no "first steps" article. How to sign in and choose a city is inside `categories`.
- **G-4. Search rules are missing.** Ukrainian words change their endings: a search for "категорія" does not find "категорію" by plain comparison. The articles use the apostrophe ’, while many people type '. Empty input, no result and the order of results are not described either. → Q-5
- **G-5. Links to an article do not survive sign-in.** `toPortalPath` and `toPanelPath` accept only known pages and send everything else to the first page. Whoever opens a saved article address with an ended session would land elsewhere. Default D-4.
- **G-6. No order or grouping of the articles.** A platform admin has nine; alphabetical file order is not a reading order. Default D-2.

## 5. Contradictions

- **C-1. Where articles live and who edits them.** ARCHITECTURE gives `catalog-service` a `help_article` table "(step 8)" and lists `/admin/help-articles` under "later slices and stages". README puts the documentation editor in stage 3. DOC-01 to DOC-05 ask for no editor. Without one, a table gives users nothing now. → Q-1
- **C-2. The documentation editor has no requirement.** README stage 3 names it, but no DOC or ADM requirement does, and the stage 3 list in `SLICES.md` omits it. It can get lost. → Q-7
- **C-3. Slice size.** The slice names two applications; the limit is one. → section 7
- **C-4. An article and the product specification disagree** (known, B-18). `departments` says that a later district gets its unit within about a minute; specification 3.3 says 2 minutes. The catalog reads every 60 seconds, so 2 minutes is the safe promise. Default D-7.

### Product specification and code

- The specification says correctly that the Help section is not built.
- It is out of date on delivery 6b: section 1 lists moderation and reopening as not built, and says itself that this is outdated. The code and the articles have both, so the code is right. This is outside this slice.

## 6. Questions

**Q-1. Where do the articles come from in stage 1?**
- A. From the files in `docs/help`, delivered with the applications. A correction reaches users with the next release.
- B. From `catalog-service`, with a table and an API. Still no way to edit them before stage 3.
- **Recommended: A.** Same result for users, no service changes. ARCHITECTURE must then say that the table comes with the editor in stage 3.

**Q-2. What does "divided by role" mean?**
- A. A person sees and searches only the articles of their own role. This is for clarity, not secrecy: the articles contain no confidential data.
- B. Own articles first, those of other roles below.
- C. As A, and the server refuses the others.
- **Recommended: A.** Short lists and relevant search results. If articles must be secret, C is needed, and with it Q-1 B.

**Q-3. Can `staff-access` be read without signing in?**
- A. Yes, only this article, with links from the sign-in and access request pages of the portal.
- B. No, all of Help needs sign-in.
- **Recommended: A.** Otherwise its main readers never see it. It opens no data and changes no permission. `platform-admin-setup` stays behind sign-in; an admin who is locked out needs it from the repository.

**Q-4. Which screens link to an article, and how does it open?**
- A. Every working page: in the portal Complaints, one complaint, Unrouted, Moderation, Access requests and Staff; in the panel Categories, Departments, Routes, Settings and Rejection reasons. The link opens a new tab and says so.
- B. The same pages, in the same tab. The panel then loses typed values or needs a new warning.
- C. Only a few pages chosen as "complex".
- **Recommended: A.** It gives "complex" a checkable list and protects unfinished work.

**Q-5. How does search work?**
- A. In titles and text of the person's own articles, in the current interface language. Capital letters and the kind of apostrophe do not matter. Part of a word is enough, so "категорі" finds every form. All typed words must occur.
- B. As A, and word endings are recognised.
- C. Titles only.
- **Recommended: A.** Enough for at most nine articles. The limit: a full word in another form may find nothing, so the "nothing found" message should advise a shorter word.

**Q-6. Are the missing texts of G-3 written in this slice?**
- A. Yes, only these: priority and deadline for executors, controllers and portal admins; the list and filters for portal admins; first steps in the panel.
- B. No, they go to the backlog.
- **Recommended: A.** DOC-01 asks for complete documentation, and this is the closing slice for help. The texts for each application go into its own slice.

**Q-7. What happens to the documentation editor?**
- A. Add a requirement for stage 3 and list it in `SLICES.md`.
- B. Remove it from README.
- **Recommended: A.** It does not block this slice. Only the human may change requirements.

### Defaults, used unless the human objects

| No. | Default |
| --- | --- |
| D-1 | "Help" is in the menu of every signed-in role, in both applications |
| D-2 | Articles have a fixed order: daily work first, access and setup last |
| D-3 | Help follows the interface language. Changing it on an article shows the same article in the other language |
| D-4 | Every article has its own address, also after signing in again. An unknown one, or one of another role, shows "not found" with a link to Help |
| D-5 | The platform admin sees the same nine articles, and any new ones, in both applications, because the panel articles send them to the portal and back |
| D-6 | Tables and commands are readable at 360 px; headings, search and results work with keyboard and screen reader (NFR-02, NFR-03) |
| D-7 | `departments` says "within 2 minutes" in both languages (closes B-18) |
| D-8 | An article that names another article links to it |

## 7. Split

**Split by application, the portal first.**

| Slice | Result the user can see | Requirements | Criteria, estimate |
| --- | --- | --- | --- |
| 8c-1 `stage1-help-portal` | Staff open Help in the portal, see the articles of their role, search them, and reach the right one from a working page. `staff-access` is readable before sign-in | DOC-01 to DOC-05 for the portal | 9 to 11 |
| 8c-2 `stage1-help-admin` | The platform admin has the same in the panel, with links from the five city pages and a first steps article | DOC-01 to DOC-05 for the panel | 5 to 7 |

- The portal goes first: it serves all four roles, and the panel reuses its shared parts.
- With Q-1 A neither slice changes a service.
- DOC-01 to DOC-04 are met only after both slices.
- Alternative: one slice as an agreed exception. It saves one round of approval and acceptance, but would come to about 14 to 18 criteria, above the limit of 12. Not recommended.
- Not useful: splitting off search or links. The first part would not meet DOC-03 or DOC-04 for anyone.

### Later stages, not in these slices

- Editing articles in the panel, their versions and `/admin/help-articles`: stage 3.
- Articles about statistics, the overdue threshold and export: stage 2, with those features.
- Articles about cities, the map editor, email templates and the audit log page: stage 3.
- Help for residents: not required. DOC-01 names only the portal and the panel.

## 8. Lower-priority notes

- Reading an article may not count as activity, because it needs no request. After a long read the 30-minute limit can end the session, and with it unsaved values in the panel. The existing warning appears 5 minutes before.
- The portal admin menu already has six entries; Help is the seventh. Check it at 360 px.
- `help.spec.mjs` proves that sentences exist, not that they are true. A person who did not write the articles should read them once in each language; the settings slice lists this as not done.

## 9. Readiness

**MINOR QUESTIONS.** Q-1 to Q-6 and the split need an answer before the specification. Q-7 can wait. No contradiction blocks the work if the recommendations are accepted.
