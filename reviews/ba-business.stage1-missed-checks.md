# Business analysis: stage1-missed-checks (slice 9d)

Date: 2026-12-28, code at `c2acb78`. By reading only: no test, browser or service was started.

**Verdict: MINOR QUESTIONS.** The work is clear enough to plan, but it does not fit one slice. Five questions are for the human (section 6). The main points:

- About half of what 6b and 8b-2 list as "not run" is already covered by later slices or belongs to 9e. The rest is one tester round, one security pass and one accessibility pass.
- The automated tests are broad. What nobody has done is use moderation, reopening and the reasons page as a person would, across the applications.
- Sign-in may not work in WebKit on `http://localhost`, because every session cookie is `Secure`. This could stop most WebKit journeys here and the Safari check in 9e. It needs a short trial before the criteria are written.
- Without a stop rule, this slice reopens two accepted steps. Section 4.3 proposes one.

## 1. Inputs reviewed

- `REQUIREMENTS.md` (NFR-01 to NFR-04), `TESTING.md`, `SLICES.md`, `SPEED.md`, `ROLLBACK.md` (by search), `docs/PROJECT-SPECIFICATION.md` sections 9 to 11.
- 6b: criteria, risk, human review, backlog, pipeline log; test plan by search and section 6. 8b-2: criteria, risk, traceability, human review, backlog, pipeline log; test plan by search.
- Later reports, searched for these two areas: 7a, 7b, 8a, 8b-1, 8c, 9b-2, 9c. Also `ba-business.stage1-check.md`.
- Code: all files in `tests/e2e/src`, the Playwright configuration, the Storybook runner and preview, titles and `play` functions of the 44 story files, the titles of the API tests of both slices, `cookies.ts`.

**Not inspected:** `reviews/reconcile.*` (the guard refuses them to this agent, so D-9 is taken from the task and `SLICES.md`), the technical analyst's report, the bodies of integration tests, the two code reviews, screens, Ukrainian help articles.

## 2. The checks that were planned and never run

"Remains" is what 9d has to do. Priority is that of the criterion; a pass without its own criterion shows "pass".

### 2.1 Slice 6b (moderation and reopening)

| ID | Planned check | Source | Priority | Covered since | Remains, and by whom |
|---|---|---|---|---|---|
| K-1 | Tester A: AC-01 to AC-42 through the API | test plan 6.2; human review | P1, some P2 | Largely. Integration and API tests, green in later full runs (API 1099 in 8b-2). Testers of 7a, 7b, 8a and 8b-1 closed, moderated and reopened complaints by hand | No second pass through the API. The visible results of AC-05, 11, 30, 34, 35 are looked at in K-2. AC-16 and AC-35: see K-6 |
| K-2 | Tester B: AC-43 to AC-54 on the screens, AC-NFR-06 | test plan 6.2 | P1: 43, 44, 45, 47 to 52. P2: 46, 53, 54, NFR-06 | Partly. Browser journeys cover the main line of AC-49, 51, 52 and 53; stories cover single states. 7b and 8b-1 testers did "show everything" and simple reopening | **Acceptance tester:** all of them once on the running system, most depth on AC-45, 46, 47, 48, 50, 53 |
| K-3 | Security pass | risk 3.1; test plan 6.2 | pass; AC-NFR-02 is P1 | Partly. API tests for access, disclosure, identical public answers, the subscriber view; log scan. 7a checked what a follower's email and its reads disclose | **Security:** hidden content by every role after real decisions and several closings; old links (K-6); cache headers of file answers (never checked); markup and odd characters in reason and comment; browser storage; a second person in the same tab |
| K-4 | Complete keyboard walk, AC-NFR-03 | human review | **P1** | No. Stories check the focus of single states. Later passes walked other pages | **Accessibility** |
| K-5 | 200% zoom, AC-NFR-05 | human review | P2 | 360 px yes, by the stories. Zoom no | **Accessibility**, with 1000 characters without spaces |
| K-6 | An old link stops after the real 10 minutes, AC-16 and AC-35 | human review; test plan 6.1 | P1 | Only the signed expiry time is tested. The media security pass did not wait either | **Security**, once for a hidden file and once after a rejection |
| K-7 | Accessibility pass on the assembled screens | risk 3.3 | pass; AC-NFR-04 is P1 | axe on stories only | **Accessibility:** axe on the running screens, names, announcements read from the page |
| K-8 | Real screen reader, AC-NFR-04 | human review | **P1** | No | **Not here: 9e** |
| K-9 | Real phone on a poor network | test plan 6.1 | none | No | Phone: 9e. Poor network: in no slice, see note 1 in section 7 |
| K-10 | Help steps walked on running screens, AC-56 | human review | P2 | 8c-1 checked how the articles are shown and found, not the steps of moderation and reopening | **Acceptance tester:** follow the moderation, reopening and subscriber steps once |
| K-11 | Upgrade from 6a with `pnpm env:start`, AC-41 | human review | **P1** | Upgrade passed on a copy with its own start script. 9b-2 tried changing versions, on newer versions | **Obsolete**, as I see it: I found no sign of an installation of 6a to upgrade. A P1 criterion needs a recorded exception (Q-3) |
| K-12 | Pages loaded before the upgrade, used after it | test plan 6.1 | none | No | **Obsolete** with K-11 |
| K-13 | Performance pass | risk 3.2 | pass; AC-NFR-01 is P1 | AC-NFR-01 and much of the pass were measured in 6b. 9c measured all public reads with 100,000 complaints: waiting list p95 28.8 ms | **Obsolete.** The connection limit is a launch decision (OP-20) |
| K-14 | Log scan and a complete API run after the last test-data fix | human review | P1 | Yes, by later complete runs | **Covered** |
| K-15 | A second review of fix R3-1 | human review | none | The fix has its own story | **Do not repeat.** It is a code review, not a skipped check; the lost answer is tried in K-2 (AC-46) |
| K-16 | Seven exploratory charters | risk 6 | none | Partly, 5 and 6 by journeys and stories | **One tester:** 1 (two browsers), 2 (several closings), 6 (shared browser). 3, 4, 5 are inside K-2 to K-4. 7 (Ukrainian texts) needs a native reader, so it is not an agent's check |

### 2.2 Slice 8b-2 (rejection reasons)

| ID | Planned check | Source | Priority | Covered since | Remains, and by whom |
|---|---|---|---|---|---|
| L-1 | Tester A: AC-01, 02, 04, 07, 08 on the page | test plan 7; traceability | P1: 01, 07. P2: 02, 04, 08 | Stories (33) and integration tests. 8c-2 opened the page and its dialogs in a browser, nothing more | **Acceptance tester:** the page once, end to end; two admins at once; the last enabled reason |
| L-2 | Tester B: AC-03 (added reason, both emails) | same | **P1** | Mostly. API test with both emails. In 9b-2 a tester rejected with an added reason in the portal | **Acceptance tester:** once, as the start of L-3 |
| L-3 | The staff form that is open while an admin renames or disables the chosen reason, AC-05 and AC-06 | traceability | P2 | API only | **Acceptance tester.** The most valuable check of 8b-2: two applications, two people |
| L-4 | An email sent after a rename, AC-05 | traceability | P2 | No. 9b-2 proved a waiting email with an added reason, not a renamed one | **Acceptance tester**, with L-3 |
| L-5 | Narrow accessibility pass, AC-NFR-01 | risk 4; human review | P2 | axe, 360 px and long names by stories | **Accessibility:** page, dialogs, the link to it |
| L-6 | Closing a dialog with a real Escape key | traceability | P2 | **Yes**, 8c-2 tester B: closes, focus returns | **Covered** |
| L-7 | Going back one version | traceability | none | **Yes**, 9b-2 | **Covered** |
| L-8 | Order of deployment | traceability | none | No | Not a check of this product today; belongs before launch |
| L-9 | Five exploratory charters | risk 6 | none | 1 mostly by L-2 | 2 and 3 are inside L-3 and L-1. **One tester:** 4 (long and odd names on a phone). 5 (a new admin's expectations) is optional |
| L-10 | Screen reader, phone, other browsers, Ukrainian by a native | traceability | none | No | 9e. Native reader: in no slice |

**Total that remains:** one acceptance tester for both areas, one security pass (6b only; the risk triage of 8b-2 asks for none), one accessibility pass for both areas. Two independent testers were planned for each slice. I recommend one for the remainder, because the parts are now small and different (Q-2).

## 3. Journeys in Firefox and WebKit

Today there are 17 browser tests in eight files, in English, in Chromium only. No new journey is needed.

| Who | Main: must pass | Existing test |
|---|---|---|
| Resident | Register, confirm, land where one started | `sign-in`, AC-25 |
| Resident | Sign in by password and by the Google stand-in | `sign-in`, AC-24 |
| Resident | Open an object by a click on the map | `map-object`, AC-01 |
| Resident | Guest registers, submits with a photo, finds the complaint | `submit-complaint`, "who registers first" |
| Resident | Own complaint, and a followed one that is rejected | `followed-rejected` |
| Portal | Access request, approval, two-step setup | `sign-in`, AC-44 |
| Portal | Take and resolve with photo and video, 360 px | `resolve-complaint` |
| Portal and resident | Moderate, hide evidence, reopen, resolve again | `reopen-journey` |
| Admin panel | Sign in, add, disable and delete a category | `admin-categories` |

That is 9 of the 17 tests. The other eight (keyboard at three widths, discarding, three ways to close, object on a phone, sign-in from the object window, submitting with an existing account) are run once as well, and their results are written down, but only a main journey blocks.

**Passed means:** each main journey is green in both browsers, in one complete run, without a retry, a skipped step or a weaker check. The record names the browser versions. A difference caused by the test tool or browser settings may be handled in the test, if the test still proves what the user gets and the reason is written down. WebKit is not Safari: the record must not say "works in Safari". That is 9e.

**Known traps, none tried here:**

- **Cookies (H-1 below).**
- `resolve-complaint` and `reopen-journey` use Playwright's `isMobile`, which Playwright does not support in Firefox. There, "phone" can only mean a narrow window with touch.
- WebKit on a Mac normally skips links when Tab is pressed. The keyboard journeys may fail there for that reason, which is a browser setting and not a defect of the product.

## 4. Findings, gaps and conflicts

### 4.1 Main list

| ID | Severity | Finding | Evidence | Proposal |
|---|---|---|---|---|
| H-1 | **High** | **Sign-in in WebKit on `http://localhost` may be impossible.** All four cookies are `__Host-` and `Secure`. Chromium and Firefox accept these on localhost; as far as I know WebKit does not. Not tried | `packages/service-kit/src/cookies.ts`; the local addresses are `http` | Try it first. If confirmed, test over a local `https` address. Never relax the cookies: that would change authentication. 9e needs the same solution for Safari |
| H-2 | **High** | **The slice is too large:** about 15 criteria, three applications, two kinds of work | Section 5 | Split (Q-1) |
| H-3 | **High** | **No rule says when it ends.** `SLICES.md` rule 2 sends a defect in a closed step to a separate Fast fix; the pipeline repairs blockers and majors inside the slice | `SLICES.md` rule 2; `delivery-pipeline`, "What blocks" | Section 4.3 (Q-4) |
| M-1 | Medium | "The skipped checks are done" can mean 62 plus 11 criteria again, or only what remains | Section 2 | Only what remains (Q-2) |
| M-2 | Medium | The row names NFR-01 to NFR-03 only. The skipped checks mainly prove PRV-02, PRV-04, PRV-06, LIF-09, HIS-07, ROLE-02, and for 8b-2 ADM-08 and LIF-07 | `SLICES.md` row 9d; criteria of both slices | Cite them in the criteria, or the result cannot be traced |
| M-3 | Medium | After 9d the P1 criterion AC-NFR-04 of 6b is still open (screen reader), and AC-41 without an exception | K-8, K-11 | The final record names both. 6b is not called "fully accepted" before 9e |
| M-4 | Medium | The product specification says that for 8b-2 "nothing was checked in a browser", and lists the Escape key as not verified. Since 8c-2 and 9b-2 this is only partly true | `PROJECT-SPECIFICATION.md` 11; `test-b.stage1-help-admin.md`; `test-a.stage1-rollback.md` | The code and later reports are right; correct the document at the end of 9d |
| M-5 | Medium | Nothing says that story actions run in Ukrainian only. `TESTING.md` 5 asks for actions without naming a language | `preview.tsx` (`locale: 'uk'`); `test-runner.ts` changes the language only after the actions | Section 4.2; add one sentence to `TESTING.md` |
| L-1a | Low | `ARCHITECTURE.md` says "three browser journeys", `TESTING.md` 1 recommends 2 to 3. There are ten | `ARCHITECTURE.md` line 113; `playwright.config.ts` | The code is right; correct the documents |

No requirement contradicts another, and nothing here duplicates an existing feature. The locked criteria of 6b and 8b-2 stay the measure. Where a later accepted slice changed a behaviour, the later one counts.

### 4.2 What "stories used in English" has to prove

Already proved for all 609 stories: after the actions, the page is switched to English and has no Ukrainian text, no overflow at 360 and 1280 px and no axe violation. **Not proved:** the actions themselves. The 459 `play` functions run in Ukrainian.

For a user it has to show that **somebody who works in English from the start can finish the same actions**: every button and field is found by its English name, errors and results appear in English at the moment they happen, and the focus goes to the same place.

- **Passed:** every story passes with English set before it opens, with the same checks as in Ukrainian. The Ukrainian run stays green.
- A story that fails only because its check expects a Ukrainian word is corrected in the test. A wrong or missing text for the user is a product defect.
- **It does not prove** good English, real server errors or emails.

### 4.3 Defects in closed steps: proposal

| Found | What happens |
|---|---|
| **Blocker:** a P1 criterion of 6b or 8b-2 fails, hidden or personal data gets out, data is lost, a main journey cannot be finished | Repaired here, with a test that fails without the fix |
| **Major:** a P2 criterion fails, or a realistic action gives a wrong result | Repaired here if the fix stays in one application or service and changes no contract, migration, permission or approved text. Otherwise the human decides: separate Fast fix or exception |
| **Minor:** everything else, and everything already in a backlog | `reviews/backlog.stage1-missed-checks.md`. Never repaired here |

- **One full round.** After it, one recheck of the repaired points only. No new exploring in the recheck, and no new code review of 6b or 8b-2: only the fixes are reviewed.
- **Stop and ask the human** if round 1 finds more than five blockers and majors together, if a finding returns, or if a finding is still open after the recheck.
- **The slice ends** when every remaining check of section 2 has a written result (passed, repaired, or exception by the human) and no blocker or major is open. It does not need zero remarks.
- **Already known, not to be reported again:** 6b B-1 to B-6; 8b-2 B-01 to B-05; O-2 of 7b (an old success message stays on the staff card); B-11 of 8b-1 ("Reopen" stays visible on a complaint closed before reopening existed). Testers get this list. Exception: if one of them breaks a P1 or P2 criterion, it is reported with that criterion.

## 5. Size and split

It does not fit: about 15 criteria against the limit of 12, and three applications against one. Proposed split, following the way 8a, 8b, 8c and 9b were split:

| Slice | Result | Criteria (draft) |
|---|---|---|
| **9d-1** `stage1-missed-checks` | The skipped checks of 6b and 8b-2 have a result | About 10: waiting list and decision (43 to 46); what public and author see (47, 48); reopening and earlier evidence (49 to 51, 54); followed complaint and shared browser (52, 53); security with old links; keyboard, zoom and axe for 6b; help steps (56); reasons page (8b-2: 01, 02, 04, 07, 08); open form and emails (8b-2: 03, 05, 06); keyboard and 360 px for 8b-2. The record of section 2 is the hand-over, not a criterion |
| **9d-2** `stage1-browsers` | Main journeys pass in Firefox and WebKit; stories are used in English | About 5: resident, portal and admin panel journeys; stories in English; one documented command for each, so that a release can repeat them |

- 9d-1 changes no code unless it finds a defect. 9d-2 changes only tests and their settings unless it finds one. In both, the limit of two services and one application then applies to each repair.
- **9d-1 comes first:** it can find hidden content that is public, which matters more than a browser difference. The H-1 trial should still happen now, because its answer also shapes 9e.

**Defaults, unless the human objects:** Firefox, WebKit and English stories are run by hand before a release, like `pnpm test:speed`, not on every change; the tier stays Standard, with the security and accessibility passes named in the plan.

## 6. Questions for the human

| # | Question | Options | Recommended | Consequence |
|---|---|---|---|---|
| Q-1 | Split 9d? | A. Into 9d-1 and 9d-2, 9d-1 first. B. One slice, over the limit. C. One slice without part of the work | **A** | Seven closing slices instead of six; the order of the others stays |
| Q-2 | How much of the skipped testing? | A. Only what section 2 marks as remaining: one tester, one security, one accessibility pass. B. Everything as planned then: four testers, all 73 criteria | **A** | B mostly repeats what automated tests and later testers have shown, and invites a second acceptance |
| Q-3 | Upgrade from 6a with `pnpm env:start` (AC-41, P1) | A. Record an exception: nobody runs 6a, and the upgrade itself passed on a copy. B. Run it now | **A**, if you know of no installation of 6a | With A one P1 criterion is closed by your decision, not by a check |
| Q-4 | Repair defects of closed steps inside 9d? | A. Yes, by the rule in 4.3. B. No, each one is a separate Fast fix, as rule 2 says | **A** | A is an exception to rule 2 for this slice only. With B, 9d ends sooner, but with known defects open |
| Q-5 | Which journeys must pass in Firefox and WebKit? | A. The nine in section 3; the other eight are run and recorded. B. All 17. C. One for each application | **A** | With B, the keyboard differences of WebKit could block the slice without a defect in the product |

## 7. Lower-priority notes

1. A poor or interrupted real network and a native reader of the Ukrainian texts are named as not verified in several slices and belong to none, 9e included. To be settled in 9e or 9f.
2. Testers need the test clock for "after the end of the reopening window" and "waiting for 72 hours", and a wait of ten minutes for K-6. The guard once refused a script that set the moderation state (6a). Data must be made through the application; a refusal is reported as not covered.
3. In 8b-2 reasons cannot be deleted. Each tester needs a city or copy of their own.
4. The figures 609 and 459 are counted from the source files, not from a run.

## 8. Readiness

**MINOR QUESTIONS.** With answers to Q-1 to Q-5 and the result of the H-1 trial, the criteria for 9d-1 can be written. No requirement has to change.
