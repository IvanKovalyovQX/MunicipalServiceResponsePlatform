# Risk triage: stage1-admin-categories (slice 8a-1)

Date: 2026-12-26, code at `bec1d2e` plus the working tree. Read-only: nothing was run. Inputs: REQUIREMENTS (ADM-06, ADM-07, NFR), `reviews/reconcile.stage1-admin-categories.md` (Q-1 to Q-7, X-1 to X-4, DF-01 to DF-15), both BA reports, targeted code reads. `spec.md` was not read. `CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `GW` is `services/api-gateway`.

## 1. Tier: Standard stays

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. "Platform admin changes categories" is already the rule (REQUIREMENTS section 2). Sign-in, session and CSRF behaviour do not change. New are a first use of that rule in `CAT`, a third allowed origin and one service credential. This is the closest call, so the security pass is required |
| Migrates existing data | No: both migrations only add (DF-14) |
| Breaks a contract a deployed consumer uses | No. New routes and one new internal read; the public `Category` schema stays as it is |
| The human asks | No |

**The tier becomes Critical if the design** changes how sessions, assertions or CSRF are checked, lets the new credential open anything that holds resident data, or rewrites or deletes existing rows in a migration.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | First admin write routes, `CAT` checks staff and role for the first time, new `COMPLAINT_CATALOG_TOKEN`, third origin (DF-07, DF-11) |
| `pii` | no | Audit holds an actor ID and catalog texts; the new read answers only whether complaints exist |
| `money` | no | None |
| `data-integrity` | yes | Deletion beside submission and transfer (Q-2), synchronisation beside admin writes, bulk route moves (Q-3), stale versions (DF-06), permanent audit (Q-5) |
| `external-input` | yes, low | Admin free text in `uk` and `en`, shown in three applications and copied into complaints and emails (X-2, DF-02) |
| `perf` | yes, low | New query on `complaint` by category with a new index; admin actions are rare |
| `ui` | yes | New application `apps/admin-panel` |
| `public-contract` | yes, internal | OpenAPI: admin API and internal read; new settings `ADMIN_PANEL_URL`, `COMPLAINT_CATALOG_TOKEN` and the address of `CS` for `CAT` |

## 3. High risks

| ID | Risk | What the spec or plan must settle |
|---|---|---|
| R-1 | Deletion decides on an old answer. `CS` is asked outside the transaction. Meanwhile another admin can enable the category, a complaint is sent, and the category is deleted anyway. An old `disabled_at` after enable and disable defeats the 10 seconds | The delete transaction requires `DISABLED` and the same `version` again. Enabling clears `disabled_at`; disabling always sets it; editing a disabled category does not count as enabling. A disabled category without `disabled_at` (set by SQL, as tests do) is never treated as "long ago" |
| R-2 | The 10 seconds are safe only while `CS` cannot save later than that after reading the rules. Today the budget is 4.8 s (`time-budget.ts`, `limitTransaction`). The two numbers live in two services with no link | Count the time from `Clock` in `CAT`. Name the link in the spec and test a submission and a transfer held between check and save. Only an explicit "no complaints" answer allows deletion: timeout, 404 from an older `CS`, 401 or an unknown body give 503. "Complaints" means every status, moderation included |
| R-3 | Synchronisation beside admin writes. A district added during a run can miss a new category for good, or get a route to the old department; a route inserted for a category being deleted breaks one of the two transactions | Every admin write that touches categories or routes first takes `FOR UPDATE` on the `city` row, at READ COMMITTED, then reads districts and units. Own small pool: the write pool has one connection, held during calls to `geo-service`. No HTTP inside the transaction. Integration test in both orders |
| R-4 | Partial or wrong route change. New complaints follow `routing_rule`, not the department of the category | Category, routes (also of inactive districts and units) and audit row in one transaction. A department of another city is refused. Name uniqueness and the next position are decided under the same lock. Waiting complaints keep their unit |
| R-5 | `CallerGuard` checks only which service calls. A new route with `AllowCaller('gateway')` and no role check is open. In `CS`, a new access kind falls back to the gateway token (`access.ts`), and the notification token opens resident email reads | Default deny: an admin route without a declared role is refused. Require gateway token, assertion for `catalog-service`, `STAFF`, `PLATFORM_ADMIN`. The new `CS` read accepts only the new token, the new token opens only that read, `GW` never routes it. Admin fields have their own schema |
| R-6 | Cannot be undone or rewritten: a deleted category, and the audit log | Audit append-only in the database (trigger, as `staff_audit_log`), written for each real change, with old and new values, none for a refused one. A repeated request does not write a second record |
| R-7 | The origin list is one for all routes: all three applications may call admin, staff and resident writes. Existing `.env` files are not changed by `ensure-env` | Accept the single list and record it. `ADMIN_PANEL_URL` must reach an existing installation and the test stack; a missing value must not add an empty origin |
| R-8 | Accepted steps meet catalog changes for the first time: five categories expected in city A, a deleted category kept in an open form (X-3) or in a filter address, the `pacts` task cycle, index migration | Own city for new tests (DF-13). Check that filter and similar-complaints calls with a deleted ID show no error page. `CREATE INDEX` blocks writes while it builds: accept at this size; journal `when` above 1798210800000 |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes**, narrow | auth, external-input | R-5 and R-7: each new route as guest, resident, the four other staff roles, without CSRF header, from a foreign origin, and directly at `CAT` and `CS` with other service tokens; a blocked or signed-out admin; extra fields, a foreign department, markup and control characters in names, also in the email that holds them. Not the whole sign-in of `identity-service` |
| performance | **no** | `perf` is one indexed existence query on rare actions | An integration test or review shows that the query uses the new index; no load test. R-2 is correctness and belongs to the tests |
| accessibility | **yes**, new screens only | ui | NFR-03 and NFR-02 for sign-in, two-step code, city choice, list, forms, confirmations, "no access": keyboard only, focus in and after dialogs, errors and conflicts announced, state not by colour, expiry warning, 360 px and 200% zoom, `uk` and `en`. Not the portal |

## 5. NFR criteria needed

The business set already has 12, so merge these into existing criteria.

1. **Access (into the permission criterion).** Every new endpoint answers 401 to guests and residents and 403 to other staff roles, and nothing changes; the internal read answers only to its own credential.
2. **All or nothing (into the deletion criterion).** A change, its routes and its audit record are saved together or not at all. Deletion happens only after a positive answer that there are no complaints, for the version that was checked.
3. **Accessibility (into the texts criterion).** Every new screen works with the keyboard only and at 360 px, and the automated accessibility check reports no violations.

Recorded as **not in this slice** (to the spec or backlog):
- rate limit for admin writes (DF-12), metrics and alerts, load test (slice 9);
- `catalog.changed.v1` (DF-10) and a screen for the audit (stage 3);
- reload of the category list in an open resident form (X-3), order of categories, Help section (8c);
- one origin list per audience (R-7).

## 6. Exploratory charters

1. Explore disable, enable and delete with two admins, a resident and an executor, with forms opened before the change and large files that make submissions slow, to discover a complaint in a deleted category, a wrong "nothing changed" or a screen that stays stale.
2. Explore a change of main department and a new category while a district is published, hidden and returned, to discover complaints that become unrouted or reach the old department.
3. Explore an installation upgraded from the previous step, with an old `.env`, existing complaints and `complaint-service` stopped and started during a deletion, to discover refused sign-in, a hanging button or a deletion that happens later.
4. Explore one browser with the portal, the resident site and the panel, different accounts, sign-out, expiry and a role change in another tab, to discover actions under the wrong account, lost form text or data left on screen.
5. Explore old and renamed categories with names at the length limits, both languages and look-alike spellings, through resident form, staff filter, history and emails, to discover duplicates that pass, broken layout or names that staff cannot match.
