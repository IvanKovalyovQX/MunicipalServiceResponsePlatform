# Acceptance criteria: stage1-catalog

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "DF", "D-", "OI-" and section numbers refer to `spec.md`; the texts, tables and rules they name are part of the criterion.

## Test conditions

- A local test environment with default settings. Each service can be started, stopped and restarted on its own. `citizen-web` is at `http://localhost:5173`, the staff portal at `http://localhost:5174`, the API under `/api/v1`, `catalog-service` at `http://localhost:3005`. Requests outside the applications send the application's `Origin` and `x-msrp-csrf: 1`. Unless stated, the interface is `uk`.
- City A is "Test City" with the districts W "Західний район" / "West District" and E "Східний район" / "East District". City B is "Second Test City" (`SEED_SECOND_CITY=true`).
- "Electrical W" means the unit "Електрослужба, Західний район"; other units likewise.
- Staff, approved with 2FA, password `Quiet-Meadow-2026`: PL (platform admin), PA-A (portal admin of A), CO-A (controller of A), EX-A (executor of A with Electrical W and Road E), EX-2 (executor of A with Plumbing W), EX-B (executor of B with one unit).
- "Hide E": `UPDATE district SET status = 'HIDDEN' WHERE …` in the `geo` database; "restore" sets `ACTIVE`. A city is disabled with `UPDATE city SET status = 'DISABLED'`. "Within 2 minutes" is counted from the change.
- Data without a screen or API is read, and where a criterion says so changed, with SQL on the `catalog` and `identity` databases (spec 5.2). A criterion starts from unchanged test data.
- A unit is added to EX-A or a request through the portal unless the criterion says "by API".

## Catalog content

**AC-01** (P1) ← ADM-06, LIF-01, section 7.3, A9, D-03, D-06, DF-01
- Given cities A and B published and the catalog ready
- When `category`, `department`, `unit` and `routing_rule` are read for each city
- Then each city has its own 5 categories and 5 departments with the codes, order and `uk`/`en` names and examples of spec 5.4, all `ENABLED`; each category points to the department with the same code; there are 10 units (every department in W and E) and 10 routes, each from a category and district to the unit of that category's department in that district.

**AC-02** (P1) ← ADM-08, SLA-05, CMP-03, CMP-10, LIF-07, D-04, D-06, DF-06, DF-07
- Given city A published
- When `setting` and `rejection_reason` are read for it
- Then the settings are exactly `resolution_hours` 336, `reopen_window_hours` 168, `complaints_per_day` 10, `max_photos` 5, `max_photo_bytes` 10485760, `max_videos` 1, `max_video_bytes` 104857600, and the reasons are exactly the four codes of spec 5.4 with those `uk` and `en` texts, all enabled; city B has its own rows with the same values.

**AC-03** (P1) ← STF-01, ROLE-03, ADM-06
- Given city A
- When a guest requests `GET /cities/{A}/units` whole, and again with `limit=1` following every `nextCursor`
- Then 10 units, each with only `id`, `districtId` and `name {uk,en}` (for example "Електрослужба, Західний район" / "Electrical service, West District"), ordered by district ID and then by the department order of spec 5.4; the paged walk gives the same 10 in the same order; each `id` equals UUIDv5 of namespace `5b0f6c1e-3a52-4d0b-9d0e-7a4b1c2d3e4f` and `<districtId>:<code>`, and each `department.id` that of `<cityId>:<code>`.

**AC-04** (P1) ← CMP-02, ADM-07, section 7.3, NFR-01, DF-05
- Given city A
- When a guest requests `GET /cities/{A}/categories`, then the `road` category's `status` is set to `DISABLED` and the request repeated
- Then first 5 items in the order of spec 5.4, each with only `id`, `name {uk,en}`, `examples {uk,en}`, `enabled: true`; then the same 5 with "Дорожнє покриття" `enabled: false`, names and examples unchanged.

**AC-05** (P2) ← ADM-06, DF-14
- Given both public reads
- When called with an unknown city ID `00000000-0000-4000-8000-000000000000`, city ID `abc`, `limit=0`, `limit=1000`, `cursor=abc` and a well-formed `cursor` that holds an ID that does not exist; and when the unit list of a city is walked with `limit=1` while one of its districts becomes inactive between two pages
- Then the unknown city answers 404 `NOT_FOUND`, every other bad value 400 `VALIDATION_FAILED`, never 5xx; the walk ends, repeats no unit and misses none that stayed active.

**AC-06** (P2) ← OI-01, ADM-07
- Given city B with its categories and units listed
- When B is disabled, and 2 minutes later enabled again
- Then while disabled both reads answer 404 and no `catalog` row of B is gone; after enabling, within 2 minutes both answer as before with the same IDs.

**AC-07** (P2) ← D-01, ROLE-02, DF-05
- Given PL signed in
- When `POST`, `PUT`, `PATCH` and `DELETE` are sent to `/cities/{A}/categories`, `/cities/{A}/units` and `/admin/categories`, and `GET` to `/cities/{A}/routing-rules`, `/cities/{A}/settings` and `/cities/{A}/rejection-reasons`
- Then every call answers 404 and the `catalog` tables are unchanged.

## Learning cities and districts

**AC-08** (P1) ← D-03, ADM-06, LIF-01, DF-02
- Given city A with 10 units
- When a third district "Північний район" / "North District" is inserted into the `geo` database as `ACTIVE` (boundary copied from W), with no command run
- Then within 2 minutes the unit list has 15 units, the new five named "…, Північний район" / "…, North District", and `routing_rule` has 5 new rows leading to them.

**AC-09** (P1) ← ADM-04, ROLE-03, DF-02
- Given city A's unit IDs recorded
- When W is renamed in `geo` to "Лівий район" / "Left District"
- Then within 2 minutes the unit list has the same IDs, W's units carry the new names, the number of routes is unchanged, and EX-A's page shows "Електрослужба, Лівий район".

**AC-10** (P1) ← D-02, ADM-04
- Given city A with 10 units and 10 routes
- When E is hidden, and after 2 minutes restored
- Then within 2 minutes of hiding the public list has only W's 5 units while `unit` and `routing_rule` keep all 10 rows; within 2 minutes of restoring the list has the same 10 IDs and there are still exactly 10 routes.

**AC-11** (P2) ← D-02, DF-04
- Given cities A and B published
- When both are disabled (so `GET /cities` answers an empty list), and after 2 minutes enabled again
- Then meanwhile both unit lists answer 404 and no `unit` or `routing_rule` row is gone; within 2 minutes of enabling, the same unit IDs and names are listed.

**AC-12** (P1) ← D-02, DF-04
- Given city A synchronised and the `catalog` rows recorded
- When for 3 minutes `geo-service` is stopped; and separately, with it running, the `geo` table `district` is renamed for 3 minutes (so cities are listed but their districts fail); and, against a stand-in for `geo-service`, when the second page of cities or of districts fails, an answer takes longer than 3 s, has an unexpected body, or is 404 for a city just listed
- Then in every case `GET /cities/{A}/units` keeps answering the same 10 units and no `catalog` row changes its content.

**AC-13** (P1) ← STF-01, DF-03
- Given the public request form opened with its city list loaded, then an empty, migrated `catalog` database and `geo-service` stopped
- When `catalog-service` is started, and role executor and city A are chosen in the form
- Then `/health/live` answers 200, `/health/ready` 503, both public reads of A answer 503 `SERVICE_UNAVAILABLE`, and the form does not say "У цьому місті ще немає підрозділів"; after `geo-service` starts, within 30 s readiness answers 200 and both reads answer 200.

**AC-14** (P1) ← DF-03
- Given a synchronised catalog
- When `geo-service` is stopped and `catalog-service` restarted
- Then readiness answers 200 and both public reads of A answer as before.

**AC-15** (P1) ← DF-01, SLA-05, D-01
- Given for city A, by SQL: `resolution_hours` set to 240, the `road` category renamed and disabled, the route of `plumbing` in W deleted, the `SPAM` reason disabled
- When 2 minutes pass, `catalog-service` is restarted, and W is hidden and restored (2 minutes each)
- Then all four changes are still there and the deleted route has not come back.

**AC-16** (P2) ← DF-01
- Given an empty, migrated `catalog` database in which the table `routing_rule` is renamed, so that giving initial data fails
- When `catalog-service` runs for 1 minute, then the table name is restored
- Then before restoring no city has any category, department, unit, setting or reason, and `initial_data_at` is empty; within 2 minutes after, both cities have the complete data of AC-01 and AC-02.

**AC-17** (P3) ← DF-01, DF-16
- Given an empty, migrated `catalog` database
- When two instances of `catalog-service` (the second on port 3015) are started at the same moment and run for 3 minutes
- Then the row counts are those of AC-01 and AC-02, with no duplicate, and both instances answer readiness 200.

## Staff and inactive units

**AC-18** (P1) ← D-02, ROLE-03, NFR-01
- Given EX-A signed in, then E hidden for 2 minutes
- When EX-A reloads their page, and PA-A opens the staff list, in `uk` and `en`
- Then both show Electrical W and "Дорожня служба, Східний район (неактивний)" / "Road service, East District (inactive)"; EX-A is still signed in; `staff_role` is unchanged.

**AC-19** (P1) ← D-02, STF-03
- Given E hidden for 2 minutes
- When PA-A opens "change role" for EX-A, additionally ticks Plumbing W and saves
- Then the dialog showed Road E ticked and marked inactive with the hint of DF-15, offered no other unit of E; after saving, `staff_role` of EX-A holds Electrical W, Road E and Plumbing W.

**AC-20** (P1) ← D-02, DF-10, DF-11
- Given E hidden for 2 minutes
- When PA-A saves EX-A's role dialog without touching anything; then opens it, unticks Road E, saves; then opens it again, and also sends Road E with Electrical W by API
- Then the first save leaves both units; the second leaves only Electrical W; the reopened dialog does not offer Road E, and the API call answers 400 `VALIDATION_FAILED` on `unitIds`.

**AC-21** (P1) ← D-02, STF-01, ROLE-02
- Given E hidden for 2 minutes and a pending executor request with Electrical W
- When the public request form is opened for city A; a request is sent by API with Road E; EX-2's units are changed by API to Plumbing W and Road E; the pending request is approved by API with Road E
- Then the form offers only W's five units; all three calls answer 400 on `unitIds`; no request, account, role row or audit entry is created or changed.

**AC-22** (P1) ← D-02, STF-03
- Given a pending executor request naming only Road E, then E hidden for 2 minutes
- When PA-A opens the request, presses approve without changes, then unticks Road E, ticks Road W and approves
- Then the request shows Road E ticked and marked inactive; the first attempt shows an error at the units and the request stays pending; the second succeeds and the account holds only Road W.

**AC-23** (P1) ← D-02, ROLE-02, DF-12
- Given E hidden for 2 minutes
- When by API: PL moves EX-A to city B with a unit of B plus Road E; PL sets EX-A to executor of A with a unit of B; PA-A changes EX-A to controller and then to executor with Road E
- Then the first two answer 400 on `unitIds`; the change to controller succeeds and removes both units; the change back with Road E answers 400.

**AC-24** (P2) ← D-02, DF-12
- Given E hidden for 2 minutes and EX-A's role dialog open in two browser tabs
- When tab 1 unticks Road E and saves, then tab 2 saves without changes; and, in a second run by API, a save that keeps Road E is still being processed while another save removes it
- Then in both runs EX-A ends without Road E; tab 2 either shows an error at the units or saves without Road E, and the late save by API answers 400 on `unitIds`.

**AC-25** (P1) ← D-02, OI-02
- Given E hidden, then the `catalog` database recreated empty, migrated, and `catalog-service` synchronised
- When PA-A opens the staff list, then EX-A's role dialog, ticks Plumbing W and saves
- Then EX-A is shown with Electrical W and "Невідомий підрозділ (неактивний)"; the dialog has it as a ticked checkbox; after saving, `staff_role` still holds Road E's ID besides Electrical W and Plumbing W.

**AC-26** (P1) ← D-02, DF-09, DF-10
- Given `catalog-service` stopped and `identity-service` restarted afterwards
- When PA-A opens the staff list and EX-A's role dialog; then `catalog-service` is started, within 1 minute of which PA-A reloads and saves the dialog unchanged
- Then while stopped EX-A shows "Не вдалося завантажити підрозділи…" and saving the executor role is unavailable (by API: 502 `UPSTREAM_UNAVAILABLE`); after reload both units are shown and after saving `staff_role` holds both.

**AC-27** (P1) ← DF-09, NFR-04
- Given three pending requests (one executor, two controllers), and `catalog-service` first stopped, then in a second run suspended (`kill -STOP`)
- When in each run: a resident signs in and opens the map; staff sign in; PA-A lists requests and staff, approves one controller, rejects the other, blocks, unblocks and resets 2FA of CO-A; a controller request is submitted; an executor request is submitted; the executor request is approved
- Then everything except the last two succeeds, each staff call answering within 5 s; the last two answer 502 within 5 s and store nothing.

**AC-28** (P2) ← D-02, OI-03
- Given EX-B, then city B disabled for 2 minutes
- When PL opens the staff list, saves EX-B's role by API unchanged, and blocks and unblocks EX-B
- Then EX-B's unit is shown marked inactive; the save answers 400 on `cityId` and changes nothing; block and unblock succeed.

**AC-29** (P2) ← DF-09, DF-03
- Given `geo-service` stopped and `identity-service` restarted afterwards
- When PA-A opens the staff list, both public catalog reads are called, and EX-2's units are saved by API
- Then unit names are shown with a dash for the city, both reads answer 200, and the save answers 502.

**AC-34** (P2) ← DF-03, DF-09
- Given a synchronised catalog
- When its database refuses connections, and 1 minute later accepts them again
- Then meanwhile `/health/live` answers 200, `/health/ready` and both public reads 503; afterwards both reads answer as before without a restart.

## Installations, tests, documentation

**AC-30** (P1) ← STF-03, ROLE-03, sign-in D-02, D-02
- Given an installation of the previous release with Kyiv published, an executor with two Kyiv units, a pending executor request, and recorded: the whole response of `GET /cities/{Kyiv}/units` and the rows of `staff_role` and `access_request`
- When the new release is installed and `pnpm env:start` run, with no volume deleted
- Then the applications start; within 2 minutes the unit list is identical (IDs, names, order); the recorded rows are unchanged; the executor's page shows the same units unmarked; the request can be approved; Kyiv has 5 categories and as many routes and units as five times its active districts.

**AC-31** (P2) ← DF-01
- Given an updated installation with `resolution_hours` of one city set to 240
- When `pnpm env:start` is run again
- Then it succeeds, the value is still 240 and no `catalog` row is added or removed.

**AC-32** (P1) ← DF-16, DF-17
- Given `pnpm dev` stopped, and all rows of the development `catalog` database recorded
- When `pnpm test:api` is run
- Then it passes and the development `catalog` database holds exactly the recorded rows.

**AC-33** (P3) ← DOC-05, DOC-03, OI-04
- Given `docs/help/uk/staff-management.md` and `docs/help/en/staff-management.md`
- When they are read
- Then each explains what an inactive unit is, that the person keeps it, and that it cannot be given back once removed.

## Non-functional

**AC-NFR-01** (P2) ← NFR-04
- Given Kyiv published and 100 staff accounts, 50 of them executors
- When `GET /cities/{Kyiv}/categories`, `GET /cities/{Kyiv}/units` and `GET /staff/accounts` are each requested 100 times, 10 at a time
- Then every answer is 200 and the 95th percentile of each group is under 500 ms.

**AC-NFR-02** (P1) ← ROLE-02, DF-05
- Given `catalog-service` running
- When its port is called directly: public reads without a credential, with identity's credential and with only forged `x-msrp-assertion` headers; `/internal/cities/{A}/units` without a credential and with the gateway's; and `/api/v1/internal/cities/{A}/units` and its `%2e%2e` path variants are called through the gateway
- Then every direct call answers 401, every gateway call 4xx without unit data; only identity's credential opens `/internal`, and only the gateway's opens the public reads.

**AC-NFR-03** (P1) ← invariant 8
- Given the logs of `catalog-service`, `identity-service` and the gateway after AC-12, AC-13, AC-27 and AC-NFR-02
- When they are searched
- Then there is no `CATALOG_*_TOKEN` value, database password or connection string, email address or `geo` response body; each failed synchronisation run has a line with its reason.

**AC-NFR-04** (P1) ← NFR-01, DF-15
- Given E hidden and the staff screens of AC-18, AC-19 and AC-25
- When read in `uk` and in `en`
- Then all new texts are those of DF-15 in the chosen language, with no keys and no mixed language; unit names follow the language.

**AC-NFR-05** (P1) ← NFR-03
- Given the staff list, the role dialog and a request with an inactive unit, keyboard only and axe
- When a tester unticks the inactive unit and saves, and in another run approves a request with it to get the error
- Then "неактивний" is part of the checkbox's accessible name, not shown by colour alone; every step works by keyboard with visible focus; the hint is read with the group before the unit is removed; the error is announced, tied to the unit group and focus lands on a checkbox; no level A or AA violation.

**AC-NFR-06** (P2) ← NFR-02
- Given a 360 px wide screen and inactive and unknown units
- When the own page, staff list, request list and both forms are used in `uk` and `en`
- Then there is no horizontal scrolling and no clipped or overlapping text or control.
