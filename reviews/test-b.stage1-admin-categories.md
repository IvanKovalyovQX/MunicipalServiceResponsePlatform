# Tester B (validation, impact regression) — stage1-admin-categories, round 1

**Verdict: ACCEPTED** — 0 blockers, 0 majors, 0 minor defects; 3 usability observations.

## 1. Build / environment
Disposable copy, base bec1d2e + working tree: control :4890, panel :4875, portal :4874, residents :4873, gateway :4800, complaint-service :4807, catalog-service :4805, mail :4826. Started on the previous version; upgraded with the control page's UPGRADE (added ADMIN_PANEL_URL, COMPLAINT_CATALOG_TOKEN, VITE_SERVICE_PORTAL_URL; old lines unchanged; ALLOWED_ORIGINS still names only the two old applications). UI in `uk`.

## 2. Validation

| Workflow (role) | Completed | Evidence / friction |
|---|---|---|
| Platform admin: sign in, choose city, list | yes | Opened City A address, signed in with password + app code, landed there; second sign-in (recovery code) landed on the city list with both cities; back/forward and reload kept the place; EN switch translated the list |
| Add (wrong input then recovery) | yes | Empty form: an error per field and "Оберіть службу."; `  дорожнє   ПОКРИТТЯ ` refused as duplicate, other input kept; corrected and saved "Вуличні меблі" |
| Edit name, examples, department | yes | Old-name hint and department warning shown; "Зміни збережено" |
| Disable / enable | yes | Confirmation on disable; last-enabled warning only on the last one |
| Delete | yes | Too-soon, has-complaints, complaint-service-down and changed-meanwhile refusals are understandable and recoverable |
| Two admins (charter 1) | yes | A's delete dialog on Cat F, B enables, A confirms: "Категорію тим часом змінили...", list re-read, Cat F enabled and kept |
| Executor / controller / portal admin in the panel | as intended | Only "Немає доступу", text, portal link, "Вийти" |

No complaint lost or misrouted: 11 complaints at the end (100001-100011), every one has an existing category and the expected unit (checked on the control page).

## 3. Impact regression (outside the panel)

| Workflow | Result |
|---|---|
| Upgrade with existing complaints (100001-100003) | PASS: unchanged, visible to executor |
| Resident submits (before and after upgrade, West and East, renamed and new category, open form over disable and delete) | PASS |
| Executor takes, transfers, rejects, resolves with evidence (also complaints in disabled and renamed categories) | PASS |
| Resident reopens (category disabled; category renamed) | PASS |
| Staff sign-in in the portal (ex-w, ex-e), unit scoping, category filter (unknown ID in the address gives an empty result, no error page) | PASS |
| Resident emails (received, resolved) | PASS: an old complaint keeps the old category name, a new one has the new name |

## 4. AC cross-check

| AC | Result | Evidence |
|---|---|---|
| AC-02 | PASS | Guest, resident: 401 on all five routes; ex-w, ctrl-a, pa-a: 403 on all five and "No access" screen; categories, routes and audit unchanged; after sign-out 401; PL POST without x-msrp-csrf: 403 CSRF_REJECTED; internal read on :4807 401 without credential and with the gateway's; 404 through the gateway |
| AC-04 | PASS | East hidden, added, East active: stands last, enabled, form shows it; 100005 in West Road service (seen by EX-W), 100006 in East Road service (seen by EX-E); district "North District" added later got a route to Road service. The complaints in step "R1 submits" were sent by R2 (tester script), same behaviour |
| AC-06 | PASS | East hidden during the change; all three routes moved to Repair service; 100007/100008 "Road pavement" in Repair service West; 100004 and 100001 keep "Road surfacing" and Road service, 100001 also after reopening; transfer into the renamed category takes the new name and unit |
| AC-07 | PASS | R2's open form refused with "Ця категорія більше недоступна. Виберіть іншу.", text and file kept; API submit 422 CATEGORY_DISABLED, transfer 422 CATEGORY_DISABLED; W1 (100001) taken and resolved, W2 (100002) reopened; warning only on the last enabled; residents see "Для цього міста немає доступних категорій."; after enable a fresh form offers it and the kept form adds 100004 in Road service West |
| AC-08 | PASS (UI parts) | Enabled: 409 CONFLICT `status`; immediate delete: too-soon text; after 15 s E and G deleted, F (one rejected complaint) kept with the complaints text; G's name stays in 100010's history; E, G gone from routes and public list; deleted initial "Electrical problems" did not return after a catalog-service restart |
| AC-09 (a)(b) | PASS | complaint-service stopped: "Не вдалося перевірити... Категорію не видалено." (answered within 3.5 s), category kept, another category could be disabled; after start it was not deleted by itself; retry deleted it |
| AC-11 | PASS (table read) | Cat E: created, updated (department, routes before and after), disabled, enabled, disabled, deleted (routes, no new value); no row for the unchanged save or the refused duplicate; UPDATE, DELETE, TRUNCATE refused "catalog_audit_log is append-only" |

## 5. Defects
None.

## 6. SPEC-ISSUEs and usability concerns
No SPEC-ISSUE. Observations (minor, behaviour is what the spec accepts):
- U-1 (X-3 / D-10): a resident form left open over a deletion says the category is unavailable but still lists the deleted one (also ones disabled meanwhile), one radio remaining checked. Choosing another category recovers (100011). Screenshot: `reviews/acceptance-state/stage1-admin-categories/r2-deleted.png`.
- U-2 (AC-07 / P-5): after a "disabled" refusal the category leaves the form's list, yet if it is enabled again, "Надіслати" sends into it although the resident sees no category selected.
- U-3: the two cases differ (the list is re-read after a disabled refusal, not after a deleted one).

## 7. NOT RUN
- AC-09(c), (d), AC-08 at 9.999 s, AC-11 "record cannot be written": automated only / excluded by the task.
- AC-01, AC-03, AC-05, AC-10, AC-NFR-01: tester A's; only touched in passing (not judged).
- Charter 1 with large, slow files: not tried (small photos only).
- Session expiry, help articles, editing in the second city, controller moderation screens in the portal: not reached / outside the chosen workflows.
