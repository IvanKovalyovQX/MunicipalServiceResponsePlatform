# Test plan: stage1-missed-checks (slice 9d-1)

Code at `c2acb78`. By reading only: nothing was run. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `TESTING.md`, the test plans of 6b and 8b-2, existing tests.

The slice proves finished behaviour by passes on a running copy. No new automated test is planned except for a repair (sections 5 and 6). E2E budget: **0**.

## 1. Layer map

| AC-ID     | Behaviour                                   | Layer                                                               | Why this layer                                              | Test location (planned) | Acceptance check                     |
| --------- | ------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------- | ------------------------------------ |
| AC-01     | Moderation screens                          | acceptance-only                                                     | Never walked; stories exist                                 | tester-b B1             | `ui`                                 |
| AC-02     | Notes, own page, reopening, subscriber      | acceptance-only                                                     | Real screens and sessions                                   | tester-b B2             | `ui`                                 |
| AC-03     | Admin and resident screens, texts, charters | acceptance-only                                                     | As above                                                    | tester-b B1 to B3       | `ui`                                 |
| AC-04     | Help steps match the screens                | acceptance-only                                                     | Needs a reader                                              | tester-b B3             | `ui`                                 |
| AC-05     | Disclosure after real decisions             | acceptance-only                                                     | Rules are tested already; the running system is what is new | security                | `ui`                                 |
| AC-06     | Old links, cache headers                    | acceptance-only; `integration` only if D-09 is repaired (section 5) | Real 10 minutes and a real browser                          | security                | `ui`                                 |
| AC-07     | Reasons: access, adding, last one           | acceptance-only                                                     | Screen parts only                                           | tester-b B4             | `ui`                                 |
| AC-08     | Reasons: states, open forms, email          | acceptance-only                                                     | Screen parts only                                           | tester-b B4             | `ui`                                 |
| AC-09     | The record is complete                      | acceptance-only                                                     | A property of a document                                    | orchestrator            | `automated` (script over the record) |
| AC-NFR-01 | Keyboard walk, 6b                           | acceptance-only                                                     | One unbroken walk                                           | accessibility X1        | `ui`                                 |
| AC-NFR-02 | Zoom, axe, announcements, 6b                | acceptance-only                                                     | Running screens                                             | accessibility X2        | `ui`                                 |
| AC-NFR-03 | Reasons page                                | acceptance-only                                                     | Running page                                                | accessibility X3        | `ui`                                 |

## 2. Every single check, once

Passes: **B** = tester-b (may use the control tools), **S** = security, **X** = accessibility, **O** = orchestrator. Parts of a pass run one after another. All checks are `ui` except AC-09. "Cover" is partial and never a result. Short paths: `CS` = `services/complaint-service`, `I` = `CS/test/integration/service/moderation`, `SP` = `apps/service-portal/src`, `CW` = `apps/citizen-web/src`, `AP` = `apps/admin-panel/src`, `UI` = `packages/ui/src`, `API` = `tests/api/src`.

| Check                                   | Part                        | Existing automated cover (partial)                                                                              | Data                                                                                               |
| --------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 6b AC-43                                | B1                          | `SP/moderation/waiting-list.stories`, `access.spec`; `I/list`                                                   | Staff of city A, PA-B with an empty queue; waiting 3 h and 72 h, one file processing               |
| 6b AC-44                                | B1                          | `SP/moderation/decision-form.stories` (NothingChosen, ShowEverything)                                           | W with f1, f2                                                                                      |
| 6b AC-45                                | B1                          | same file (Processing, HidingEvidence); `I/processing`, `I/evidence`                                            | Closed with e1, one resident photo held `PROCESSING` (SQL in `media`)                              |
| 6b AC-46                                | B1                          | same file (SomebodyWasFaster, WithoutAnswer, WithoutLinks, AfterSigningInAgain); `I/races-decisions`            | PA-A2; fault proxy; stop of `media-service`                                                        |
| 6b AC-47                                | B2                          | `UI/complaints/public-notes.stories`; `I/visibility`                                                            | O1 with the five states of 6b AC-05, one waiting, some and all evidence hidden                     |
| 6b AC-48                                | B2                          | `CW/my-complaints.stories` (HiddenParts); `I/own-marks`                                                         | R1: hidden text, f1, e1; then rejected                                                             |
| 6b AC-49                                | B2                          | `tests/e2e/src/reopen-journey`; `CW/reopening.stories`; `I/reopen-window`                                       | Closed at test clock `2027-05-03T08:15:42Z`, a second one past its end; 360 px, `America/New_York` |
| 6b AC-50                                | B2                          | `CW/reopening.stories`; `CW/reopen-draft.spec`; `CS/test/integration/faults` (reopen-faults, reopen-outages)    | Fault proxy; stop of `catalog-service`; test clock; ended session                                  |
| 6b AC-51                                | B2                          | `reopen-journey`; `CW/complaint-page.stories` (EarlierEvidence); `I/rounds`                                     | Two earlier closings, one with hidden evidence                                                     |
| 6b AC-52                                | B2                          | `tests/e2e/src/followed-rejected`; `I/followed`; `API/followed-access`                                          | R2 follows, rejected `DUPLICATE`, comment `MARKER-7777`; R3                                        |
| 6b AC-53                                | B2, destructive steps last  | `followed-rejected`; `UI/objects` stories; `CW/complaint-wiring.stories` (OwnInHistory, AnotherResident)        | O1 with R1 and R2; O1 hidden, city off, account deletion                                           |
| 6b AC-54                                | B2                          | `SP/complaints/complaint-card.stories`, `complaints.stories` (Reopened)                                         | Reopened, then decided                                                                             |
| 6b AC-NFR-06                            | B2 end (notes kept from B1) | Story runner (language); `packages/i18n/src/complaint-texts.spec`                                               | Screens of B1 and B2 in `uk` and `en`                                                              |
| S-EXPLORE                               | B3                          | none                                                                                                            | 6b charters 1 and 2, 8b-2 charter 4 (80-character names, 360 px)                                   |
| 6b AC-56 `complaints-portal-admin` `uk` | B3                          | `scripts/help.spec.mjs` (file content, not the screens)                                                         | PA-A, waiting and closed complaints                                                                |
| 6b AC-56 `complaints-portal-admin` `en` | B3                          | same                                                                                                            | same                                                                                               |
| 6b AC-56 `complaints-executor` `uk`     | B3                          | same                                                                                                            | EX1, a reopened complaint of the unit                                                              |
| 6b AC-56 `complaints-executor` `en`     | B3                          | same                                                                                                            | same                                                                                               |
| 6b AC-56 `complaints-view` `uk`         | B3                          | same                                                                                                            | CO-A, the same complaint                                                                           |
| 6b AC-56 `complaints-view` `en`         | B3                          | same                                                                                                            | same                                                                                               |
| 8b-2 AC-01                              | B4                          | `API/permissions`; `AP/reasons.stories` (NoAccess, AfterSignIn)                                                 | PL, PA-A, CTRL-A, EX-W                                                                             |
| 8b-2 AC-02                              | B4                          | `AP/reasons.stories` (Shown, Links, UnknownCity, Failed)                                                        | "Duplicate" disabled; stop of `catalog-service`                                                    |
| 8b-2 AC-03                              | B4                          | `API/admin-reasons` (A03)                                                                                       | R1 `uk`, R2 `en`; visible followed `OPEN` complaint; email stub                                    |
| 8b-2 AC-04                              | B4                          | stories (FieldErrors, UsedNames, ExactLimits); `catalog-service` integration `admin-reason-change`              | City B; names of the criterion                                                                     |
| 8b-2 AC-05 open form                    | B4                          | `API/admin-reasons` (A05)                                                                                       | Staff form open on C2                                                                              |
| 8b-2 AC-05 email                        | B4                          | `notification-service` template specs                                                                           | `notification-service` stopped, C1 and C2, email stub                                              |
| 8b-2 AC-06 open form                    | B4                          | `SP/complaints/action-form.spec` (`reasonGone`); `API/admin-reasons` (A06)                                      | Form with "Spam" and a typed comment; C0 rejected with "Spam"                                      |
| 8b-2 AC-07                              | B4                          | integration `admin-reason-change`, `-races`; stories (LastEnabled, Enabled)                                     | Fresh seed; control tool writes `rejection_reason` for the all-disabled state                      |
| 8b-2 AC-08                              | B4                          | stories (ReadAgainUnderDialog, ChangedMeanwhile, MessageGoesOnNextAttempt); integration races                   | Two PL profiles; stop of `catalog-service`                                                         |
| S-MARKUP                                | S1                          | none for the reopening reason                                                                                   | s4 last reason `<b>MARKER-9003</b><img src=x>`                                                     |
| S-ROLES                                 | S1                          | `API/moderation-public-answers`, `moderation-disclosure`, `reopen-disclosure`, `followed-access`, `permissions` | s1 to s5; ten viewers; one row with a 10 x 5 table attached                                        |
| 6b AC-16 old link                       | S1                          | `I/links`; `media-service` `links.spec` (shifted clock, not real time)                                          | f1 link of a guest, then hidden                                                                    |
| 6b AC-35 old link                       | S1                          | `I/rejected-after-reopen`; `media-service` `links.spec`                                                         | e1 link, followed, reopened, rejected                                                              |
| S-CACHE                                 | S1                          | `api-gateway` `app.spec` (`no-store` on answers only)                                                           | Photo, preview, video links; same browser context kept open                                        |
| S-TAB                                   | S2                          | `CW/complaint-wiring.stories`; `SP/complaints/complaint-drafts.stories` (AnotherPerson); `CW/reopen-draft.spec` | R1 then R2, also with two tabs; PA-A then EX1; `MARKER-9002`, `-5151`                              |
| 6b AC-NFR-03 waiting list               | X1                          | story `play` focus checks                                                                                       | Data of B1 and B2, made fresh                                                                      |
| 6b AC-NFR-03 decision form              | X1                          | same                                                                                                            | same, with PA-A2 for a refusal                                                                     |
| 6b AC-NFR-03 staff card                 | X1                          | same                                                                                                            | a reopened complaint                                                                               |
| 6b AC-NFR-03 own page                   | X1                          | same                                                                                                            | R1 with a closed complaint                                                                         |
| 6b AC-NFR-03 reopening form             | X1                          | same                                                                                                            | same, and one past its window                                                                      |
| 6b AC-NFR-03 public page                | X1                          | same                                                                                                            | closed with earlier evidence                                                                       |
| 6b AC-NFR-03 subscriber view            | X1                          | same                                                                                                            | rejected and followed                                                                              |
| 6b AC-NFR-03 history window             | X1                          | `tests/e2e/src/keyboard-object`                                                                                 | O1                                                                                                 |
| 6b AC-NFR-05 zoom, axe, announcements   | X2                          | story runner (axe, overflow)                                                                                    | States of 6b spec 4.9; 1000-character reason and comment                                           |
| 8b-2 AC-NFR-01 with axe                 | X3                          | `AP/reasons.stories` (KeyboardOnly, LongNames, FocusWhenButtonGone)                                             | Fresh seed, 80-character name, second PL profile                                                   |
| **AC-09**                               | O                           | none                                                                                                            | Pass reports; `automated`: script checks rows, one result each, evidence without secrets           |

45 checks: B 29, S 6, X 10. AC-09 adds the `exception` row for 6b AC-41 and the note that 6b AC-NFR-04 is open. Acceptance check: `ui` 45, `automated` 1 (AC-09).

## 3. Too much for one pass

| Pass   | Parts, in order                                                                                   | Reset between                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| B (29) | B1 moderation (4) → B2 resident and staff screens (9) → B3 charters and help (7) → B4 reasons (9) | B1 before B2, because B2 moves the clock to 2027. Fresh seed before B4, and before 8b-2 AC-07 |
| S (6)  | S1 data, links, roles, markup, old links → S2 second person                                       | None; S2 in other browser contexts                                                            |
| X (10) | X1 keyboard → X2 zoom, axe, announcements → X3 reasons                                            | Fresh seed before X3                                                                          |

Each part is a separate agent run with its own brief; it writes its results before the next starts. A part that is not finished leaves its checks with no result. Zoom: real 200% browser zoom; if impossible, 640 CSS px with device scale 2, named in the record.

## 4. Order of the round

1. Orchestrator builds the control tools outside the product tree (never committed), keeps the computer awake (`caffeinate`, stopped by its process id), checks that nothing under "Not beside it" runs.
2. Copy 1: preflight, then B1 → B2 → B3. Copy 2 (started after copy 1): preflight, then S.
3. S stops copy 2. Copy 3 (fresh, preflight) for X; copy 1 is reset for B4. Never more than two, never S on a shared one.
4. Orchestrator writes the record. No repair is edited while any part runs.
5. Recheck: copies restarted on the fixed code, repaired points only.

**The real 10 minutes (S1).** Upload the AC-06 files first. Do the roles and markup checks. Then make the links, open each in the browser, hide and reject, note host time and storage `Date`. During the wait finish roles or start S2 in other contexts. After 10 min 30 s fetch each link afresh (refused), then open it again in the first context: typed address, and Back/history. Positive control: before the limit the second opening works. No request interception (`page.route`) and no "Disable cache" in that context: both bypass the cache.

**A pass of S-CACHE by a typed address proves little.** With `Last-Modified` and no `Cache-Control` a browser normally treats a file as fresh for only about 10% of its age, so a file uploaded minutes earlier is asked for again and refused, while an older one is shown from the cache. Back/history can show the stored copy at any age. Record the headers and both ways of opening; if possible let the files be 2 hours old before the link is loaded.

**Not beside it:** `pnpm dev`, `test:integration`, `test:api`, `test:e2e`, `test:storybook`, `test:speed`, another copy set, `pnpm env:start`.

**Preflight of a copy** (all pass, or no tester starts):

- [ ] Own database, broker, Redis, bucket and SMTP addresses, each set explicitly; start refused if one equals development; live connections confirm it.
- [ ] Ports free; own marker in every name; PostgreSQL connections counted.
- [ ] Every account signs in (staff with 2FA), one browser context per person; raised sign-in limits recorded.
- [ ] Test clock reads, moves and resets; no active session is lost by it.
- [ ] A submitted complaint reaches `READY` files, and its email arrives in the copy's own stub and nowhere else.
- [ ] One service stops and starts again; the fault proxy loses one answer; reset to a fresh seed works.
- [ ] Commit recorded.

After a sleep: check ports and processes, repeat the case, restart the link timer. A 500 with PostgreSQL error 53300 is an environment fault: record and repeat. Remove only what this run created.

## 5. S-CACHE: the failing test (only if D-09 is approved)

Layer `integration`, in `services/media-service/test/integration/links.spec.ts`, real MinIO. Title: `stage1-missed-checks AC-06 D-09 PRV-06: storage tells a browser not to keep a file`.

| Object                                               | How made                           | Proves                           |
| ---------------------------------------------------- | ---------------------------------- | -------------------------------- |
| Stored before the repair                             | `h.seed` (writes with no header)   | Files already stored are covered |
| Photo file, photo preview, video file, video preview | `service.process`, `service.links` | Every kind                       |
| Uploader's own preview                               | `service.get`                      | The second caller of `link`      |

For each: `fetch` gives 200 (positive control) and `cache-control: no-store`. Today the header is absent, so the test fails.

Expected repair: `ResponseCacheControl: 'no-store'` in `link` of `s3-storage.ts`. It is signed into every new link, so old objects need no rewriting. A header set in `store` alone leaves stored files uncovered, and the first row fails. Not tried: that the storage honours it is what the test proves. No API or browser test is added. It is a file-link repair: independent review, and S rechecks AC-06 with another real 10 minutes.

## 6. Tests of other repairs

Each repair has a test that fails without it: run it before the fix, keep the failure output for the record. Lowest layer that can prove it: rule → unit; saved state, lock, storage → integration; request or response shape → contract; identity, permission or cross-service effect → api; screen state, focus, text → Storybook. A new browser journey only if none of these can show the failure; that goes to the human first. Never weaken or skip an existing assertion.

After a repair run `pnpm lint`, `pnpm typecheck` and, one suite at a time:

| Repaired in            | Suites                                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `service-portal`       | its `test:unit`, `test:contract`; `pnpm test:storybook`; e2e `reopen-journey`, `resolve-complaint`                     |
| `citizen-web`          | its `test:unit`, `test:contract`; `pnpm test:storybook`; e2e `reopen-journey`, `followed-rejected`, `submit-complaint` |
| `admin-panel`          | its `test:unit`, `test:contract`; `pnpm test:storybook`; e2e `admin-categories`                                        |
| `complaint-service`    | unit; integration (`service`, then `faults`, alone); contract; `test:api`                                              |
| `catalog-service`      | unit; integration; contract; `test:api` (with `catalog-sync`)                                                          |
| `media-service`        | unit; integration (serial); contract; `test:api`; e2e `submit-complaint`, `reopen-journey`                             |
| `notification-service` | unit; integration; contract; API `complaint-emails`                                                                    |

One service or application: `pnpm --filter <name> <script>`.

**Wider regression** (`lint`, `typecheck`, unit, contract, integration, API, Storybook, e2e, `build`, in this order): for a repair in visibility, access, session or file-link code; in a gateway route or a query; in `packages/*` (human first, OI-03); or when the affected run passes but cannot reach the changed path. Once more at hand-off if any repair was made and the last full run is older than the last fix.

## 7. Test data and environment

Disposable copies only (`spec.md` 4.2): cities A and B, `SEED_SECOND_CITY=true`; PL, PA-A, PA-A2, PA-B, CO-A, CTRL-A, EX1, EX3, EX-W, R1 to R3; invented addresses and texts with `MARKER-4471`, `-5150`, `-5151`, `-7777`, `-9001`, `-9002`, `-9003`; photos and a video. Credentials from named test variables, in no report. Links are written without their query string. Decisions are made through the routes. SQL only as the test conditions allow; a refusal by the guard is reported as not covered. No shared environment, no `.env`.

## 8. What stays unproven

- Real screen reader and real phone (9e); Firefox and WebKit, stories in both languages (9d-2); upgrade from 6a (exception).
- Copies a browser cached before the repair, screenshots and saved files; other storage products; a container clock that lags.
- A poor network, several instances; pages loaded before an upgrade.
- 6b charter 3 (tired admin), wording judged by a native reader, and the other 8b-2 charters.
- Criteria not repeated here (6b AC-01 to AC-42 by API, speed, log scan, going back, 8b-2 AC-09 and AC-10) rest on their earlier runs.
- Exploring and hand walks cover the states listed, once, in Chromium.

## 9. Points raised while planning, all settled

P-1 to P-3 and P-5: spec and criteria corrected. P-4: S-CACHE is judged by the header and by both ways of opening; D-09 is decided by the human at Gate 2. P-6: no log scan, later complete runs covered it. P-7: two tabs are now part of S-TAB; "hidden, then shown again" is in charter 1; a former subscriber is seen in 6b AC-52 after unsubscribing.
