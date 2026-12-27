# Reconcile: stage1-help (slice 8c)

Sources: `ba-business.stage1-help.md`, `ba-technical.stage1-help.md` (2026-12-26). Both: MINOR QUESTIONS.

## Agreed by both

11 articles exist in `uk` and `en` with their roles; no screen, search or link shows them. Take them from the repository; the table, the API and the editor belong to stage 3. Split by application, the staff portal first. Each application gives a role its own articles only; this is for clarity, not protection. Tier Standard with these answers.

## Differences

| Topic | Business | Technical | Proposal |
|---|---|---|---|
| Search | Part of a word anywhere | Start of a word | Anywhere (Q-5): finds more, and is easier to explain |
| Missing texts | Write three | Correct the known mistakes and explain the priority | Both (Q-6) |
| Only business | The editor has no requirement (Q-7) | | |
| Only technical | | Own renderer; `docs/help` must be an input of the builds | Defaults |

## Contradictions

- `ARCHITECTURE.md` puts `help_article` at step 8, `README.md` the editor in stage 3. Settled by Q-2.
- Articles against the product, by the analyses: `departments` says about a minute (specification: 2 minutes); `routes` and `departments` say that only a portal admin sees certain complaints. To be checked against the code before the correction.

## Decisions

| ID | Question | Recommended | Human answer |
|---|---|---|---|
| Q-1 | Split? | 8c-1 `stage1-help-portal`, then 8c-2 `stage1-help-admin` | Agreed, 2026-12-26 |
| Q-2 | Source of the articles | Files of `docs/help`, built into the applications. A correction needs a release | Agreed, 2026-12-26 |
| Q-3 | Strictness of the division by role | Own articles only; the server does not refuse the others | Agreed, 2026-12-26 |
| Q-4 | `staff-access` without signing in | Yes, only this article, in the portal | Agreed, 2026-12-26 |
| Q-5 | Search | Title and text of one's own articles, interface language, part of a word; hint to shorten the word | Agreed, 2026-12-26 |
| Q-6 | Texts | Correct the mistakes; add priority and deadline, list and filters for portal admins (8c-1), first steps in the panel (8c-2) | Agreed, 2026-12-26 |
| Q-7 | Editor of stage 3 | Add a requirement and list it in `SLICES.md` | Agreed, 2026-12-26 |
| Q-8 | Links to articles | Complaint list, one complaint, "Unrouted", "Moderation", "Access requests", "Staff"; the five city pages of the panel; in a new tab | Agreed, 2026-12-26 |

## Defaults

- D-1 "Help" is the last menu entry for every signed-in role, in both applications.
- D-2 A fixed order: daily work first, access and setup last.
- D-3 Changing the language keeps the article.
- D-4 Each article has its own address, `/help/{slug}`, which also works after signing in. An unknown one, or one of another role, shows "not found" with a link to Help.
- D-5 A platform admin sees the same articles in both applications.
- D-6 Tables and commands are readable at 360 px; everything works by keyboard and screen reader.
- D-7 An article that names another one links to it.
- D-8 A small own renderer without a new dependency; a check refuses syntax that it does not know.

The human, 2026-12-26: "agree with all recommendations and defaults, start with the staff portal".
