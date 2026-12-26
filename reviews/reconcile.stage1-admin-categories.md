# Reconcile: stage1-admin-categories (slice 8a-1)

Date: 2026-12-26. Inputs: `ba-business.stage1-admin-categories.md`, `ba-technical.stage1-admin-categories.md`, both MINOR QUESTIONS.

## Agreed by both
- Built already: tables for categories and routes; a disabled category refuses new complaints and transfers into it; complaints keep their own copy of the category name; the synchronisation never overwrites or revives a category.
- Missing: every write in `catalog-service`, its check of staff identity and role, a list of departments, the question "has this category complaints", and `admin-panel` itself.
- Platform admin only. No change of roles or of the sign-in rules on the server.
- The slice fits 12 criteria only just. If it does not at S4: 8a-1a (panel, sign-in, city, list, texts, disable and enable) and 8a-1b (add, main department, delete).

## Only one of them
- Business: a warning for the last enabled category; duplicate names; routes also to inactive units, so that a district that returns has them.
- Technical: a deletion can cross a submission that is being saved (up to 4.8 s); `catalog-service` must ask `complaint-service`, which needs a new credential and an internal read; a category added during a synchronisation could miss a route; admin writes need their own connections; existing `.env` files lack the origin of the panel; the test order in `turbo.json` would become a cycle; no index finds complaints by category.

## Decisions

The human wrote "agree with all recommendations and defaults" on 2026-12-26 while the analyses were still running, and had not seen the questions. The orchestrator answered that ordinary questions would follow the recommendations, that the list would be shown, and that criteria and plan still need an approval. "Early agreement" below means this. The human can change any row before the lock.

| ID | Question | Recommended by | Answer used |
|---|---|---|---|
| Q-1 | When may a category be deleted? | both | When no complaint is in it now, whatever the status of the complaint (early agreement) |
| Q-2 | How is it deleted? | technical | Two steps: disable, then delete, at the earliest 10 seconds later. Closes the race with a submission (early agreement) |
| Q-3 | What does a new main department change? | both | Routes that lead to units of the old department move to the units of the new one, in every district. Existing complaints keep their unit (early agreement) |
| Q-4 | May the last enabled category be disabled? | business; technical DF-07 | Yes, after a clear warning (early agreement) |
| Q-5 | Are changes recorded now? | both | Yes, a permanent record with old and new values, without a screen; the screen stays in stage 3 (early agreement) |
| Q-6 | How much sign-in does the panel have? | both | Password, code from the app or a recovery code, sign-out, expiry. First two-step setup and password recovery stay in the staff portal. No refactoring of `service-portal` (early agreement) |
| Q-7 | Does `api-gateway` count as a service in the slice limit? | technical | No, it only gets routes (early agreement) |

## Where the two differ, settled by the orchestrator, open to the human

| ID | Difference | Used | Why |
|---|---|---|---|
| X-1 | Help: an article now (business) or all in 8c (technical) | One article in `uk` and `en` in `docs/help/` now; the searchable Help section in 8c | Definition of done; 7a did the same |
| X-2 | Lengths: names 2 to 80, examples 2 to 200 (business); 1 to 100 and 1 to 300 (technical) | 2 to 80 and 2 to 200, one line | Short names fit a phone; the present texts fit |
| X-3 | A resident's form that stays open keeps showing a category deleted meanwhile: reload the list (business) or backlog (technical) | Backlog. The text and files stay and the server refuses | With Q-2 the form must be open since before the disabling; a second application is outside the slice limit |
| X-4 | Codes of new categories | Random ID and code (technical); business did not say | Nobody sees the code |

## Defaults (early agreement)

| ID | Default |
|---|---|
| DF-01 | Name and examples required in `uk` and `en`. Names unique in a city per language, ignoring case and extra spaces; disabled ones count |
| DF-02 | New texts apply to new complaints and transfers; old ones and their emails keep the old name |
| DF-03 | A new category is enabled at once, stands last, and gets a route to every existing unit of its main department, also inactive ones. Changing the order: backlog |
| DF-04 | Disabling asks for confirmation. Existing complaints keep every action. Enabling restores the category with its routes |
| DF-05 | Deletion asks for confirmation and is final. A complaint in the category: 409. `complaint-service` does not answer: 503 and nothing is deleted; disabling still works |
| DF-06 | Each change sends `version`; a stale one gets 409, the admin is told, nothing is overwritten |
| DF-07 | Other staff see "no access" and a link to the portal. The server answers 403 to them, 401 to guests and residents |
| DF-08 | Only published cities are listed; the chosen one is in the address. The list shows disabled categories with the state as text |
| DF-09 | API: `GET`, `POST /admin/cities/{cityId}/categories`; `GET /admin/cities/{cityId}/departments`; `PUT`, `DELETE /admin/categories/{id}` |
| DF-10 | `catalog.changed.v1` is not published: nobody reads it before stage 2 |
| DF-11 | Panel on port 5175; new setting `ADMIN_PANEL_URL`, added to the allowed origins; new credential `COMPLAINT_CATALOG_TOKEN` between the two services |
| DF-12 | The 16 kB body limit stays; no rate limit for admin writes |
| DF-13 | API-14 is an API test with a city of its own, because accepted tests expect exactly five categories in city A |
| DF-14 | Migrations only add. Rollback needs no database change |
| DF-15 | Tier Standard, unless `risk-triage` raises it |
