# Specification: stage1-close (slice 9f)

**Goal.** The look of the main pages is protected by snapshots, and one page shows for each release rule of `TESTING.md` 9 that it is met or has an exception decided by the human. Then stage 1 is closed.

Tests and records only. No product code, text, service, contract or migration changes. Analysis: `ba-business.stage1-check.md`, `ba-technical.stage1-check.md`, decisions D-11 to D-13 of `reconcile.stage1-check.md`; not repeated.

## 1. Snapshots

- `pnpm test:look` compares, `pnpm test:look --update` makes new pictures. It uses the built Storybook and the Playwright that the repository already has. No new dependency.
- 40 stories (section 4), each after its `play`, at 360 and 1280 px, in `uk` and `en`: 160 pictures of the whole page, committed.
- Animations are off, the clock of the stories stays as they set it. The map is already a static background in the stories.
- **Tolerance:** a difference that cannot be seen is allowed (`Admin/Routes` `Links` differs by 1 step of 255 from run to run); a colour, size or text that a person can see is not.
- **Only this kind of computer.** Fonts differ between systems, so the pictures count on macOS. On another system the command says `NOT RUN` and does not end with success. There is no CI (decision of the human).
- A missing, extra or renamed story fails the run.

## 2. The release page

`docs/specs/stage1-close/release.md`: each rule of `TESTING.md` 9, met or excepted, with evidence; every stage 1 requirement with its slice, test and traceability file; the exceptions of section 3; a list "before the first real resident". It also gives 6b (`stage1-moderation`) the traceability it never had, from its accepted record.

One full run from a clean clone (install, lint, types, build, unit, contract, API, Storybook, snapshots) gives the results. Speed is measured again, because the map page of the residents changed after the last run. Integration, rollback and restore are not run again: `services`, `tools`, `packages/contracts` and `packages/service-kit` have not changed since `bc5cff7`, and their last results are cited with date and commit.

## 3. Exceptions to be decided by the human

| ID | Not met or not done | Proposed latest date |
|---|---|---|
| E-1 | Screen reader tried by a person (D1 to D5); `TESTING.md` 5 and 7 ask for it before a release | first real resident |
| E-2 | Admin panel (L5 to L7) and zoom of 200% (B6) in Safari by a person | first real resident |
| E-3 | Firefox: taking and resolving a complaint, evidence as a guest (C3, C4) | first real resident |
| E-4 | Turned HEIC photo and HDR video of a real phone (E1 to E4) | first real resident |
| E-5 | Ukrainian texts and emails read by a person (G1, G2) | first real resident |
| E-6 | A real iPhone (agreed on 2026-12-28) | first real resident |
| E-7 | No CI, Pact Broker, `can-i-deploy`, nightly run or requirement report; everything is run locally | launch |
| E-8 | WebKit journeys on the pages of 10c-3, 10c-4, 10d-1 and 10d-2 (last run: 10c-2). See Q-1 | Q-1 |

## 4. Pictures

| Part | Stories |
|---|---|
| Residents (14) | `citizen-map-screen--one-city`, `citizen-map-screen--district-objects`, `citizen-map-screen--loading-failed`, `citizen-sign-in--with-google`, `citizen-registration--register`, `citizen-registration--check-email`, `citizen-account--account`, `citizen-my-complaints--list`, `citizen-map-window--on-computer`, `citizen-complaint-page--guest`, `citizen-complaint-page--resolved`, `citizen-my-complaints--rejected`, `citizen-reopening--available`, `citizen-report--filled-on-phone` |
| Staff portal (15) | `portal-sign-in--sign-in`, `portal-sign-in--setup`, `portal-sign-in--recovery-codes`, `portal-request-access--empty`, `portal-complaints--sixty-entries`, `portal-complaints--filters-open`, `portal-complaints--empty`, `portal-complaint-card--everything`, `portal-complaint-card--rejected`, `portal-complaint-closing--close`, `portal-moderation-list--waiting`, `portal-moderation-decision--nothing-chosen`, `portal-requests--list`, `portal-staff--list`, `portal-pages-in-the-frame--profile` |
| Admin panel (9) | `admin-sign-in--password`, `admin-cities--several`, `admin-categories--list`, `admin-categories--deleted`, `admin-departments--list`, `admin-rejection-reasons--shown`, `admin-routes--list`, `admin-settings--shown`, `admin-help--help-article` |
| Help (2) | `help--list-executor`, `help--staff-access` |

## 5. Open question

| ID | Question | Recommended |
|---|---|---|
| Q-1 | `TESTING.md` 7 asks for `pnpm test:webkit` before a release. The standing decision of 2026-12-30 leaves browser journeys out | Run it once for this release: four slices were never tried in a whole browser journey, and `admin-categories.spec.ts` was adapted without a run. Otherwise E-8 stays an exception |

## 6. As built

- Q-1: yes. The WebKit journeys passed, so E-8 is gone. E-9 (API-16) is new and was approved at the acceptance.
- `tests/look` is a package of its own. The clock of the pages stands at 2026-12-30 12:00 UTC, because some pages say how long something has waited. The tolerance is about two colour steps of 255. Pixels that the comparison takes for smoothed edges are not counted. An error while a story plays fails the run.
- Two stories of section 4 were replaced while building: the page after sending was empty, and the object window was missing.
