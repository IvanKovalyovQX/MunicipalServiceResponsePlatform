# MSRP Slice Plan

The product is built in steps. This file shows what is accepted and what is left. One slice = one `<slug>` = one pipeline run.

## Rules

1. Work on **one slice at a time**, from top to bottom. Start the next one only when the current one is accepted and committed.
2. **Accepted steps are closed.** Do not re-analyse, re-review or refactor them. A defect found there later is a separate Fast-tier fix.
3. A slice covers only its listed requirements. Anything else goes to `reviews/backlog.<slug>.md`.
4. At most 12 acceptance criteria. If there are more, split the slice.
5. Every slice needs: working behavior, tests at the planned layers, `uk` and `en` texts, permission checks for its endpoints.
6. Help articles, visual snapshots, load tests and the manual screen reader check belong to the closing slices (8c and 9).

Status: `todo` · `in progress` · `done`

## Accepted (status reported on 2026-12-25)

| Step | Covers | Status |
|---|---|---|
| 1 | Sign-in for residents and staff | done |
| 2 | Map objects and search | done |
| 3 | Categories, units and routing | done |
| 4 | Photos and videos | done |
| 5 | Complaints and resident screens | done |
| 6a | Staff queue and everyday work | done |

Requirements expected in these steps: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, ROLE-01, ROLE-02, ROLE-03, ROLE-04, STF-01, STF-02, STF-03, STF-04, STF-05, STF-08, MAP-01, MAP-02, MAP-03, MAP-04, MAP-05, MAP-06, MAP-07, MAP-08, MAP-09, LIF-01, LIF-02, LIF-03, LIF-04, LIF-05, LIF-06, LIF-07, LIF-08, LIF-10, CMP-01, CMP-02, CMP-03, CMP-04, CMP-07, CMP-08, CMP-09, HIS-01, HIS-02, HIS-03, HIS-04, HIS-05, HIS-06, HIS-07, PRV-01, PRV-02, PRV-05, PRT-01, PRT-02, PRT-03, PRT-04.

This list is an expectation, not a check. Compare it **once** with the traceability files of steps 1–6a (documents only, no new test runs). Put anything missing into the "Gaps" table below.

## Left in stage 1

| Slice | Result the user can see | Requirements | Status |
|---|---|---|---|
| 6b | Moderation, reopening, small resident items | PRV-03, PRV-04, PRV-06, PRV-07, LIF-09, CMP-05, CMP-06, CMP-10 | done |
| 7a | Emails: received, closed with a link to the evidence, rejected, access decision | NOT-01, NOT-02, NOT-03, NOT-05, NOT-06, NOT-07, NOT-08 | done |
| 7b | 14-day deadline: overdue complaints become a priority; reopening restarts it | SLA-01, SLA-02, SLA-03, SLA-04 | done |
| 8a-1 | New admin panel: platform admin signs in, chooses a city, manages categories | ADM-06 (categories), ADM-07 | done |
| 8a-2 | Admin manages departments; a new one gets a unit in every district | ADM-06 (departments) | done |
| 8a-3 | Admin chooses the unit for each category and district, and sees missing routes | ADM-06 (routes) | done |
| 8b-1 | Admin changes the deadline, the reopening window and the limits of a city | ADM-08 (numeric settings), SLA-05 | done |
| 8b-2 | Admin manages the rejection reasons of a city | ADM-08 (rejection reasons) | done |
| 8c-1 | Staff read and search the help for their role in the staff portal | DOC-01, DOC-02, DOC-03, DOC-04, DOC-05 (portal) | done |
| 8c-2 | The same help in the admin panel | DOC-01, DOC-02, DOC-03, DOC-04, DOC-05 (panel) | done |
| 9a | One command makes an encrypted backup, another proves that it can be restored | NFR-07 (backup) | done |
| 9b-1 | After a loss the system works again, without deleted accounts, old sessions or lost evidence | NFR-07 (recovery), PRV-07 | done |
| 9b-2 | Going back one version is tried and recorded | `TESTING.md` 9 (rollback) | done |
| 9c | One command shows that all reads and the district map keep their limits | NFR-04, NFR-05, NFR-06 (traced), PRT-04 (traced) | done |
| 9d-1 | The checks of 6b and 8b-2 that were never run are done; what they find is repaired or recorded | NFR-01, NFR-02, NFR-03; PRV-02, PRV-04, PRV-06, LIF-07, LIF-09, HIS-07, ROLE-02, ADM-08 (checked again) | done |
| 9d-2 | Main journeys pass in WebKit (Firefox: tried by a person in 9e); all stories are used in both languages | NFR-01, NFR-02, NFR-03 | done |
| 9e-1 | One command starts a system that a person can try in Safari and Firefox on this Mac, and removes it; a checklist is ready | NFR-01, NFR-02, NFR-03 | done |
| 9e-1b | The same system can be opened to an iPhone in the home Wi-Fi, for an hour at a time | NFR-02, CMP-03 | cancelled, not built |
| 9e-2 | A person has tried it with a screen reader, Safari, Firefox, an authenticator app and files from a phone | NFR-01, NFR-02, NFR-03, CMP-03, AUTH-01, STF-04, STF-05 | closed with exceptions |
| 10a | New look, base: colours, type, buttons, fields, statuses, icons, page frame, sign-in pages of all three applications | NFR-01, NFR-02, NFR-03 | done |
| 10b-1 | New look, residents: a header of two lines on a phone, the map with its panel and search | MAP, NFR-01, NFR-02, NFR-03 | done |
| 10b-2 | New look, residents: object window and complaint form | MAP-04, MAP-07, CMP, HIS, NFR-02, NFR-03 | done |
| 10b-3 | New look, residents: complaint pages, reopening and the account page | HIS, LIF-09, PRV-07, NFR-02, NFR-03 | done |
| 10c-1 | New look, staff portal: side menu, menu on a phone, "My profile", help | PRT, DOC, ROLE, NFR-02, NFR-03 | done |
| 10c-2 | New look, staff portal: lists of complaints, unrouted and waiting for moderation, filters | PRT-01, PRT-02, NFR-02, NFR-03 | done |
| 10c-3 | New look, staff portal: the complaint and its actions | PRT-03, LIF, NFR-02, NFR-03 | done |
| 10c-4 | New look, staff portal: moderation decision, access requests, staff | LIF, STF, NFR-02, NFR-03 | done |
| 10c-5 | Staff portal on a wide window: the complaint beside the list | PRT, NFR-02, NFR-03 | todo |
| 10d-1 | New look, admin panel: tabs, cities, settings, help, marks on routes | ADM, NFR-02, NFR-03 | done |
| 10d-2 | New look, admin panel: tables of categories, departments and rejection reasons | ADM, NFR-02, NFR-03 | done |
| 9f | Snapshots of about 40 pages; every release rule is met or has a recorded exception | NFR-02 (appearance), `TESTING.md` 9 | done |

If the approved acceptance criteria of 6b differ from this table, the approved criteria win.

6b was accepted on 2026-12-25 (commit `475f306`) with the open checks listed in `reviews/human-review.stage1-moderation.md`. Its approved criteria do not cite CMP-05, CMP-10 or PRV-03: the first two were accepted in step 5 (AC-26 to AC-28, AC-39, AC-69), PRV-03 in step 6a (AC-11).

7a was accepted on 2026-12-26. Open remarks: `reviews/backlog.stage1-emails.md`.

7b was accepted on 2026-12-26. Open remarks: `reviews/backlog.stage1-deadline.md`.

8a was split into 8a-1 (`stage1-admin-categories`), 8a-2 (`stage1-admin-departments`) and 8a-3 (`stage1-admin-routes`) on 2026-12-26, agreed by the human: the admin panel does not exist yet, and one slice would exceed 12 criteria.

8a-1 was accepted on 2026-12-26. Open remarks: `reviews/backlog.stage1-admin-categories.md` (B-09 and B-11 are fixed). Changing the order of categories belongs to no slice yet.

8a-2 was accepted on 2026-12-26. Open remarks: `reviews/backlog.stage1-admin-departments.md` (B-12 is fixed).

8a-3 was accepted on 2026-12-26. Open remarks: `reviews/backlog.stage1-admin-routes.md`.

8b was split into 8b-1 (`stage1-admin-settings`) and 8b-2 on 2026-12-26, agreed by the human. STF-06 (blocking staff) is already built in the staff portal and is only traced. The overdue threshold of ADM-08 belongs to stage 2, with the alert that uses it (ANL-04, NOT-04).

8b-1 was accepted on 2026-12-26. Open remarks: `reviews/backlog.stage1-admin-settings.md`.

8b-2 (`stage1-admin-reasons`) was accepted by the human on 2026-12-26 after the code review, without the acceptance testing by hand. Open remarks: `reviews/backlog.stage1-admin-reasons.md`.

8c was split into 8c-1 (`stage1-help-portal`) and 8c-2 (`stage1-help-admin`) on 2026-12-26, agreed by the human: one slice holds one application. The documentation editor (DOC-06) belongs to stage 3.

8c-1 (`stage1-help-portal`) was accepted by the human on 2026-12-27. Open remarks: `reviews/backlog.stage1-help-portal.md`.

8c-2 (`stage1-help-admin`) was accepted by the human on 2026-12-27; its four remarks were fixed before the commit. With it DOC-01 to DOC-05 are complete for stage 1.

9 was split into 9a (`stage1-backup`), 9b (`stage1-restore`), 9c (`stage1-speed`), 9d (`stage1-missed-checks`), 9e (`stage1-human-check`) and 9f (`stage1-close`) on 2026-12-27, agreed by the human together with the 13 decisions in `reviews/reconcile.stage1-check.md`. For 9d the human allowed the checks of 6b and 8b-2 that were never run, although rule 2 closes these steps. 9d was split into 9d-1 (`stage1-missed-checks`) and 9d-2 (`stage1-browsers`) on 2026-12-28, agreed by the human together with the 8 decisions in `reviews/reconcile.stage1-missed-checks.md`; small repairs of blockers and majors in the closed steps are allowed there. 9e was split into 9e-1 (`stage1-human-check-system`) and 9e-2 (`stage1-human-check`) on 2026-12-28, agreed by the human together with the decisions in `reviews/reconcile.stage1-human-check.md`.

9a (`stage1-backup`) was accepted by the human on 2026-12-27. Three of its remarks were fixed after the acceptance; the others are in `reviews/backlog.stage1-backup.md`. It covers only the backup part of NFR-07; recovery is 9b.

9b was split into 9b-1 (`stage1-restore`) and 9b-2 (`stage1-rollback`) on 2026-12-27, agreed by the human together with the six decisions in `reviews/reconcile.stage1-restore.md`: together they exceed 12 criteria.

9b-1 (`stage1-restore`) was accepted by the human on 2026-12-27. At the sign-off the complaint numbers were changed to go on from the highest number of all readable backups. With 9a it covers NFR-07; the open remarks are in `reviews/backlog.stage1-restore.md`.

9b-2 (`stage1-rollback`) was accepted by the human on 2026-12-27, with one exception to AC-04: the instruction names `pnpm infra:up` for the way forward after stopped containers. The trial is recorded in [ROLLBACK.md](ROLLBACK.md).

9c (`stage1-speed`) was accepted by the human on 2026-12-28. `pnpm test:speed` passed; the result is in [SPEED.md](SPEED.md) and counts for that computer only. Before launch it has to be decided how the 105 connections that the services can open fit into the 100 that PostgreSQL allows. The open remarks are in `reviews/backlog.stage1-speed.md`.

**Before launch** (agreed on 2026-12-27, in no slice of stage 1): the daily backup schedule and the quarterly recovery test; a limit on recovery time; a second place for account deletions, before the first real resident; a lawyer's word on the 30 days; real Google sign-in; a remote repository with CI; an alert when the deadline job stops; metrics; a limit on followers of a complaint; a limit on admin changes. From then on, every release with a database migration repeats the trial of [ROLLBACK.md](ROLLBACK.md).

## Gaps found in accepted steps

| Requirement | What is missing | Goes to slice |
|---|---|---|
| PRT-04 | Closed in 9c: `tests/api/src/status-seen.spec.ts`, see the traceability file of `stage1-speed`. Before: not cited by any criterion, so no traceability file maps it to a test. The specification of 6a lists it, and related behaviour is tested under HIS-02, HIS-04, HIS-06 and HIS-07 (6a: AC-25, AC-28) | 9 (proposed) |
| CMP-03 | Traced, partly verified: HEIC photos, HDR video and turned shots of a real phone were not looked at by a person (step 4, AC-15) | 9 (proposed) |
| AUTH-01 | Traced, partly verified: never tried with the real Google sign-in | 9 (proposed) |
| STF-04, STF-05 | Traced, partly verified: never tried with a real authenticator app | 9 (proposed) |

Compared on 2026-12-25 with the traceability files and the "Not verified" lists of steps 1 to 6a, documents only, no test runs. The other expected requirements are each cited by at least one criterion. Real screen reader, Safari, Firefox and phone checks are already part of slice 9.

## Stage 2: analytics (approved by the human on 2026-12-30)

| Slice | Result | Requirements | Status |
|---|---|---|---|
| 11a-1 | `analytics-service` collects facts about complaints from events, earlier complaints included; a reference dataset with metrics calculated by hand exists | ANL-07 (facts hold no resident data), ANL-08 (facts), NFR-06 | done |
| 11a-2 | Its database is part of the backup and the recovery; the facts agree with the restored complaints; older backups stay usable | NFR-07, PRV-07 | done |
| 11b | Controllers and admins see the statistics of their city for a month, quarter or year, compared with the period before, with the update time | ANL-01 (city), ANL-02, ANL-03, ANL-08, LIF-11, ROLE-01, ROLE-02 | done |
| 11c | The same by district and by department | ANL-01 (district, department) | done |
| 11d | The platform admin sets the overdue threshold | ANL-04, ADM-08 (threshold) | done; release with 11e-3 |
| 11e-1 | The statistics page shows which units are above their overdue threshold | ANL-05 (dashboard) | done; release with 11e-3 |
| 11e-2 | `analytics-service` notices when a unit goes above its threshold or is normal again, remembers it and publishes one event | ANL-05 (state), NFR-06 | done; release with 11e-3 |
| 11e-3 | Controllers of the city get one email, in their language, and no second one until the figure was normal again. `analytics-service` declares the new queue before its first event | ANL-05 (email), NOT-04, NOT-07, NOT-08 | done |
| 11f | A report with the current filters is exported to CSV and XLSX | ANL-06 (CSV, XLSX), ANL-07 | done |
| 11g | The same report as PDF, in Ukrainian and English | ANL-06 (PDF), ANL-07 | done |
| 11h-1 | The figures of the statistics page and of its CSV, XLSX and PDF files equal the reference dataset (the files hold no alert list and no thresholds, which is not a mismatch) | "Done when" of stage 2; ANL-01, ANL-02, ANL-06 | done |
| 11h-2 | A help article about the statistics, the alerts and the downloads, linked from the page; new pictures of the pages | DOC-01 to DOC-05, NFR-02 | done |
| 11h-3 | The speed run measures the statistics with facts in the database | NFR-04, NFR-05 | done |
| 11h-4 | Going back one version and recovery from a backup are tried with the new service | NFR-07, `TESTING.md` 9 | done |
| 11h-5 | Release page: every release rule of stage 2 is met or has a recorded exception | `TESTING.md` 9 | done |

Stage 2 was closed on 2026-12-31 with the exceptions F-1 to F-5 of its [release page](../specs/stage2-close/release.md).

11a was split into 11a-1 (`stage2-facts`) and 11a-2 (`stage2-facts-backup`) on 2026-12-30, agreed by the human together with ten decisions (`reviews/reconcile.stage2-facts.md`): together they exceed 12 criteria. Both come before 11b, and there is no release between them.

11e was split into 11e-1 (`stage2-overdue-alert`), 11e-2 and 11e-3 on 2026-12-31, agreed by the human (`reviews/reconcile.stage2-overdue-alert.md`): it touches four services and the staff portal. 11d and all three are released together.

11d to 11e-3 are released together. At the first start every unit already above its threshold is reported, one email for each unit and controller. On a development system that ran 11e-2 alone, `TRUNCATE threshold_state` in the `analytics` database makes units be reported again.

11h was split into 11h-1 (`stage2-reference-match`), 11h-2 (`stage2-help-statistics`), 11h-3 (`stage2-speed`), 11h-4 (`stage2-rollback`) and 11h-5 (`stage2-close`) on 2026-12-31, agreed by the human. 11h-1 comes first and 11h-5 last; the three between do not depend on each other. The human allowed, for these slices only: `pnpm test:look` in 11h-2 and once more before the release; one full `pnpm test:speed` in 11h-3; in 11h-4 one trial by hand each of going back and of recovery, on a temporary system. The integration suites stay not run.

Order: 11a-1, 11a-2, 11b, 11c, 11d, 11e-1, 11e-2, 11e-3, 11f, 11g, 11h-1 to 11h-5. 11f needs only 11c and can come before 11d.

What the code already gives (looked up on 2026-12-30, checked in the analysis of 11a):

- `complaint-service` publishes every event that the metrics need, and marks sent events in its `outbox` without deleting them, so earlier complaints can be counted. The history is asked for through an internal call; `analytics-service` does not read another database.
- `complaint.overdue.v1` can be missing for a complaint resolved between its deadline and the next run of the job. "Closed on time" is therefore counted from `dueAt` and `closedAt`.
- The services can already open 105 database connections and PostgreSQL allows 100. 11a-1 raises the limit to 200 and adds a test that adds up all pools.

Decisions, approved by the human on 2026-12-30 with the plan:

| No. | Question | Decision |
|---|---|---|
| S2-1 | ANL-04 says "each district and department". One threshold for each pair, or separate ones for a district and for a department? | One for each unit, that is, a department in a district. `ARCHITECTURE.md` already keeps the alert state by unit |
| S2-2 | Which department counts a complaint that was transferred? | Submitted: the first one. Closed and rejected: the one that did it. Overdue: the one that has it now |
| S2-3 | What is a period, and what is an unfinished one compared with? | Calendar month, quarter and year. An unfinished one is compared with the same number of days at the start of the period before |
| S2-4 | New service and database | `analytics-service`, as in `ARCHITECTURE.md` |
| S2-5 | Libraries for XLSX and PDF | XLSX: own writer (11f). PDF: own writer, no library, with a committed font (11g) |

## Stage 3: full admin panel (approved by the human on 2027-01-01)

| Slice | Result | Requirements | Status |
|---|---|---|---|
| 12a-1 | The platform admin sees all cities, edits the name and time zone, disables and enables; each change is logged | ADM-01 (name, time zone, status), ADM-10 | done |
| 12a-2 | The statistics and the staff portal keep working for a disabled city | ANL-01, ADM-01 | done |
| 12a-3 | The default language of a city; a true text when no city is open | ADM-01 (default language) | done |
| 12b-1a | The platform admin starts a map update of a city and gets a report of what would change; nothing live changes | ADM-01 | done |
| 12b-1b | The admin confirms the report and the map is published, all or nothing | ADM-01, ADM-04, ADM-10 | done |
| 12b-2a | The platform admin adds a city with its map source, publishes its first map and opens it | ADM-01, ADM-10 | done |
| 12b-2b | The catalog of a city with a published map exists and its six panel pages work before it is opened | ADM-01, ADM-06, ADM-08 | done |
| 12b-2c | Staff can be given to a city before it is opened | ADM-01, STF-01 to STF-03 | done |
| 12b-2d | A new version keeps the map data of cities added in the panel | ADM-01 | done |
| 12b-2e | The opening dialog counts missing executors, missing routes and disabled categories | ADM-01, ADM-06 | done |
| 12c-1 | Boundary drafts; the server refuses self-intersecting ones and finds gaps and overlaps | ADM-03, ADM-11 | done |
| 12c-2a | The admin sees the borders, the draft, overlaps and gaps on the map, and discards a draft | ADM-02, ADM-03, ADM-11, NFR-03 | done |
| 12c-2b | The admin moves points of district boundaries, also without a mouse, undoes and saves | ADM-02, ADM-03, ADM-11, NFR-03 | done |
| 12c-2c | Points of a boundary are added, removed and joined | ADM-02, ADM-03, NFR-03 | done |
| 12c-3a | Edited borders survive later map updates and new data versions | ADM-02, ADM-04, ADM-11 | done |
| 12c-3b | The admin sees which objects a draft moves to another district, and what prevents publishing | ADM-04, ADM-11, NFR-03 | done |
| 12c-3c | The admin publishes a draft; old complaints keep their district | ADM-04, ADM-10, ADM-11 | done |
| 12c-3d | Small defects of publishing found in its review | ADM-11 | todo |
| 12c-4a | An edited district follows OpenStreetMap again | ADM-02, ADM-04, ADM-10 | done |
| 12c-4b | Districts are renamed | ADM-02, ADM-04, ADM-10, ADM-11 | in progress |
| 12c-4c | A district is removed by joining it to a neighbour, and stays removed in map updates | ADM-02, ADM-04, ADM-06 | todo |
| 12c-4d | A district is added by dividing one | ADM-02, ADM-04, ADM-06 | todo |
| 12c-4e | A city without districts in OpenStreetMap can be added | ADM-01, ADM-02 | todo |
| 12d-1 | Map objects are renamed and hidden | ADM-05 | todo |
| 12d-2 | Objects are split and merged, courtyards are added; complaint history is kept | ADM-05, MAP-03 | todo |
| 12e | Page of the audit log | ADM-10 | todo |
| 12f | All staff and roles of every city in the panel | ADM-09 | todo |
| 12g | Email templates of a city | ADM-08 (email templates) | todo |
| 12h-1 | Help articles come from the database | DOC-06 | todo |
| 12h-2 | The platform admin edits help articles | DOC-06 | todo |
| 12i | Staff sign in with SSO | STF-07 | todo |
| 12j-1 | Trials: a second city with the panel only, update, going back, recovery, speed | "Done when" of stage 3; NFR-04, NFR-05, NFR-07 | todo |
| 12j-2 | Release page: every release rule of stage 3 is met or has a recorded exception | `TESTING.md` 9 | todo |

12a-1 to 12d-2 are built in this order. 12a-1, 12a-2 and 12a-3 are released together, and so are 12b-1a and 12b-1b. 12c-1, 12c-2a, 12c-2b, 12c-2c, 12c-3a, 12c-3b and 12c-3c are released together; 12c-1 has no page and no help text. 12c-2 and 12c-3 were each split in three on 2027-01-02. 12c-4 follows them and was added on 2027-01-01 (`reviews/reconcile.stage3-boundary-drafts.md`). It was split in five on 2027-01-02 (`reviews/reconcile.stage3-districts.md`); 12c-3d and 12c-4a are released with 12c-3. Before launch, for 12b-1b: a storage key for the import process that may only put objects into the map bucket, and the decision that this process may use Docker, which is root on its host. 12e to 12i do not depend on the map and can move earlier. Each slice brings its own help texts (DOC-05), translations and log entries. The runs of 12j-1 go beyond the usual tests, so the human is asked before them.

12b-2 was cut into four on 2027-01-01 with the agreement of the human (`reviews/reconcile.stage3-new-city.md`). A real second city opens only after 12b-2a to 12b-2c. 12b-2d is built before `MAP_DATA_VERSION` next grows. Before launch, for 12b-2a: `VITE_DEFAULT_CITY_ID` of `citizen-web` is set, so that a new city cannot become the first page.

Decisions, approved by the human on 2027-01-01 with the plan:

| No. | Question | Decision |
|---|---|---|
| S3-1 | Where does a map import started in the panel run? | In a separate background process of `geo-service`. No new service |
| S3-2 | How does SSO work? | OpenID Connect, with only a stand-in provider for now. It creates no accounts, and the two-step verification of MSRP stays |
| S3-3 | What are the "languages" of a city (ADM-01)? | Its default language, `uk` or `en`. Both languages stay available |
| S3-4 | What of staff management moves to the panel (ADM-09)? | The panel gets the staff of all cities for the platform admin. The staff portal stays as it is for portal admins |
| S3-5 | Which emails can a city change (ADM-08)? | Those about complaints, with a preview and a reset. Emails about accounts and alerts stay fixed |

Boundaries are drawn with the present map library, MapLibre, without another one (approved by the human on 2027-01-02).

9e-1 (`stage1-human-check-system`) was accepted by the human on 2026-12-28, after they had tried it in real Safari and Firefox with a real authenticator app. 9e-1b (`stage1-human-check-phone`) was approved and then cancelled by the human on the same day, before it was built. A check on a real iPhone (NFR-02) stays open, to be done before the first real resident uses the product; 9f lists it.

9e-2 was closed on 2026-12-30 without all its criteria: the human tried the residents' map, a complaint as a guest and the staff portal in Safari on the new look and then decided to skip the rest (admin panel and zoom in Safari, Firefox, files of a phone, screen reader, Ukrainian texts). These were not done, not passed; 9f lists them as exceptions.

9f (`stage1-close`) was accepted by the human on 2026-12-30, and stage 1 was closed with the exceptions E-1 to E-7 and E-9 of its [release page](../specs/stage1-close/release.md). 10c-5 is optional and stays open.

10a to 10d were added on 2026-12-28. While trying the product (9e-2) the human found the look of all applications unfinished, saw a clickable proposal (`docs/specs/stage1-look-base/proposal.html`) and agreed to the direction. They come before the rest of 9e-2 and before 9f, so that nothing is tried or photographed twice. 10b was cut into three slices on 2026-12-29 with the agreement of the human (`reviews/reconcile.stage1-look-residents.md`). The help pages get their layout in 10c (portal) and 10d (panel). 10c was cut into five slices on 2026-12-29 with the agreement of the human (`reviews/reconcile.stage1-look-portal.md`); 10c-5 can be left out. 10d was cut into two on 2026-12-30 with the agreement of the human (`reviews/reconcile.stage1-look-admin.md`); the panel keeps its header, without the side menu of the proposal.
