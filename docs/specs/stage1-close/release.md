# Release page of stage 1

What `TESTING.md` 9 asks for, what proves it, and what is not done. An exception is not a pass.

## 1. Release rules

| Rule | State | Evidence |
|---|---|---|
| All blocking checks have passed | Met, with exceptions E-1 and E-7 | Section 2 |
| No open Critical or High defects | Met | No backlog in `reviews/` holds a known defect of these levels, or an open blocker or major. The person reported none on 2026-12-28 and 2026-12-30 |
| All requirements of the stage are covered or have an exception | Met, with exceptions E-1 to E-6 and E-9 | Section 4 |
| Documentation is updated in both languages | Met | Help articles in `uk` and `en`: `scripts/help.spec.mjs`; interface texts: `packages/i18n` and every story in both languages. Read by a person: E-5 |
| Rollback and migrations have been tested | Met | [ROLLBACK.md](../../app-core/ROLLBACK.md) section 7, 2026-12-27, between `0a346df` and `176750b`; no migration has changed since |

## 2. Runs

One computer (Apple M5, macOS 27.3), no CI.

| Check | Date | Result |
|---|---|---|
| Clean clone: install, lint and format, types, build, unit | 2026-12-30 | Exit 0 |
| Clean clone: contract | 2026-12-30 | Exit 0 |
| Clean clone: API | 2026-12-30 | 1100 of 1100. In the run before it one test failed and 4 did not run: tests read a shared queue at the same time. Repaired in the test fixture, no product fault |
| Clean clone: Storybook (Chromium) | 2026-12-30 | 898 of 898 in `uk` and in `en` |
| Clean clone: `pnpm test:look` | 2026-12-30 | 160 pictures the same |
| `pnpm test:webkit` | 2026-12-30 | 18 of 18, main journeys 9 of 9 |
| `pnpm test:speed` | 2026-12-30 | `SPEED: PASSED`, on battery ([SPEED.md](../../app-core/SPEED.md)) |

The clone holds the content on top of `10f9756` that is committed with this slice; after it only results were written into documents. It used the local `.env` and the running development containers, with the databases of the API tests, so it does not prove a first installation on another computer.

**Not repeated:** integration, restore and rollback. `services`, `tools`, `packages/contracts` and `packages/service-kit` are the same as at `bc5cff7`. Last results: `reviews/checks.stage1-human-check-system.md` (2026-12-28, the state committed as `bc5cff7`: integration, backup and system tests, exit 0) and `ROLLBACK.md`.

## 3. Exceptions

E-1 to E-7 and E-9 were approved by the human on 2026-12-30. Stage 1 was accepted with them on the same day.

| ID | Not met or not done | Why | Latest |
|---|---|---|---|
| E-1 | Screen reader tried by a person | Skipped by the human | First real resident |
| E-2 | Admin panel and real zoom of 200% in Safari by a person | Skipped by the human | First real resident |
| E-3 | Firefox: taking and resolving a complaint, evidence as a guest | Skipped by the human | First real resident |
| E-4 | Turned HEIC photo and HDR video of a real phone | Skipped by the human | First real resident |
| E-5 | Ukrainian texts and emails read by a person | Skipped by the human | First real resident |
| E-6 | A real iPhone | The system could not be opened to a phone (9e-1b cancelled) | First real resident |
| E-7 | CI, Pact Broker, `can-i-deploy`, nightly run, requirement report | Checks run locally by decision of the human | Launch |
| E-9 | API-16 as one automated test: closing while email is down, one email later | It would stop services that all API tests share. Both halves are automated (`complaint-service` `faults/close-outages.spec.ts`: without the broker closing works, and its event follows; `notification-service` `complaint-retry.spec.ts`: each email arrives once); a tester did the whole path on 2026-12-26 (`reviews/test-a.stage1-emails.md`, AC-07) | Launch |

**Tried by a person on the old look only (2026-12-28):** authenticator app and recovery codes, registration, a complaint with files, Google stand-in, sign-in to the admin panel. On the new look the person tried the staff portal, the residents' map and a complaint as a guest in Safari on 2026-12-30.

E-8 (journeys in WebKit) is no exception any more: they were run.

## 4. Requirements

The number counts files of tests and stories that name the requirement. It shows that a test exists, not how much it covers; the traceability files say which.

| Requirement | Test files that name it | Traceability in `docs/specs/stage1-…` | Note |
|---|---:|---|---|
| ROLE-01 | 10 | admin-categories, admin-departments, admin-reasons, admin-routes and others |  |
| ROLE-02 | 41 | admin-categories, admin-departments, admin-reasons, admin-routes and others |  |
| ROLE-03 | 5 | catalog, map-objects, queue, sign-in |  |
| ROLE-04 | 5 | admin-categories, admin-departments, admin-reasons, admin-routes and others |  |
| ROLE-05 | 3 | queue |  |
| AUTH-01 | 13 | browsers, human-check-system, sign-in |  |
| AUTH-02 | 3 | sign-in |  |
| AUTH-03 | 8 | sign-in |  |
| AUTH-04 | 1 | sign-in |  |
| AUTH-05 | 9 | complaints, map-objects, sign-in |  |
| AUTH-06 | 3 | sign-in |  |
| MAP-01 | 5 | map-objects, sign-in |  |
| MAP-02 | 1 | map-objects |  |
| MAP-03 | 3 | map-objects |  |
| MAP-04 | 11 | map-objects |  |
| MAP-05 | 3 | map-objects |  |
| MAP-06 | 9 | map-objects |  |
| MAP-07 | 4 | map-objects |  |
| MAP-08 | 1 | map-objects |  |
| MAP-09 | 1 | map-objects |  |
| CMP-01 | 0 | complaints | No test names the ID; `packages/ui/src/complaints/object-complaints.stories.tsx` proves it |
| CMP-02 | 18 | admin-categories, catalog, complaints, media and others |  |
| CMP-03 | 21 | admin-settings, catalog, complaints, human-check-system and others | See E-4 |
| CMP-04 | 13 | complaints, media, queue |  |
| CMP-05 | 2 | complaints |  |
| CMP-06 | 9 | complaints, emails, moderation |  |
| CMP-07 | 2 | complaints |  |
| CMP-08 | 1 | complaints |  |
| CMP-09 | 32 | complaints, media, moderation, queue |  |
| CMP-10 | 7 | admin-settings, catalog, complaints |  |
| CMP-11 | 6 | complaints, queue |  |
| HIS-01 | 5 | complaints |  |
| HIS-02 | 5 | complaints, queue, speed |  |
| HIS-03 | 5 | complaints |  |
| HIS-04 | 7 | complaints, missed-checks, moderation, queue |  |
| HIS-05 | 3 | complaints, missed-checks, moderation |  |
| HIS-06 | 6 | admin-reasons, complaints, missed-checks, queue |  |
| HIS-07 | 13 | admin-reasons, complaints, emails, missed-checks and others |  |
| PRV-01 | 17 | complaints, deadline, emails, media and others |  |
| PRV-02 | 9 | complaints, media, missed-checks, moderation |  |
| PRV-03 | 1 | queue |  |
| PRV-04 | 10 | missed-checks, moderation |  |
| PRV-05 | 5 | backup, human-check-system, media, restore |  |
| PRV-06 | 7 | complaints, media, missed-checks, moderation and others |  |
| PRV-07 | 36 | backup, complaints, emails, media and others |  |
| LIF-01 | 8 | admin-categories, admin-routes, catalog, complaints |  |
| LIF-02 | 10 | admin-routes, complaints, queue |  |
| LIF-03 | 4 | human-check-system, queue |  |
| LIF-04 | 8 | queue |  |
| LIF-05 | 13 | admin-settings, deadline, human-check-system, media and others |  |
| LIF-06 | 8 | media, queue, speed |  |
| LIF-07 | 9 | admin-reasons, catalog, complaints, missed-checks and others |  |
| LIF-08 | 8 | admin-categories, admin-departments, admin-routes, deadline and others |  |
| LIF-09 | 15 | admin-departments, admin-routes, admin-settings, emails and others |  |
| LIF-10 | 21 | complaints, deadline, missed-checks, moderation and others |  |
| SLA-01 | 6 | admin-settings, complaints, deadline, help-portal |  |
| SLA-02 | 12 | deadline, help-portal, restore |  |
| SLA-03 | 5 | deadline, help-portal, queue |  |
| SLA-04 | 4 | admin-settings, deadline, help-portal, moderation |  |
| SLA-05 | 6 | admin-settings, catalog, complaints, help-portal and others |  |
| NOT-01 | 5 | emails |  |
| NOT-02 | 6 | emails |  |
| NOT-03 | 6 | admin-reasons, emails, missed-checks, speed |  |
| NOT-05 | 8 | emails, sign-in |  |
| NOT-06 | 6 | complaints, emails, sign-in |  |
| NOT-07 | 15 | emails, restore, rollback, sign-in and others | See E-9 |
| NOT-08 | 7 | emails, sign-in |  |
| STF-01 | 10 | catalog, sign-in |  |
| STF-02 | 2 | sign-in |  |
| STF-03 | 10 | admin-departments, catalog, sign-in |  |
| STF-04 | 14 | admin-categories, browsers, human-check-system, sign-in |  |
| STF-05 | 4 | human-check-system, sign-in |  |
| STF-06 | 18 | complaints, deadline, queue, restore and others |  |
| STF-08 | 2 | sign-in |  |
| PRT-01 | 9 | browsers, queue |  |
| PRT-02 | 5 | deadline, queue |  |
| PRT-03 | 5 | moderation, queue |  |
| PRT-04 | 1 | speed |  |
| ADM-04 | 5 | admin-departments, admin-routes, catalog, map-objects | The rule is kept in the data; editing the map is stage 3 |
| ADM-05 | 1 | complaints | The rule is kept in the data; editing the map is stage 3 |
| ADM-06 | 16 | admin-categories, admin-departments, admin-routes, catalog |  |
| ADM-07 | 20 | admin-categories, catalog, complaints |  |
| ADM-08 | 14 | admin-reasons, admin-settings, catalog, complaints and others | Without the overdue threshold (stage 2) and email templates (stage 3) |
| ADM-10 | 5 | admin-categories, admin-departments, admin-reasons, admin-routes and others | The log is written; its screen is stage 3 |
| DOC-01 | 3 | help-admin, help-portal |  |
| DOC-02 | 4 | help-admin, help-portal, missed-checks, moderation and others |  |
| DOC-03 | 3 | catalog, help-admin, help-portal, missed-checks and others |  |
| DOC-04 | 2 | help-admin, help-portal |  |
| DOC-05 | 4 | admin-categories, admin-departments, admin-reasons, admin-routes and others |  |
| NFR-01 | 49 | admin-categories, admin-departments, admin-reasons, admin-routes and others | See E-5 |
| NFR-02 | 47 | admin-categories, admin-departments, admin-reasons, admin-routes and others | See E-2, E-3, E-6 |
| NFR-03 | 22 | admin-categories, admin-departments, admin-reasons, admin-routes and others | See E-1 |
| NFR-04 | 14 | catalog, complaints, map-objects, media and others |  |
| NFR-05 | 17 | catalog, complaints, map-objects, media and others |  |
| NFR-06 | 18 | catalog, complaints, emails, map-objects and others | Email part; analytics is stage 2. See E-9 |
| NFR-07 | 20 | backup, human-check-system, map-objects, restore and others | Commands and a passed recovery; the daily schedule starts at launch |

Later, not part of stage 1: LIF-11, NOT-04, ANL-01, ANL-02, ANL-03, ANL-04, ANL-05, ANL-06, ANL-07, ANL-08 (stage 2); STF-07, ADM-01, ADM-02, ADM-03, ADM-09, ADM-11, DOC-06 (stage 3).

## 5. Before the first real resident and before launch

**First real resident:** E-1 to E-6; a second place for the list of deleted accounts.

**Launch:** E-7, E-9 and the list "Before launch" in [SLICES.md](../../app-core/SLICES.md); the questions "To clarify before launch" in [README.md](../../app-core/README.md); the limit on searches (OI-01) and the 105 connections for 100 (OP-20) in [PROJECT-SPECIFICATION.md](../../PROJECT-SPECIFICATION.md).
