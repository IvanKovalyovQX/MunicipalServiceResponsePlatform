# Acceptance test A (black-box): stage1-catalog

## Verdict
**ACCEPTED.** 35 PASS, 0 FAIL, 5 NOT RUN. No blockers, no defects against the acceptance criteria.

## Environment
- Acceptance copy `a` (portal :4574, web :4573, gateway :4500, catalog :4505), its own databases; 2026-12-24/25. No version or commit is shown.
- Roles: guest, resident, PL, PA-A (and PA-A2), EX-A, EX-2, EX-B, CO-A. Playwright scripts through Bash; portal in `uk` and `en`. No source code, tests, diffs or other reports read (ARCHITECTURE.md was searched for the credential rule only).
- Scripts and screenshots: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/ta3`.
- Deviation: after the timed checks (AC-06, AC-08 to AC-10), later state changes were applied by restarting `catalog-service` instead of waiting.

## Results

| AC | Result | Evidence |
|---|---|---|
| AC-01 | PASS | SQL, both cities: 5 categories and 5 departments with spec codes, order, texts, all enabled; category to same-code department; 10 units; 10 routes to the matching unit |
| AC-02 | PASS | 7 settings and 4 reasons with exact values and texts, per city |
| AC-03 | PASS | 10 units, only `id`, `districtId`, `name`; `limit=1` walk identical; unit and department IDs equal UUIDv5 |
| AC-04 | PASS | 5 closed items; after disabling `road` only its `enabled` is false; restored |
| AC-05 | PASS | unknown city 404, all other bad values 400; walk with East hidden between pages ended with 7 unique units |
| AC-06 | PASS | B disabled: both reads 404, rows kept; enabled: 200 with 10 units within 2 min |
| AC-07 | PASS | as PL all 15 calls answered 404; catalog rows unchanged |
| AC-08 | PASS | 15 units after 57 s, five "North District" units, 5 new routes to them |
| AC-09 | PASS | same IDs, "Left District" names, route count unchanged by the rename (15 with the added district); EX-A page shows "Лівий район" |
| AC-10 | PASS | 5 West units after about 31 s, unit rows and 10 routes kept; restored same 10 IDs |
| AC-11 | PASS | all cities disabled: `/cities` empty, unit lists 404, row counts unchanged; same IDs and names after enabling |
| AC-12 | PASS | geo stopped, `district` table renamed, and a stand-in (cities page 2 500, districts page 2 500, 3.6 s answer, unexpected body, districts 404): units and rows identical in every case (forced runs, not 3 minutes) |
| AC-13 | PASS | live 200, ready 503, reads 503; open form shows "could not be loaded", not "no units yet"; ready and reads 200 4 s after geo start |
| AC-14 | PASS | geo stopped, catalog restarted: ready 200, both reads identical |
| AC-15 | PASS | on city B: 240, renamed and disabled `road`, deleted route and disabled SPAM survived restarts and hide/restore of West |
| AC-16 | PASS | `routing_rule` renamed, 45 s: no data and no initial mark; 3 s after restoring the name both cities complete |
| AC-17 | NOT RUN | no supported way to start a second instance on port 3015 in the acceptance copy |
| AC-18 | PASS | own page and staff list in `uk`/`en` show the inactive mark; EX-A still signed in; `staff_role` unchanged |
| AC-19 | PASS | Road East ticked and marked with hint, no other East unit; save holds Electrical West, Road East, Plumbing West |
| AC-20 | PASS | untouched save keeps all; after untick and save it is not offered; API with it: 400 `unitIds` |
| AC-21 | PASS | public form offers 5 West units; request, EX-2 change and approval with Road East: 400 `unitIds`, rows and audit unchanged |
| AC-22 | PASS | Road East ticked and marked; approve: 400, error at units, request stays pending; then Road West only: accepted |
| AC-23 | PASS | first two 400 `unitIds`; controller 200 and units removed; back with Road East 400 |
| AC-24 | PASS | tab 2 got 400, showed "Check this value." and dropped Road East. API run: the two concurrent saves were both 200 (keeping save applied first), end state without Road East; the order "removal first, late keep" could not be forced from outside |
| AC-25 | PASS | catalog emptied and resynchronised: "Невідомий підрозділ (неактивний)" / "Unknown unit (inactive)", ticked checkbox; after save the ID is still held |
| AC-26 | PASS | list and dialog show "Не вдалося завантажити підрозділи…" (dialog after its retries), Save disabled, API 502; after start both shown and saved |
| AC-27 | PASS | stopped and suspended: all other actions succeed, slowest about 3.0 s; executor request and approval 502 (about 3.1 s when suspended), nothing stored |
| AC-28 | PASS | EX-B unit marked inactive; unchanged save 400 `cityId`, roles unchanged; block and unblock 200 |
| AC-29 | PASS | unit names shown, city a dash; both reads 200; save 502 |
| AC-30 | NOT RUN | checked by the orchestrator (others) |
| AC-31 | NOT RUN | checked by the orchestrator (others) |
| AC-32 | NOT RUN | checked by the orchestrator (others) |
| AC-33 | PASS | both help files explain inactive units, that they are kept and cannot be given back once removed |
| AC-34 | PASS | connections refused: live 200, ready and reads 503; afterwards recovered without restart, same data |
| AC-NFR-01 | NOT RUN | checked by the orchestrator (others) |
| AC-NFR-02 | PASS | no or forged credential 401; gateway credential opens public reads only (internal 401); identity's opens internal only (public 401); internal paths through the gateway 404/400 without data |
| AC-NFR-03 | PASS | catalog, identity and gateway logs of copy `a`: no catalog token, connection string, email address or geo body (the only `@` matches looked at are package paths); failed runs carry a reason |
| AC-NFR-04 | PASS | DF-15 mark, unknown-unit name and hint in both languages, no keys or mixing (numbered "Unknown unit 1, 2" not exercised) |
| AC-NFR-05 | PASS | mark is in the checkbox name; keyboard untick/save and approve with visible focus; hint describes the group in the role dialog; error tied to the group, focus on a checkbox; axe: no A/AA violations. Not checked with a real screen reader |
| AC-NFR-06 | PASS | 360 px, `uk`/`en`: own page, staff list, requests, role, approval and request forms, unknown unit: scroll width 360; `uk` screenshots show no clipping or overlap |

## Defects
None.

## SPEC-ISSUEs
None.

## Observations (not failures)
- The approval form shows a request's inactive unit ticked and marked, but without the DF-15 hint. Spec 4.6 asks for the hint for held units only, so this is read as intended; AC-NFR-05 could say so.
- If the single `catalog_state` row is missing (the tester removed it by hand while emptying tables), runs log `APPLIED` but readiness stays 503. This is outside any criterion.

## Data left behind
All services answer and all districts and cities are active. The catalog was rebuilt from empty, so it holds initial data. EX-A's units are back to the two seeded ones. CO-A's 2FA was reset by AC-27 and enrolled again (`state-a.json` updated). Test access requests and the accounts accepted from them remain in the copy's identity database.
