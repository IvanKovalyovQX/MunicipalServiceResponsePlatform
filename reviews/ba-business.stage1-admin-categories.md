# Business analysis: stage1-admin-categories (stage 1, slice 8a-1)

Business lens. Base: commit `bec1d2e`. Written without the technical analysis.

**Verdict: MINOR QUESTIONS.** Nothing blocks the slice. The human decides six things (section 6). The slice fits exactly 12 criteria, with no spare one (section 8).

## 1. Inputs reviewed

- **Requirements:** `REQUIREMENTS.md` sections 2, 7.2, 7.3, 9, 10, 11, CMP-02, LIF-01, LIF-02, LIF-08, LIF-09; `TESTING.md` section 4 (API-14); `ARCHITECTURE.md` (catalog, admin panel, general API rules); `README.md` (stages); `app.md`; `SLICES.md`.
- **Baseline:** `docs/PROJECT-SPECIFICATION.md`, `docs/specs/stage1-catalog/spec.md`, `reviews/backlog.*.md`, `docs/help/`.
- **Code read:** `catalog-service` (schema, reader, writer, controller, IDs); in `complaint-service` submission, transfer, closing, reopening and views; the resident's complaint form and draft; the portal's transfer form, filters and access rules; the audit table of `identity-service`.
- **Not inspected:** see section 9. No test was run.

## 2. Quality of the requirements

| Requirement | Assessment |
|---|---|
| ADM-06, add a category | **Incomplete.** "Has a main department" is clear. Required texts, their length, duplicates and the place in the order are not stated |
| ADM-06, edit | **Ambiguous.** It does not say what happens to routes when the main department changes, or to the name shown on old complaints |
| ADM-06, delete | Clear together with ADM-07, except for "has complaints" (C-1) |
| ADM-07, only disable when there are complaints | **Ambiguous.** Does a rejected complaint count, or one that was transferred away? Nothing covers a complaint sent at the same moment |
| ADM-07, new complaints cannot use it, old ones are preserved | Clear and testable. "Preserved" needs a list of what still works (criterion 7) |
| Enabling again | **Not stated.** "Disabled" suggests that it can be undone |
| API-14 | Testable. Today it is covered only below the API level, with SQL changes (`submission-rules.spec.ts:60`, `submit-refusals.spec.ts:39`) |
| "Platform admin signs in, chooses a city" (`SLICES.md`) | **Incomplete.** First sign-in, password recovery and other roles are not covered |

### Requirement against implementation

| Item | Status | Evidence |
|---|---|---|
| Categories, main department, order, state in the data | IMPLEMENTED | `0000_catalog.sql`, table `category` |
| Public list with an `enabled` mark | IMPLEMENTED | `postgres-catalog-reader.ts`, `categories` |
| A disabled category refuses a new complaint | IMPLEMENTED | `submissions.ts`, `check`: `categoryDisabled()` |
| A disabled category refuses a transfer into it | IMPLEMENTED | `transitions.ts:207` |
| A complaint in a disabled category can be reopened, or moved to another district | IMPLEMENTED | `reopen-units.spec.ts:56`, `transfer.spec.ts:92` |
| Old complaints keep the category name | IMPLEMENTED | `complaint.category_name`, a copy |
| Add, edit, disable, enable, delete | NOT IMPLEMENTED | The catalog has only `GET` routes |
| `admin-panel` | NOT IMPLEMENTED | No such folder in `apps/` |

So ADM-07 is mostly built. New are the changes themselves, the check before deletion, and the application.

## 3. Gaps

**G-1. Main department change: routes are not defined (HIGH).** Routing reads only `routing_rule` (`RULES` in `postgres-catalog-reader.ts`), not the category's department. If only the department is changed, new complaints still go to the old one and the screen shows something untrue. Existing complaints hold their own `unit_id`, so they stay where they are. Question Q-2.

**G-2. A new category can miss districts that are switched off now (HIGH).** A district gets its routes once (`giveInitialRoutes`, `initial_routes_at`). If a hidden district returns later, a category added meanwhile has no route there, and its complaints become unrouted. The rule must be: routes to **every** existing unit of the main department, active or not. A district without units yet needs nothing: it gets routes for all categories when it first appears.

**G-3. Deletion at the same moment as a complaint (HIGH).** The complaint service reads the category first and saves later (`submissions.ts`, `check` then `save`); a transfer does the same. Between the two, a category "without complaints" can be deleted. The complaint would then point to a category that does not exist:
- moving it to another district is refused, because the category is unknown (`staff-actions.ts:106`);
- nobody can filter by it.

Required result: a complaint never ends up with a category that is gone. How to reach it is a technical decision.

**G-4. The complaint service does not answer during a deletion (MEDIUM).** Only that service knows whether complaints exist. Not stated. Default DF-6: refuse the deletion, change nothing.

**G-5. A deleted category in an open form (MEDIUM).** A disabled category answers `CATEGORY_DISABLED`, and the resident's form reloads its list (`report-dialog.tsx:246`). An unknown one answers `VALIDATION_FAILED`: the message is right, but the list is **not** reloaded, so the deleted category stays on offer. Until now a category could not be deleted, so this case is new. The portal's transfer form does reload its list (`use-actions.ts:188`).

**G-6. The last enabled category (MEDIUM).** With none enabled, the whole form is replaced by "No categories are available for this city" (`complaint-form.tsx:133`). Nobody can report anything in that city, and a resident who is writing no longer sees the text (it stays in the draft). Question Q-3.

**G-7. Old and new names side by side (MEDIUM).** Complaints keep the old name, while the staff filter shows the current one (`filter-panel.tsx`, `named(categories.data)`). Staff who filter by "Roads" can see entries named "Road surfacing". A later transfer to another district takes the current name, and the log does not mention it (`staff-view.ts:134`). Default DF-3.

**G-8. Two admins at once (MEDIUM).** `category` has no version. Complaints have the rule "who comes second gets 'changed'", but staff accounts work by "last save wins" (project specification, section 11). Default DF-7.

**G-9. Duplicates (MEDIUM).** The database refuses only an equal `code`, which no admin sees. Two categories "Lighting" would be possible, and a resident could not tell them apart. Default DF-2.

**G-10. Sign-in cases of a new application (MEDIUM).** The first sign-in requires a QR code and recovery codes, and links in emails lead to `service-portal` (`notices.ts:27-31`). Nothing says whether the admin panel repeats these screens, or what an executor sees there. Question Q-5, default DF-9.

## 4. Conflicts

| ID | Severity | Conflict | Evidence | Resolution |
|---|---|---|---|---|
| C-1 | MEDIUM | ADM-06 allows deletion and ADM-07 forbids it when the category "has complaints", but complaints change category by transfer | `transitions.ts:218` | Q-1 |
| C-2 | MEDIUM | Audit record: ADM-10 is stage 3 and `app.md` forbids early features. ADM-10 also says "all changes", invariant 7 names an admin audit log, and the catalog specification puts it in step 8 | `SLICES.md`, `README.md` stage 3, `stage1-catalog/spec.md` 2.2 and D-01 | Q-4 |
| C-3 | LOW | Help: DOC-05 and the Definition of done want articles now; `SLICES.md` rule 6 puts them in 8c | Steps 1, 3, 6a, 6b and 7a changed `docs/help` in their own slice; 7b left its sentence for 8c (D-14) | Q-6 |
| C-4 | LOW | `ARCHITECTURE.md` says the catalog "never deletes units or routes" and "answers only from its own database". Deleting a category removes its routes, and the check needs the complaint service | `ARCHITECTURE.md:178` | Correct the text: the first sentence is about synchronisation. No product decision |

No conflict was found about **who** may use the panel: section 2 gives "Change the map, categories and settings" to the platform admin only.

## 5. Task against the project specification and the code

- **New, not in the specification:** the admin panel, every change of a category, the check before deletion, routes made for a new category.
- **Statements this slice makes untrue:** section 3.1 "Nothing can change the catalog", section 6 "No endpoint changes the catalog, for any role", section 11 "Catalog: nothing can change it". Section 3.1 also says that category IDs are computed from a code; for added categories that may no longer hold.
- **Overlap:** none. The rules for disabled categories exist and are reused.
- **Drift:**
  - The specification says that nothing reopens and that moderation is not built. The code does both; the code is right, and the header of the document admits it.
  - No other drift was found for categories, routes and transfers.

## 6. Decisions for the human

**Q-1. When may a category be deleted?**
- A. When no complaint is in it now, whatever its status. Rejected and closed complaints count; one that was transferred away does not.
- B. When no complaint was ever in it, including those transferred away.
- C. Never; only disabling.

*Recommended: A.* It is the plain reading of ADM-07, and the log of a transferred complaint keeps the old name as text. Consequence: statistics of stage 2 may meet the ID of a deleted category in old events. B avoids that but needs a search through complaint logs. C contradicts ADM-06.

**Q-2. What happens when the main department of a category changes?**
- A. In every district the route moves to the unit of the new department. Existing complaints stay with their unit, also when reopened. The form says so before saving.
- B. Only new districts use the new department; present routes stay.
- C. The main department cannot be changed after creation.

*Recommended: A.* It does what the admin expects. Until 8a-3 no route is set by hand, so nothing can be lost. 8a-3 must then decide whether routes set by hand are kept. With B, the change has no visible effect in this slice.

**Q-3. May the admin disable or delete the last enabled category of a city?**
- A. Yes, after a clear warning: "Residents will not be able to report problems in this city."
- B. No, it is refused.

*Recommended: A.* It is reversible, the resident form already has a text for it, and it is the only way to pause reports in a city before stage 3. B is safer against mistakes but adds a rule that the requirements do not have.

**Q-4. Are changes of categories recorded now?**
- A. Yes: one permanent record for each change (who, when, old and new values), without a screen. The screen comes in stage 3.
- B. No, everything in stage 3.

*Recommended: A.* A record that was not written cannot be recovered later. Staff management already works this way (`staff_audit_log`, no screen). It costs one table and one criterion, and 8a-2, 8a-3 and 8b can reuse it. With B, invariant 7 has nothing to protect in the catalog, and nobody can say who disabled a category.

**Q-5. How much of sign-in does the first admin panel have?**
- A. Email, password and a code from the app or a recovery code. Setting up two-step verification and recovering a password stay in the staff portal; the panel links there.
- B. Every sign-in screen, as in the portal.

*Recommended: A.* Links in emails already lead to the portal, and it keeps the slice small. Consequence: a new platform admin opens the portal once before the panel.

**Q-6. Help for this slice?**
- A. One article "Categories" for the platform admin in `docs/help/uk` and `docs/help/en` now. The Help section, search and links from screens stay in 8c.
- B. Everything in 8c.

*Recommended: A.* It meets DOC-05 and follows most earlier slices. B follows `SLICES.md` rule 6 to the letter.

## 7. Defaults proposed (no answer needed unless you disagree)

| ID | Default |
|---|---|
| DF-1 | Name and examples are required in `uk` and `en`. After trimming: name 2 to 80 characters, examples 2 to 200, one line. An error is shown at its field, and what was typed stays |
| DF-2 | A name is unique in its city, separately in each language, ignoring case and extra spaces. Disabled categories count, and the message says that the existing one can be enabled |
| DF-3 | New texts apply to new complaints and lists. Old complaints and their emails keep the name they were sent with. The edit form says this, and advises a new category when the meaning changes |
| DF-4 | A new category is enabled at once and stands last. The order cannot be changed in this slice; it goes to the backlog |
| DF-5 | Disabling asks for confirmation and acts at once for new requests. A complaint whose check was already passed may still be saved. Existing complaints keep their unit, deadline and every action. Enabling restores the same category with its routes |
| DF-6 | Deletion asks for confirmation and is final. If complaints exist, the message offers disabling. If the complaint service does not answer, nothing is deleted; disabling still works |
| DF-7 | Every change names the version the admin saw. Who comes second is told that the category has changed and sees the present data; nothing is overwritten. This also covers disabling, enabling and deleting |
| DF-8 | A resident's draft or a transfer that names a disabled **or deleted** category is refused at the category field. The text and files stay, and the list is read again |
| DF-9 | Only a platform admin sees anything in the panel. Another employee gets "no access" and a link to the staff portal. The server refuses every other role with 403 and a guest with 401 |
| DF-10 | The panel lists published cities, test cities included. The chosen city is part of the address, so a reload keeps it. A city not yet published belongs to stage 3 |
| DF-11 | The list shows name, examples, main department and state (as text, not only by colour), disabled ones included |
| DF-12 | Departments can be read by the platform admin only, to choose one. No department is changed |

## 8. Size: 12 criteria, no spare

1. A platform admin signs in with two steps and signs out; another role gets "no access" (Q-5, DF-9).
2. The admin chooses a city and sees its categories; loading, empty and error states exist (DF-10, DF-11).
3. A new category appears for residents, and a complaint in it reaches the unit of its main department in every district, also in one that returns later (G-2).
4. Wrong or duplicate texts are refused at the field (DF-1, DF-2).
5. Edited texts apply to new complaints; old ones keep theirs (DF-3).
6. A changed main department redirects new complaints only (Q-2).
7. A disabled category is refused for new complaints and transfers; old complaints can still be read, joined, taken, closed and reopened; enabling restores it. The last one shows the warning (API-14, Q-3, DF-5, DF-8).
8. A category without complaints is deleted; one with complaints is not, and disabling is offered (Q-1).
9. A deletion and a complaint at the same moment, or an outage, never leave a complaint without its category (G-3, G-4).
10. Of two admins, the second is told and overwrites nothing (DF-7).
11. Every new endpoint is in the permission matrix, and each change writes one permanent record (Q-4).
12. Texts in `uk` and `en`, WCAG 2.2 AA, keyboard, 360 px; help article (Q-6).

Criteria 7 and 11 each join two things. If the human wants them separate, or the technical analysis adds criteria, split like this:
- **8a-1a:** panel, sign-in, city, list, edit texts, disable and enable, audit record. It is useful alone and closes API-14.
- **8a-1b:** add, change of main department, delete.

## 9. Lower-priority notes and limits

- `SLICES.md` should gain a line for the order of categories, or it will be forgotten (DF-4).
- After the chosen category disappears from the resident's list, the form shows no choice but still holds the old one, so similar complaints stay visible until another is chosen (`report-dialog.tsx:286`).
- Units without active executors are not marked anywhere (project specification, section 11). A new main department without staff would collect complaints that nobody takes. Suggested for 8a-2.
- On `localhost` the portal and the panel share one staff session, because cookies ignore the port. Signing out of one ends the other. Test instructions should say so.
- **Not inspected:** gateway routing in detail, contract tests, `media-service`, `geo-service`, performance of the check before deletion, `notification-service` beyond its templates, and the code of the sign-in screens.
- One combined read-only command of mine was refused by the pipeline guard because it named the reconciliation files. I read none of them, nor the technical analysis.
