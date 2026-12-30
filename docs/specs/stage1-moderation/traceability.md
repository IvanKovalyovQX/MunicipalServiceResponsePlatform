# Traceability: stage1-moderation (6b)

Written on 2026-12-30 with slice 9f; the step was accepted on 2026-12-25 without it. The files were found by the criterion in the title of a test or by the approved test plan; that they pass is shown by the runs named in `../stage1-close/release.md`. Most checks that the step left out, also by keyboard, were done in `stage1-missed-checks` (9d-1).

| Criterion | Priority | Requirement | Evidence |
|---|---|---|---|
| AC-01 | P1 | ROLE-02 | `apps/service-portal/src/access.spec.ts`, `tests/api/src/moderation-access.spec.ts` |
| AC-02 | P1 | PRV-04 | `complaint: service/moderation/list.spec.ts` |
| AC-03 | P2 | - | `complaint: src/domain/staff-cursor.spec.ts`, `complaint: service/moderation/list.spec.ts` |
| AC-04 | P1 | PRV-02, PRV-04 | `complaint: service/moderation/visibility.spec.ts`, `tests/api/src/moderation.spec.ts` |
| AC-05 | P1 | PRV-04 | `complaint: src/domain/visibility.spec.ts`, `complaint: service/moderation/visibility.spec.ts` |
| AC-06 | P1 | - | `complaint: src/domain/moderation.spec.ts`, `complaint: service/moderation/input.spec.ts` |
| AC-07 | P1 | PRV-02 | `complaint: service/moderation/processing.spec.ts` |
| AC-08 | P1 | CMP-02 | `complaint: service/moderation/processing.spec.ts` |
| AC-09 | P1 | PRV-02 | `complaint: service/moderation/races-files.spec.ts` |
| AC-10 | P1 | PRV-04 | `complaint: service/moderation/changes.spec.ts` |
| AC-11 | P1 | PRV-06 | `complaint: src/domain/comment.spec.ts`, `complaint: src/domain/visibility.spec.ts`, `complaint: service/moderation/evidence.spec.ts` |
| AC-12 | P1 | - | `complaint: service/moderation/independence.spec.ts` |
| AC-13 | P1 | - | `complaint: src/domain/repeat.spec.ts`, `complaint: service/moderation/races-decisions.spec.ts` |
| AC-14 | P1 | LIF-10 | `complaint: service/moderation/log.spec.ts` |
| AC-15 | P1 | LIF-10 | `complaint: service/moderation/save-failure.spec.ts` |
| AC-16 | P1 | - | `complaint: service/moderation/links.spec.ts`. The real 10 minutes: 9d-1 |
| AC-17 | P1 | LIF-09, SLA-04, SLA-05 | `complaint: src/application/change-event.spec.ts`, `complaint: src/domain/transitions.spec.ts`, `complaint: service/moderation/reopen.spec.ts` |
| AC-18 | P1 | ROLE-02 | `complaint: service/moderation/reopen-input.spec.ts`, `tests/api/src/reopen-access.spec.ts` |
| AC-19 | P1 | LIF-09 | `complaint: src/domain/transitions.spec.ts`, `complaint: service/moderation/reopen-input.spec.ts` |
| AC-20 | P1 | LIF-09 | `complaint: service/moderation/reopen-input.spec.ts` |
| AC-21 | P1 | LIF-09 | `complaint: src/domain/transitions.spec.ts`, `complaint: service/moderation/reopen-window.spec.ts` |
| AC-22 | P1 | - | `complaint: src/domain/transitions.spec.ts`, `complaint: service/moderation/reopen-window.spec.ts` |
| AC-23 | P1 | LIF-09 | `complaint: service/moderation/reopen-units.spec.ts` |
| AC-24 | P1 | CMP-09 | `complaint: src/domain/repeat.spec.ts`, `complaint: service/moderation/reopen-repeats.spec.ts` |
| AC-25 | P1 | - | `complaint: service/moderation/reopen-repeats.spec.ts` |
| AC-26 | P1 | CMP-09 | `complaint: faults/reopen-faults.spec.ts` |
| AC-27 | P1 | PRV-07 | `complaint: faults/deletion-reopen.spec.ts`, `tests/api/src/complaint-deletion.spec.ts` |
| AC-28 | P2 | NFR-06 | `complaint: faults/reopen-outages.spec.ts` |
| AC-29 | P1 | LIF-05, LIF-09 | `complaint: service/moderation/reopen-close.spec.ts` |
| AC-30 | P1 | HIS-04, LIF-09 | `complaint: src/domain/closings.spec.ts`, `complaint: src/domain/visibility.spec.ts`, `complaint: service/moderation/rounds.spec.ts` |
| AC-31 | P1 | - | `complaint: src/application/file-links.spec.ts`, `complaint: service/moderation/rounds-links.spec.ts` |
| AC-32 | P1 | PRV-01 | `tests/api/src/moderation-public-answers.spec.ts` |
| AC-33 | P1 | LIF-09 | `tests/api/src/log-scan.spec.ts`, `tests/api/src/reopen-disclosure.spec.ts` |
| AC-34 | P1 | - | `complaint: src/domain/visibility.spec.ts`, `complaint: service/moderation/own-marks.spec.ts` |
| AC-35 | P1 | HIS-07 | `complaint: service/moderation/rejected-after-reopen.spec.ts`, `tests/api/src/reopen-disclosure.spec.ts` |
| AC-36 | P1 | HIS-07 | `complaint: service/moderation/followed.spec.ts` |
| AC-37 | P1 | HIS-07, PRV-01 | `packages/contracts/src/public-answers.spec.ts`, `complaint: service/moderation/followed.spec.ts`, `tests/api/src/followed-access.spec.ts` |
| AC-38 | P2 | CMP-06, PRV-07 | `complaint: service/moderation/followed.spec.ts`, `tests/api/src/followed-access.spec.ts` |
| AC-39 | P1 | PRT-03 | `complaint: src/domain/staff-access.spec.ts`, `complaint: service/moderation/card.spec.ts` |
| AC-40 | P1 | ROLE-02, LIF-10 | `tests/api/src/permissions/permissions.spec.ts` |
| AC-41 | P1 | DOC-05 | By hand on 2026-12-25: upgrade from 6a on a test copy. `pnpm env:start` itself was not used |
| AC-42 | P2 | - | `complaint: service/moderation/own.spec.ts` |
| AC-43 | P1 | ROLE-01, ROLE-02 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/complaints-pages.stories.tsx`, `apps/service-portal/src/moderation/waiting-list.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts` |
| AC-44 | P1 | PRV-04 | `apps/service-portal/src/moderation/decision-form.stories.tsx`, `apps/service-portal/src/moderation/decision.spec.ts` |
| AC-45 | P1 | - | `apps/service-portal/src/moderation/decision-form.stories.tsx`: `Processing`, `HidingEvidence` |
| AC-46 | P2 | - | `apps/service-portal/src/moderation/decision-form.stories.tsx`: `SomebodyWasFaster`, `WithoutAnswer`, `WithoutLinks` |
| AC-47 | P1 | HIS-04 | `apps/citizen-web/src/complaint-page.stories.tsx`, `packages/ui/src/complaints/public-notes.stories.tsx` |
| AC-48 | P1 | - | `apps/citizen-web/src/my-complaints.stories.tsx`, `apps/service-portal/src/access.spec.ts` |
| AC-49 | P1 | LIF-09 | `apps/citizen-web/src/reopening.stories.tsx`, `packages/ui/src/complaints/dates.spec.ts`, `tests/e2e/src/reopen-journey.spec.ts` |
| AC-50 | P1 | CMP-09 | `apps/citizen-web/src/complaint-wiring.stories.tsx`, `apps/citizen-web/src/reopen-draft.spec.ts`, `apps/citizen-web/src/reopening.stories.tsx` |
| AC-51 | P1 | HIS-04 | `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `packages/ui/src/complaints/dates.spec.ts`, `tests/e2e/src/reopen-journey.spec.ts` |
| AC-52 | P1 | - | `apps/citizen-web/src/complaint-page.stories.tsx`, `tests/e2e/src/followed-rejected.spec.ts` |
| AC-53 | P2 | HIS-05 | `apps/citizen-web/src/complaint-wiring.stories.tsx`, `packages/ui/src/objects/object-window.stories.tsx`, `tests/e2e/src/followed-rejected.spec.ts` |
| AC-54 | P2 | LIF-10 | `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/src/complaints/complaints.stories.tsx` |
| AC-55 | P2 | - | `packages/ui/src/complaints/story-list.spec.ts` |
| AC-56 | P2 | DOC-02, DOC-03, DOC-05 | `scripts/help.spec.mjs`; walked through on running screens in 9d-1 |
| AC-NFR-01 | P1 | NFR-04 | `tests/perf/complaint-moderation-reads.mjs`: p95 41 ms on 2026-12-25 |
| AC-NFR-02 | P1 | PRV-01, PRV-02 | `tests/api/src/log-scan.spec.ts`, `tests/api/src/moderation-disclosure.spec.ts` |
| AC-NFR-03 | P1 | NFR-03 | `apps/citizen-web/src/complaint-wiring.stories.tsx`, `apps/citizen-web/src/reopening.stories.tsx`, `apps/service-portal/src/complaints/complaint-map.stories.tsx` |
| AC-NFR-04 | P1 | NFR-03 | `packages/ui/src/complaints/dates.spec.ts`. A real screen reader: exception E-1 |
| AC-NFR-05 | P2 | NFR-02 | Stories at 360 and 1280 px; 200% as 640 px in 9d-1. Real zoom: exception E-2 |
| AC-NFR-06 | P2 | NFR-01 | `packages/i18n/src/complaint-texts.spec.ts` |

**Not done in 6b, by decision of the human on 2026-12-25:** independent testers, security and accessibility passes. The missed checks were done in 9d-1 (`reviews/checks.stage1-missed-checks.md`).
