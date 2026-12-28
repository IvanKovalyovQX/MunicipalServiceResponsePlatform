# Technical analysis: stage1-missed-checks (slice 9d)

Date: 2026-12-28, code at `c2acb78`. By reading only: no container, service, browser or test was started, `.env` was not read, nothing was downloaded. "[estimate]" and "to be probed" mark what was not proved.

## 1. Inputs reviewed

- Row 9d and rules of `docs/app-core/SLICES.md`; `TESTING.md` 5, 7, 9; `REQUIREMENTS.md` 11; `docs/PROJECT-SPECIFICATION.md` (searched, not read in full).
- `tests/e2e` (all files), `tests/api/stack`, `packages/ui/.storybook`, all 44 story files (by script, samples read), `packages/i18n/src/index.ts`, `.github/workflows/ci.yml`.
- Installed sources: `@storybook/test-runner` 0.26.1, Storybook 10.6.11, Playwright 1.66.1, and the local browser folder.
- `docs/specs/stage1-moderation`, `docs/specs/stage1-admin-reasons`, their human reviews and backlogs, pipeline logs of earlier slices.
- **Not read:** `reviews/reconcile.stage1-check.md`. The guard refuses reconciliation files to this agent. D-9 is taken from the task and from `SLICES.md:81`.

## 2. Summary

1. **The premise "stories are used only in Ukrainian" is probably wrong, and nearly reversed.** By the code, about 397 of 435 `play` functions already run in English and only 38 in Ukrainian. The missing half is the **default** language (F-1).
2. **Firefox and WebKit are installed** in the revisions this Playwright needs. No download.
3. **WebKit is the uncertain part.** Whether it keeps `Secure` cookies on `http://localhost` decides if 11 of the 17 journeys can run there at all (F-2). Probe this first.
4. The skipped passes need no product code, but are the largest part of the work. 6b alone has 62 criteria.
5. It fits one slice if the passes are criteria of the kind "was run, nothing blocking is open", and if repairs are bounded. If WebKit needs HTTPS, split.

## 3. Requirement to implementation map

| Requirement | Exists | Missing | Status |
|---|---|---|---|
| NFR-01, stories in both languages | After each `play`, every story is checked in `uk` and `en` for foreign text (`test-runner.ts:44-58`) | A chosen language **during** `play` | PARTIAL |
| NFR-02, 360 px | Overflow and clipping at 360 and 1280 px, both languages (`test-runner.ts:60-74`); two journeys on a 360 px phone (`resolve-complaint.spec.ts:17`, `reopen-journey.spec.ts:20`) | Other browsers; 200% zoom (6b AC-NFR-05) | PARTIAL |
| NFR-03, WCAG 2.2 AA | axe A and AA on 609 stories, 2 widths x 2 languages (`test-runner.ts:75`) | Keyboard walk of 6b, narrow pass of 8b-2 | PARTIAL |
| Main journeys in Firefox and WebKit | 17 tests and one setup, Chromium only (`playwright.config.ts:20-24`) | Two projects, adapted helpers | NOT IMPLEMENTED |
| Skipped checks of 6b | `human-review.stage1-moderation.md:28-38` lists them | Two testers, security, accessibility | NOT RUN |
| Skipped checks of 8b-2 | `human-review.stage1-admin-reasons.md` | Two testers, narrow accessibility | NOT RUN |

## 4. Answers

### 4.1 Firefox and WebKit

**Installed.** Playwright 1.66.1 asks for Firefox 1589 (162.0.1) and WebKit 2413 (27.2). Both folders exist in `~/Library/Caches/ms-playwright` with `INSTALLATION_COMPLETE`. That proves presence, not that they start.

**The configuration needs** two more projects with `devices['Desktop Firefox']` and `devices['Desktop Safari']`, each depending on `setup`. `newBrowser` passes only its own options, but Playwright adds those of the project, so it needs no change. CI installs only Chromium (`ci.yml`, job `e2e`) and `README.md` names only Chromium.

**What probably breaks:**

| Topic | Firefox | WebKit | Affected |
|---|---|---|---|
| `__Host-` cookies with `Secure` on http | Expected to work on localhost | **Unknown, to be probed.** WebKit has refused these on `http://localhost` in the past | 11 tests that sign in through the page |
| Tab key | To be probed on macOS | **Likely fails:** Safari by default skips links on Tab | 3 tests of `keyboard-object.spec.ts`; `tabTo` (`:11`) presses only `Tab` |
| Map (WebGL 2) | Playwright allows software WebGL (`playwright.cfg:135`); slower | Expected to work | 4 tests of `map-object`, 1 of `resolve-complaint` |
| Colour of the selection, tolerance below 6 per channel (`canvas.ts:32`) | Probably fine | Colour profile may shift it | The same 5 |
| Pixel density | 1 | **2:** see F-4 | The same 5 |
| Phone emulation (`isMobile`) | Accepted by this version, effect unproved | Supported | 2 tests |
| File upload | `setInputFiles` with buffers, no risk seen | Same | 3 files |
| Video | Only the JPEG preview is decoded, never the film (`resolve-complaint.spec.ts:97-99`) | Same | No failure expected, but **playback is not proved in any browser** |
| Clipboard | One button (`copy-text.tsx:17`) with a "failed" state; no journey presses it | Same | None |
| Downloads | The applications have none | Same | None |

**Duration.** The only recorded figure is 24 s for 11 journeys plus preparation (`stage1-media/test-plan.md:224`). For 17, expect 1 to 3 minutes per browser [estimate].

### 4.2 Stories in English

**How the language is chosen.** `preview.tsx` starts with `locale: 'uk'`. After every story the runner switches to `uk`, then `en`, and stops there (`test-runner.ts:5`, `:44`). It never switches back. The runner opens one page per story file and only sends `setCurrentStory` for the next story; Storybook keeps the globals then (`preview/runtime.js`, `onSetCurrentStory`, `renderSelection`). So the first story of a file plays in `uk` and the rest in `en`.

**Numbers:** 44 files, 609 stories, 435 with `play`; the first story has a `play` in 38 files.

**Dependence on Ukrainian text: none found that would fail in English.**
- 43 `play` functions contain Cyrillic. They accept both languages by pattern (`/Спам|Spam/`), choose by language, or type Cyrillic as data.
- 11 of them are in `object-search.stories.tsx`, where Cyrillic is only the search query.
- The rest take their texts from the current language through `texts(globals)` or `t`.

This fits F-1: tests that were never run in English would hardly all be written for both languages.

**Smallest way:**
1. Set the language before each story in `preVisit`, from one variable, instead of inheriting it. The page starts with `<html lang="en">`, so waiting for `lang` before the first story would mislead or hang.
2. Build Storybook once and run the runner twice in `run-tests.mjs`: `uk` with all checks, `en` with `play` only, because the checks after `play` already cover both languages.

About 20 to 40 lines in two files, and no story file by plan. Stories that fail in `uk` come on top; their number is unknown.

**Cost.** No duration of a story run is recorded. The second run skips the four axe checks per story, so it should cost clearly less than the first [estimate]. Measure both.

**Where.** In the default command. Beside it, one language would again go unnoticed. The CI job has a 15-minute limit; if the measured time comes near it, use two jobs.

### 4.3 The skipped passes

| Pass | Origin | Needs | Already covered automatically |
|---|---|---|---|
| Tester A, 6b (service, AC-01 to AC-42) | `stage1-moderation/test-plan.md:306` | Script for W and C, damaged file, scanner stop, test clock, fault proxy, queue reader | Most of it, by integration and API tests |
| Tester B, 6b (screens, AC-43 to AC-56) | `:307` | Complaints 3 and 72 hours old, one reopened twice, one rejected and followed; both languages; phone emulation | Stories, E2E-8, E2E-9 |
| Security, 6b | `risk.md` 3.1 | State x viewer x route, markers in every text, a second city | Permission matrix, `moderation-disclosure`, `moderation-public-answers`, `gateway-bypass`, `log-scan` |
| Accessibility, 6b | `risk.md` 3.3 | All moderation and reopening screens; full keyboard walk; 200% zoom | axe, single focus checks in stories |
| Tester A and B, 8b-2 | `stage1-admin-reasons/test-plan.md` 7 | Panel, two admins, resettable catalog, email stub | API, integration, 33 stories |
| Accessibility, 8b-2, narrow | `risk.md` 4 | Reasons page, its dialogs, the link | axe, keyboard stories |

- **Accounts:** EX1 to EX3, CO-A, PA-A, PA-A2, PA-B, PL with 2FA; residents R1 to R3. For 8b-2 also a second platform admin session.
- **Not needed again:** security for 8b-2 (its `risk.md` 4 says no). Speed of the waiting list is measured in 9c (`SPEED.md:74-75`).
- **Belongs to 9e:** a real screen reader (6b AC-NFR-04), a real phone.
- **Test system:** earlier slices made disposable copies with their own databases, broker space, buckets, ports and a control page, one per tester. The repository has no command for that; the tools were made per slice outside it. Building the control page again is hidden work.
- **Two copies are enough** if both scopes share them, one wave after the other.

### 4.4 What must not run together

| Together | Why |
|---|---|
| `test:e2e` and `test:api` | Same databases, ports 4000 to 4099, buckets; each empties them (`prepare.ts`) |
| `test:e2e` and `pnpm dev` | One development server per application (`README.md:60`) |
| `test:e2e` or stories, and tester copies | Load causes false failures; three story runs at once timed out (backlog B-5 of 6b) |
| More than two copies | PostgreSQL has 100 connections; the services of one system can open 105 (`SLICES.md:91`) |
| `test:speed` and anything | Refuses or gives wrong times |

The copies' services run on the computer and share the containers, so connections bind earlier than the 7.75 GiB of Docker.

### 4.5 Size

| Part | Files | Lines [estimate] | Criteria |
|---|---|---|---|
| Stories | `test-runner.ts`, `run-tests.mjs`, `TESTING.md` | 20 to 40 | 2 |
| Browsers | `playwright.config.ts`, `canvas.ts`, `keyboard-object.spec.ts`, `package.json` (root and e2e), `ci.yml`, `README.md` | 40 to 90 | 3 |
| Passes | Reports only | 0 | 4 or 5 |
| Repairs | Unknown, up to three applications and `complaint-service`, `catalog-service` | Open | 1 (limit rule) |

About 10 or 11 criteria, so **one slice**, on two conditions: repairs beyond a small limit become separate Fast fixes, and WebKit needs no HTTPS. With HTTPS (certificate, addresses of the applications, allowed origins, Google callback, file storage because of mixed content) add roughly 100 to 200 lines and split.

**Order inside the slice:** browsers and stories first, then the passes, so that testers see repaired screens.

## 5. Findings

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| F-1 | **HIGH** | `play` runs mostly in English, not Ukrainian. The row "stories used in English" would add what exists and leave the default language unproved. By reading, not by a run: print the language in `preVisit` once to settle it. It also corrects `ba-technical.stage1-check.md:226`, which says "only in `uk`" | `test-runner.ts:5,44`; test runner `setCurrentStory`; Storybook `runtime.js` |
| F-2 | **HIGH** | WebKit may drop the session cookies on http. All four cookies have `__Host-` and `Secure`. Weakening them for a test is not allowed: it changes authentication | `packages/service-kit/src/cookies.ts:3-6,19`; `tests/api/stack/env.ts` (`url` is http) |
| F-3 | MEDIUM | The keyboard journeys probably fail in WebKit because of a Safari setting, not a defect. A changed key for WebKit must be explicit and recorded, not a skipped test | `keyboard-object.spec.ts:11` |
| F-4 | MEDIUM | At density 2 the measured width doubles while the limits stay in page pixels. "More than 80% of the map" would pass at 40%: a silently weaker check. Set density 1 or divide | `canvas.ts:15,38`; `map-object.spec.ts:73`; Playwright "Desktop Safari", `deviceScaleFactor: 2` |
| F-5 | MEDIUM | Browsers in one run share one stack. If the category journey fails midway, City B keeps a sixth category and the next browser fails at "5". The complaint journeys reuse the same buildings, so later browsers also see the list of similar complaints | `admin-categories.spec.ts:27`; `submit-complaint.spec.ts:33` |
| F-6 | MEDIUM | The journeys use the Vite development server, not the release build. A pass does not prove that the built files work in Safari or Firefox | `tests/api/stack/services.ts:16` |
| F-7 | MEDIUM | The locked criteria of 6b are from 2026-12-25. Since then 7b changed the domain rules (`transitions.ts`) and `waiting-list.tsx` changed. A difference may be a later decision, not a defect. AC-41 (upgrade from 6a) was done and is not repeatable in a useful way | `git diff 475f306 HEAD` |
| F-8 | LOW | Rule 2 of `SLICES.md` closes 6b and 8b-2. D-9 allows the checks, but does not say who may repair what they find | `SLICES.md`, rules 2 and 3, line 81 |

## 6. Drift between documents and code

| Document | Code | Trust |
|---|---|---|
| `ARCHITECTURE.md:113` "three browser journeys"; the config comment says ten | 17 tests in 8 files | Code. Correct both here |
| `TESTING.md:14` browser tests "not part of the required set" | A CI job and every regression run them | Code. Needs a line on which browsers run when |
| `TESTING.md` 5 does not name the language of `play` | Depends on the order of stories | Neither. State it after F-1 |
| `TESTING.md` 7 describes CI | No remote exists; CI never ran | Code. Known, "before launch" list |
| `PROJECT-SPECIFICATION.md` | No contradiction found in this area; it does not name supported browsers | Add after acceptance |

No invariant is touched as long as cookies, permissions and the domain stay as they are. No contract, schema or event changes.

## 7. Regression risks

1. Setting `uk` for `play` may turn stories red. Find the cause; do not loosen assertions.
2. Three browsers in the default `test:e2e` triple the time of every regression, and a flaky map check would block unrelated slices.
3. New waits or retries added for Firefox's slow map would also weaken Chromium. `retries` stays 0 locally.
4. A shared helper changed for WebKit (`canvas.ts`, `tabTo`) also changes the Chromium checks. Prove that they can still fail.
5. Repairs in shared components (`packages/ui`) reach all three applications and need the full story run.

## 8. Questions for the human

| No. | Question | Recommended | Consequence |
|---|---|---|---|
| Q-1 | If F-1 is confirmed, may the row read "stories used in both languages"? | **Yes** | Otherwise the slice proves English twice and the default language stays open |
| Q-2 | If WebKit refuses the cookies on http, what then? | **Run the 6 guest tests in WebKit (3 keyboard, 3 map), leave signed-in Safari to the person in 9e, and record the exception** | HTTPS for the test system would mean splitting the slice. Weaker cookies are not an option |
| Q-3 | How much of 6b do the testers repeat? | **The screens (AC-43 to AC-56), the charters and the security pass in full; of AC-01 to AC-42 only P1 criteria a person can see** | All 62 criteria take much longer and mostly repeat automated tests |
| Q-4 | What happens to defects found in closed steps? | **Blockers and majors are repaired here if small; larger ones become a Fast fix of their own; minors go to the backlog** | Without a limit the slice may touch three applications and two services |
| Q-5 | Do Firefox and WebKit run in every regression? | **No: a command beside `test:e2e`, before each release and after changes to map, sign-in or dialogs** | In the default command, every slice pays the extra time |

Technical defaults, no answer needed: both languages in the default story command; density 1 for WebKit; each browser gets a freshly prepared stack; two tester copies, in two waves.

## 9. Lower-priority notes

- `reviews/acceptance-state/` is neither committed nor ignored. Check it for test account secrets before any commit.
- The first task of the build should be three probes: language during `play`, a cookie in WebKit, Tab in WebKit and Firefox. They decide Q-1 and Q-2 and the final size.
- `stage1-moderation` has no `traceability.md`; that is 9f.

## 10. Not inspected

Whether the installed browsers start; real run times; current free memory and connections; the control pages of earlier copies; the content of `reviews/acceptance-state/`; stories one by one (classified by script, samples read); backlogs of other slices.

## 11. Verdict

**MINOR QUESTIONS.** Feasible without new dependencies, downloads or changes to contracts. Q-1 and Q-2 depend on short probes, so the criteria should be written with both outcomes in mind, or after the probes.
