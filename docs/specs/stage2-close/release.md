# Release page of stage 2

What `TESTING.md` 9 asks for, what proves it, and what is not done. An exception is not a pass. Stage 1 has [its own page](../stage1-close/release.md).

**"Done when" of the stage:** met. The figures of the statistics page and of its CSV, XLSX and PDF files equal the reference dataset (11h-1, `docs/specs/stage2-reference-match/traceability.md`).

## 1. Release rules

| Rule | State | Evidence |
|---|---|---|
| All blocking checks have passed | Met, with exceptions F-1, F-2 and E-7 | Section 2 |
| No open Critical or High defects | Met | No backlog of stage 2 in `reviews/` holds a known defect of these levels, or an open blocker or major. `pnpm audit` on 2026-12-31: none of these levels, 3 moderate, all in the tools of the linter |
| All requirements of the stage are covered or have an exception | Met, with exceptions F-1 to F-4 | Section 4 |
| Documentation is updated in both languages | Met | Help articles in `uk` and `en`: `scripts/help.spec.mjs`; interface texts: `packages/i18n` and every story in both languages. Read by a person: F-3 |
| Rollback and migrations have been tested | Met, with exceptions F-4 and F-5 | [ROLLBACK.md](../../app-core/ROLLBACK.md) section 7 and [BACKUP.md](../../app-core/BACKUP.md) section 12, 2026-12-31, between `e28fb1a` and `75aaf43`; no migration has changed since. Update of a stage 1 system with data: section 5 |

## 2. Runs

One computer (Apple M5, macOS 27.3), no CI.

| Check, in a clean clone of `d4d4397` | Date | Result |
|---|---|---|
| Install, lint and format, types, build | 2026-12-31 | Exit 0 |
| Unit | 2026-12-31 | Exit 0, 2,743 tests |
| Contract | 2026-12-31 | Exit 0, 12 of 12 tasks, 350 tests |
| API | 2026-12-31 | 1156 of 1156 |
| Storybook (Chromium) | 2026-12-31 | 1025 of 1025 in `uk` and in `en` |
| `pnpm test:look` | 2026-12-31 | 172 pictures the same, none written |

| Check, in the working folder | Date | Result |
|---|---|---|
| `pnpm test:speed` | 2026-12-31, on `fcbbc0c` | `SPEED: PASSED`, on mains power ([SPEED.md](../../app-core/SPEED.md)) |
| Going back to stage 1 and forward again, and recovery, by hand | 2026-12-31, on `75aaf43` | Passed, with F-4 and F-5 |
| Update of a stage 1 system with data, by hand | 2026-12-31, from `e28fb1a` to `d4d4397` | Passed (section 5) |

Each check of the clone was run once and passed the first time; no file of the clone changed. It used the local `.env` and the running development containers, with the databases of the API tests, so it does not prove a first installation on another computer. After `d4d4397` only documents changed.

**Not repeated:** `pnpm test:speed` and the trials of 11h-4, because after the speed run only documents changed, and after the trials only documents and the trial tool of the backup tests.

**Not run:** integration suites (F-1) and browser journeys, WebKit included (F-2).

## 3. Exceptions

F-1 to F-5 were approved by the human on 2026-12-31, before the run. The review after the run found that an update of an installation with data had never been tried; the human allowed one trial, and it passed (section 5).

| ID | Not met or not done | Why | Latest |
|---|---|---|---|
| F-1 | Integration suites on the final code of stage 2. The last full run was in 11a-1 (2026-12-30). From 11e-3 to 11h-3 those of the backup could not have started, because a setting was missing in their system; it is repaired, not run | Decision of the human | Launch |
| F-2 | The statistics, thresholds and downloads in a browser with the real servers, and in Safari and Firefox. They are tested as stories in Chromium | Decision of the human | First real resident |
| F-3 | The new pages with a screen reader; the Ukrainian texts, help articles and emails of stage 2 read by a person. The human has looked at one Ukrainian PDF | Not done | First real resident |
| F-4 | After the recovery two accounts were tried; of the others only the number was compared | Gap of the trial, accepted with 11h-4 | Next recovery trial |
| F-5 | The older staff portal and admin panel in a browser after going back | Decision of the human | Launch |

E-1 to E-7 and E-9 of stage 1 stay open, with the dates of its page.

**Also not tried,** as the records of the slices say:

- the alert email in real mail programs and with a real provider;
- for the threshold state and its emails: two instances of a service, a crash while saving, and an outage of the broker;
- the files in LibreOffice, Numbers and Acrobat;
- a statistics page left open for 10 minutes;
- the steps listed as not tried in [ROLLBACK.md](../../app-core/ROLLBACK.md) section 7 and [BACKUP.md](../../app-core/BACKUP.md) section 12.

## 4. Requirements

The number counts files of tests and stories that name the requirement, those of stage 1 included. The numbers of criteria such as `AC-NFR-01` are not counted. It shows that a test exists, not how much it covers; the traceability files say which.

| Requirement | Slices | Test files that name it | Traceability in `docs/specs/stage2-…` | Note |
|---|---|---:|---|---|
| ANL-01 | 11b, 11c, 11h-1 | 7 | city-statistics, reference-match, rollback, speed, statistics-breakdown |  |
| ANL-02 | 11b, 11h-1 | 9 | city-statistics, reference-match, statistics-breakdown |  |
| ANL-03 | 11b | 4 | city-statistics, reference-match, statistics-breakdown |  |
| ANL-04 | 11d | 5 | overdue-threshold, threshold-state |  |
| ANL-05 | 11e-1, 11e-2, 11e-3 | 12 | overdue-alert, threshold-email, threshold-state |  |
| ANL-06 | 11f, 11g, 11h-1 | 10 | reference-match, report-export, report-pdf |  |
| ANL-07 | 11a-1, 11f, 11g | 12 | city-statistics, facts, overdue-alert, report-export, report-pdf, statistics-breakdown, threshold-email, threshold-state |  |
| ANL-08 | 11a-1, 11b | 10 | city-statistics, facts, statistics-breakdown, threshold-state |  |
| NOT-04 | 11e-3 | 3 | rollback, threshold-email | Ukrainian text not read by a person: F-3 |
| LIF-11 | 11b | 3 | city-statistics, reference-match |  |
| ADM-08 | 11d | 18 | overdue-threshold, rollback | The overdue threshold only. Email templates are stage 3 |
| ADM-10 | 11d | 7 | overdue-threshold | Changes of a threshold |
| NOT-07 | 11e-2, 11e-3 | 20 | threshold-email, threshold-state | The alert email |
| NFR-01 | 11b to 11h-2 | 9 | help-statistics, overdue-alert, overdue-threshold, report-export, report-pdf | Every story runs in both languages. See F-3 |
| NFR-02 | 11b to 11h-2 | 3 | city-statistics, help-statistics, overdue-alert, overdue-threshold, report-export, report-pdf, statistics-breakdown | Widths of the stories and `pnpm test:look`. See F-2 |
| NFR-03 | 11b to 11h-2 | 1 | city-statistics, help-statistics, overdue-alert, overdue-threshold, report-export, report-pdf, statistics-breakdown | The accessibility check of every story. See F-3 |
| NFR-04 | 11h-3 | 6 | city-statistics, speed, statistics-breakdown, threshold-state | Proved by `pnpm test:speed`, one computer only |
| NFR-05 | 11h-3 | 1 | speed | Proved by `pnpm test:speed`, one computer only; the test file that names it is an integration test, not run |
| NFR-06 | 11a-1, 11e-2, 11e-3 | 19 | city-statistics, facts, overdue-alert, rollback, statistics-breakdown, threshold-email, threshold-state | The statistics. See F-1 |
| NFR-07 | 11a-2, 11h-4 | 16 | facts-backup, rollback, threshold-email, threshold-state | See F-1, F-4 |
| DOC-01 | 11h-2 | 3 | help-statistics |  |
| DOC-02 | 11h-2 | 4 | help-statistics |  |
| DOC-03 | 11h-2 | 3 | help-statistics, overdue-alert, overdue-threshold, threshold-email |  |
| DOC-04 | 11h-2 | 3 | help-statistics, overdue-alert, overdue-threshold |  |
| DOC-05 | 11d, 11e-3, 11h-2 | 4 | help-statistics, overdue-alert, overdue-threshold, threshold-email |  |
| ROLE-01 | 11b | 15 | city-statistics, help-statistics, overdue-alert, overdue-threshold, report-export, report-pdf, statistics-breakdown |  |
| ROLE-02 | 11b | 47 | city-statistics, overdue-alert, overdue-threshold, report-export, report-pdf, statistics-breakdown |  |
| NOT-08 | 11e-3 | 11 | threshold-email | The alert email |
| PRV-07 | 11a-2 | 37 | none names it | Its criterion is AC-06 of `stage2-facts-backup` |

## 5. Updating a running installation

- Start with `pnpm env:start`: it adds the new settings to `.env`, creates the database `analytics` and starts PostgreSQL with 200 connections. The order of the services is in the root [README.md](../../../README.md).
- At the first start `analytics-service` reads the earlier complaints. Every unit already above its threshold is reported: one email for each unit and controller.
- An installation that ran `analytics-service` without its second migration (a development system between 11a and 11e-2) was not tried.
- Back to stage 1: [ROLLBACK.md](../../app-core/ROLLBACK.md).

### Trial of the update, 2026-12-31

A temporary system with invented people, built, restored and used with `e28fb1a`: 8 complaints, 2 of 6 active ones overdue, 411 rows in six databases. Then the same data with `d4d4397`.

| Part | Seen |
|---|---|
| `scripts/ensure-env.mjs` | Added 26 missing settings and changed none |
| `pnpm db:migrate` | 2 s, exit 0. Every earlier row was the same; each of the 10 units got the threshold of 20%; the migrations were `catalog-service` `0005` and `notification-service` `0002` on databases with data, and all of `analytics-service` on its new database |
| `pnpm db:seed` | Changed nothing |
| Start | Eight services ready in 5 s |
| People | A resident, an executor, a controller and the platform admin stayed signed in. A new complaint was sent, taken and closed with evidence |
| Statistics | Equal to the complaints, those from before the update included |
| Unit above its threshold (2 of 6, limit 20%) | Shown, and each of the two controllers got one email. The platform admin could change the threshold |
| `pnpm backup:create`, `pnpm backup:check` | Exit 0, all eight proofs, seven databases |

Not as in a real update: the containers were not those of `pnpm infra:up`, so the change to 200 connections was not tried; the database `analytics` was created by hand with the statement of `scripts/ensure-databases.mjs`; the addresses of `analytics-service` were changed to those of the temporary system and Google sign-in was left out; the services started in the order of the test command; the stored files were not compared; the portal and the panels were not opened. The deadlines of two complaints were moved into the past in the database. Before the update, the restore and the work on stage 1 were repeated for mistakes in the script of the trial; the update itself was made once.

## 6. Before the first real resident and before launch

**First real resident:** F-2, F-3, and E-1 to E-6 with the list of the stage 1 page.

**Launch:** F-1, F-5, E-7, E-9, the list "Before launch" in [SLICES.md](../../app-core/SLICES.md) and the questions in [README.md](../../app-core/README.md). In the load measurement look at the statistics: beside all other reads they take 413 ms of the 500 ms allowed, the least room of all.

**Next recovery trial:** F-4.
