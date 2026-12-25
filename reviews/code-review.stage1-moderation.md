# Code review: stage1-moderation

## Part A, round 1

**Verdict: PASS** (0 blockers, 0 major, 4 minor)

### Scope

Working tree against `HEAD` (nothing is committed): `services/complaint-service` with `drizzle/0002_moderation.sql`, `services/api-gateway`, `packages/contracts`, `tests/api`, `tests/perf/complaint-moderation-reads.mjs`, and the changed `docs/app-core` files. No other service changed. Part B is not reviewed.

Skimmed only: `packages/contracts/src/generated/api.ts`, the event snapshot, and the pact provider and consumer files.

### Findings

**A1-1, minor, confidence high. The API burst of AC-27 gives the deletion a head start.**
`tests/api/src/complaint-deletion.spec.ts:224` (the new test) with `tests/api/src/fixtures/moderation.ts`, `reopen()`.
- Defect: `reopen()` always awaits `versionOf(id)`, a database query, before it sends the request, also when the body already has a `version`. `DELETE /me` is sent at once.
- Scenario: in most of the 20 pairs the session can be gone before the reopening is sent. The test accepts 401 and `CLOSED`, so it can pass without one real overlap through the gateway.
- Effect: small. `faults/deletion-reopen.spec.ts` proves both orders and the gap between check and save with barriers.
- Fix: send `visitor.post('/complaints/{id}/reopen', { version: 3, reason })` directly in this test, or read the version only when the body has none.

**A1-2, minor, confidence high. AC-08 sets the failed state by SQL, not through a real file.**
`services/complaint-service/test/integration/service/moderation/processing.spec.ts`, test "AC-08".
- Defect: the test plan gives "real media states and events" as the reason for this layer. The test updates `complaint_media` in the complaint database, while media-service still has the file as ready.
- Scenario: if `media.failed` stopped being applied under the new complaint lock in `applyFile`, this test would still pass. I did not check whether an older test covers that path.
- Fix: use a file that is processing and publish the failure event, as `races-files.spec.ts` does for the ready event.

**A1-3, minor, confidence medium. One decision about very many files does not fit the gateway's body limit.**
`services/api-gateway/src/app.ts:64` (unchanged, 16 kB) with the new `POST /staff/complaints/{id}/moderation`.
- Scenario: one named file takes about 61 bytes, so a request with more than about 265 files is refused before it reaches the service. With 6 files per closing that is about 45 closings. The spec does not limit closings (R-1).
- Effect: rare, and there is a way around it: evidence can be decided in several requests. The 110 files of AC-31 fit.
- Fix: accept it as a known limit in the spec, and let the form of part B send only the choices that change.

**A1-4, minor, confidence high. A sentence in `TESTING.md` is in the wrong place.**
`docs/app-core/TESTING.md`: "Resident routes of a rejected complaint also have the target 'followed and rejected'" stands under "Rules". Spec 3.3 puts it in "Permission matrix".
- Fix: move it up one section.

### What was checked and holds

- **Public answers.** Every one is built from named fields. Resident files are empty until a decision, hidden files are filtered before links are requested, and earlier rounds use the same filter. Rejected complaints are left out of history, similar, page and subscription. The complaint row is read before its files, and I found no order of a concurrent decision that shows an undecided file.
- **File against decision.** `applyFile` now locks the complaint row. The decision reads the files after taking the same lock.
- **Locks.** Staff member then complaint; resident then complaint; several complaints by ID. I found no reversed order.
- **Versions.** Decisions and work use separate update statements with separate version guards. `updateComplaint` never writes moderation columns or the author.
- **Repeats.** Looked up under the lock before any refusal. The `moderate` payload has no `version` key, so 6a repeats cannot find it.
- **Permissions.** Role is refused before the lookup, city is checked under the lock, and foreign and unknown complaints give the same 404. The access revision is checked as in 6a.
- **Window.** Stored at closing, last instant included, and the present setting is used only without a stored end. No constant replaces a setting.
- **Log, events, service logs.** Reason and comment are only in `complaint_log`. The event schema is closed. `describeError` prints type, code and frames, not messages.
- **Migration.** Two columns and one partial index, whose predicate matches the query. No existing row is converted.
- **Test integrity.** No skip, retry or weakened assertion found in the reviewed diffs. The replaced HIS-04 test in `visibility.spec.ts` follows D-07 and test plan 3.2, and the new ones are stricter.

### Criteria and tests

I read these tests; I did not run them. "I" is `test/integration/service/moderation/`, "F" is `test/integration/faults/`, "API" is `tests/api/src/`.

| AC | Planned layer | Test found | Can it fail? |
|---|---|---|---|
| 01 | api | API `moderation-access` | Yes |
| 02, 03 | integration | I `list` | Yes |
| 04 | api | API `moderation`, also I `visibility` | Yes |
| 05 | integration | I `visibility` | Yes |
| 06 | integration | I `input` | Yes |
| 07 | integration | I `processing` | Yes |
| 08 | integration | I `processing` | Partly, A1-2 |
| 09 | integration | I `races-files` | Yes, both orders held |
| 10 | integration | I `changes` | Yes |
| 11 | integration | I `evidence` | Yes |
| 12 | integration | I `independence` | Yes, five actions in both orders |
| 13 | integration | I `races-decisions` | Yes |
| 14 | integration | I `log` | Yes |
| 15 | integration | I `save-failure` | Yes |
| 16 | integration | I `links` | Yes; the real 10 minutes are for acceptance |
| 17 | integration | I `reopen` | Yes |
| 18 | api | API `reopen-access` | Yes |
| 19, 20 | integration | I `reopen-input` | Yes |
| 21, 22 | integration | I `reopen-window` | Yes |
| 23 | integration | I `reopen-units` | Yes |
| 24, 25 | integration | I `reopen-repeats` | Yes |
| 26 | integration | F `reopen-faults` | Yes |
| 27 | integration | F `deletion-reopen` | Yes; the API split is weak, A1-1 |
| 28 | integration | F `reopen-outages` | Yes |
| 29 | integration | I `reopen-close` | Yes |
| 30 | integration | I `rounds` | Yes, release and cleanup jobs included |
| 31 | integration | I `rounds-links` | Yes |
| 32 | api | API `moderation-public-answers` | Yes |
| 33 | api | API `reopen-disclosure`, `log-scan` | Yes |
| 34 | integration | I `own-marks` | Yes |
| 35 | integration | I `rejected-after-reopen` | Yes |
| 36 | integration | I `followed` | Yes |
| 37, 38 | api | API `followed-access`; city off in I `followed` | Yes |
| 39 | integration | I `card` | Yes |
| 40 | api | API `permissions`, `service/log-rules` | Yes |
| 41 | acceptance | I `upgrade-rows` (split only) | Open: the real upgrade |
| 42 | integration | I `own` | Yes |
| NFR-01 | acceptance | `tests/perf/complaint-moderation-reads.mjs` | Open: no measured result found |
| NFR-02 | api | API `moderation-disclosure`, `log-scan` | Yes |

**Criteria without sufficient tests:** no P1 criterion lacks its planned automated test. Still open by plan, before release: AC-41 (upgrade of a real 6a installation) and AC-NFR-01 (load result on a named machine). AC-08 is weaker than planned (A1-2).

### Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-moderation`, exit 0, criteria intact.
- Not run, as instructed: tests, build, lint, type check, load check, stack. This verdict does not cover the result of the gate that is running now.

### Skill improvement

None: first round, and no class of defect occurred twice.

**PASS, 0 blockers.**

## Part B, round 1

**Verdict: CHANGES REQUESTED** (0 blockers, 3 major, 2 minor)

### Scope

Working tree against `HEAD`: `apps/citizen-web`, `apps/service-portal`, `packages/ui`, `packages/i18n`, `docs/help`, `tests/e2e`. Services were read only to check what the screens send and understand. Everything below comes from reading; nothing was reproduced in a browser.

### Findings

**B1-1, major, confidence high. A resident can be told "The complaint was not reopened" when nobody knows.**
`apps/citizen-web/src/complaint-pages.tsx:57` (`reread`) with `apps/citizen-web/src/reopening.tsx:49` (`outcomeOf`).
- Defect: `complaint.refetch()` does not reject when the request fails. It resolves with the last good `data`. So `outcomeOf` never gets `undefined`; it gets the old page, finds the same `version` and answers `unavailable`. The `.catch(() => undefined)` branch cannot run for a failed read.
- Scenario: R1 sends. `complaint-service` saves and then stops, or its answer to the gateway is lost. The gateway answers 502, and the following reads fail too. The page says "The complaint was not reopened", although it was. `sentVersion` is dropped as well. If the page is then read again (every 4 minutes, or on return), the next Send uses the new version and gets `INVALID_TRANSITION`, so R1 sees "This complaint has changed" and never the success message.
- Expected: spec 4.9 and AC-50, unknown outcome: "We could not confirm that this was saved", and the repeat is the same request.
- Why the stories miss it: the fake `reread` in `reopening.stories.tsx` always succeeds, and no story runs the real port with a failing read.
- Fix: `await complaint.refetch({ throwOnError: true })`, or return `undefined` when the result has an error. Add a story in `complaint-wiring.stories.tsx` where `api.reopen` answers 502 and `api.getOwnComplaint` then fails; expect `reopening.unconfirmed`, and the same body on the second Send.

**B1-2, major, confidence high. After a rejection, an already read public page stays, and the subscriber view never appears.**
`apps/citizen-web/src/complaint-pages.tsx:87-105` with `toLoadable` in `packages/ui/src/app/loadable.tsx:20` (unchanged).
- Defect: `toLoadable` prefers old data to an error. A 404 on a later read sets `isMissing`, and the followed view is even requested, but `value` stays `ready` with the old complaint, so `OneComplaint` never uses `instead` or `missing`.
- Scenario: R2 has the page of an active complaint open, or returns to it inside the application within 5 minutes. EX1 rejects it. The next read (4-minute interval, or on mount) answers 404. R2 still sees description, photos and evidence of the rejected complaint instead of status, dates and reason. A guest also keeps seeing them. This lasts until the page is reloaded.
- The same happens to the followed view itself when the subscription was ended in another tab. `onLeave` already avoids this with `resetQueries`, and its comment names the cause.
- Expected: AC-52 ("status, category, both dates and reason, nothing else"), D-11.
- Fix: let a 404 win over old data for both queries, for example pass `data: undefined` to `toLoadable` when the error is a 404. Add a wiring story: page read, then `getComplaint` answers 404 on the next read, then the subscriber view is shown and the description is gone. The present stories and E2E-9 always start with a 404.

**B1-3, major, confidence high. When the complaint is rejected during a decision, the message and the typed comment disappear.**
`apps/service-portal/src/complaints/complaint-card.tsx:108` with `apps/service-portal/src/moderation/use-decision.ts:138` and `decision-form.tsx:52`.
- Defect: the refusal is shown only inside the form. `INVALID_TRANSITION` causes the card to be read again, a rejected complaint has `canModerate: false`, and the whole section with the message is removed.
- Scenario: PA-A chooses for a waiting complaint while EX1 rejects it. PA-A presses "Save decision". The alert is replaced as soon as the card has been read; the section is gone without an explanation (`useHeadingWhenLost` saves only the focus). A typed comment is no longer visible. The draft stays in memory with no control to drop it, so the browser warns about unsent work every time the tab is closed, until somebody else signs in.
- The same loss of the draft's controls happens without sending, when "Refresh" or returning to the window finds the complaint rejected.
- Related: with `filesUnavailable` after a `VERSION_CONFLICT`, the form and its message are also replaced by the note about files.
- Expected: spec 4.9 (a refusal is a message, input stays), W-08, AC-NFR-04. The forms of 6a stay "until the person has seen what happened".
- Fix: render the refusal in `DecisionForm` outside `Form`, and keep the section while the draft has an error or a comment, with the text and "Close" as `Unsent` does. Drop a draft that holds only choices. Add a story for `INVALID_TRANSITION`; there is only a unit test of the mapping.

**B1-4, minor, confidence high. Evidence of two closings on the same day has the same control names.**
`apps/service-portal/src/complaints/facts.tsx:48` (`useFileName`).
- Scenario: a complaint is closed, reopened and closed again on 24 December, each time with one photo. Both groups are named "Evidence · Resolved 24 December 2026 · Photo 1 of 1". With a screen reader PA-A cannot tell which one is being hidden, the preview has an empty `alt`, and the history entry is just as ambiguous. The comment on hiding cannot be deleted later.
- Fix: use `formatTime` instead of `formatDay` in this name, at least when two rounds share a day.

**B1-5, minor, confidence high. Messages of the reopening form keep the old language.**
`apps/citizen-web/src/reopening.tsx:85-86` and `:121-122`.
- Defect: `setProblem` and `setFailure` store translated text. The portal's form stores the reason and translates when rendering.
- Scenario: R1 gets an error in `uk` and switches to `en`. The error stays Ukrainian in an English page (AC-NFR-06).
- Fix: store the key or the error, and call `t` when rendering.

### What was checked and holds

- **Decision form.** Nothing waiting is preselected. The first decision names the text and every ready file, later ones only what changes, evidence can be decided alone, and a comment is sent only when evidence becomes hidden. This matches `domain/moderation.ts`. Evidence of all rounds is included.
- **Conflict and repeat.** After a conflict the own choices stay beside the present state. A lost answer is repeated with the identical body and old version; any edit ends the repeat. Without links the form is not available.
- **Reopening.** Double click sends once. A lost answer without any HTTP answer repeats the first version. A 5xx answer that was or was not saved is told apart when the following read works (B1-1 is the case when it does not). The typed text survives a session end.
- **Next person in the same browser.** Own pages, marks and followed views are keyed by resident; portal cards and lists by staff member. Drafts are returned only to their owner.
- **Subscriber view.** Shows exactly the fields of 4.8. Leaving asks again from the beginning and moves the focus to the heading.
- **Notes and marks.** Every `notShown` value maps to the sentences of 4.6; the sentence for a waiting complaint does not stand beside another content note. Author marks come only from the server's flags.
- **Texts.** `complaint-texts.spec.ts` compares the new namespaces with spec 4.10.
- **Help.** The three articles cover spec 5.7 in both languages, and the names of buttons and sections I compared match the interface.
- **Test integrity.** No skip, added retry or weakened assertion found. E2E stays within the budget of two new tests.

### Criteria and tests

Read, not run. "C" is `apps/citizen-web/src`, "P" is `apps/service-portal/src`.

| AC | Planned layer | Test found | Can it fail? |
|---|---|---|---|
| 43 | storybook | P `moderation/waiting-list.stories.tsx`, `complaints-pages.stories.tsx`, `access.spec.ts`, `decision.spec.ts` | Yes |
| 44 | storybook | P `decision-form.stories.tsx` `NothingChosen`, `ShowEverything` | Yes; that the entry leaves the list on the screen is not asserted |
| 45 | storybook | `HidingEvidence` | Yes |
| 46 | storybook | `SomebodyWasFaster`, `WithoutAnswer`, `WithoutLinks`, `AfterSigningInAgain` | Yes; no story for a complaint rejected meanwhile (B1-3) |
| 47 | storybook | `packages/ui` `public-notes.stories.tsx` | Yes |
| 48 | storybook | C `my-complaints.stories.tsx` `HiddenParts` | Yes for the marks; "nothing marked after rejection" is decided by the service (AC-34) |
| 49 | e2e | `reopen-journey.spec.ts`, C `reopening.stories.tsx`, `dates.spec.ts` | Yes |
| 50 | storybook | C `reopening.stories.tsx` | Partly: the read after a 5xx answer never fails in the fake (B1-1) |
| 51 | storybook | C `complaint-page`, `my-complaints`, P `complaint-card` stories | Yes |
| 52 | e2e | `followed-rejected.spec.ts`, C `complaint-page`, `complaint-wiring` stories | Partly: never from a page that was already read (B1-2) |
| 53 | storybook | C `complaint-wiring` `OwnInHistory`, `HistoryForGuest`, `AnotherResident`; `my-complaints` `ObjectLink` | Yes |
| 54 | storybook | P `complaint-card`, `complaints` `Reopened` | Yes |
| 55 | storybook | `story-list.spec.ts` | Yes for existence; the axe result belongs to the gate |
| 56 | acceptance | `docs/help` | Open: comparison with running screens |
| NFR-03, 04 | storybook | focus and name assertions in the new stories | Partly, B1-3 and B1-4; keyboard walk and screen reader are open by plan |
| NFR-05 | storybook | `LongReason`, `LongComment` | Runner check; 200% zoom is open by plan |
| NFR-06 | storybook | `complaint-texts.spec.ts`, both languages in stories | Partly: no language change while a message is shown (B1-5) |

**Criteria without sufficient tests:** AC-50 (failed read after a 5xx answer), AC-52 (rejection after the page was read), AC-46 with AC-NFR-04 (complaint rejected during a decision). Each has its planned test, so these are gaps in cases and not missing tests.

### Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-moderation`, exit 0, criteria intact.
- Not run, as instructed: tests, build, lint, type check, stack. The verdict does not cover the gate that is running now.

### Skill improvement

None: first round of part B, and no class of defect of part A occurred again.

**CHANGES REQUESTED, 0 blockers.**

## Round 2 (parts A and B)

**Verdict: PASS** (0 blockers, 0 major, 3 new minor)

### Scope

Only the fixes for A1-1 to A1-4 and B1-1 to B1-5, the other users of `toLoadable`, the new test in `deletion-reopen.spec.ts` and the lint script. Everything comes from reading; nothing was reproduced in a browser.

### State of the round 1 findings

| Finding | State | Can the new test fail? |
|---|---|---|
| A1-1 | Solved. The reopening is posted at once, next to the deletion | Yes. 409 is not an accepted answer, so a wrong fixed version fails unless every deletion wins |
| A1-2 | Solved. Damaged files are uploaded while the scanner is stopped, and media-service fails them | Yes. It waits for `FAILED` in the complaint database, which only the event can set now |
| A1-3 | Accepted as a known limit. The form does send only changes (`decisionBody`) | Not applicable |
| A1-4 | Solved. The sentence stands in "Permission matrix" | Not applicable |
| B1-1 | Solved. A failed reread rejects, so the outcome is "unconfirmed" and the version is kept | Yes. `ReopeningWithoutAnyAnswer` uses the real port; the old code showed `reopening.unavailable` |
| B1-2 | Solved for both complaint pages and the followed view. Side effect: R2-2 | Yes. Both stories first read the page, then get a 404; the old code kept the description |
| B1-3 | Solved for a refusal, for a rejection found by "Refresh", and for the message beside missing links. One case is left: R2-1 | Yes. Both stories check the message, "Close" and the warning of the browser |
| B1-4 | Solved for the names of the controls and the history. Small rest: R2-3 | Yes. Five groups need five different names; the unit test covers the day of the city |
| B1-5 | Solved. Problem and failure are stored as keys and translated when shown | No test changes the language while a message is shown. Acceptable for a minor finding; check it in acceptance (AC-NFR-06) |

The new test "a deletion between the first check and saving is noticed" is sound: it holds the answer with the settings, waits until the deletion is processed, and then expects 401 and an unchanged complaint. Without the check at saving it would fail.

`eslint . --concurrency 3` is a valid option of the installed ESLint 10.17.0 and narrows no rule or file. I did not run it.

### New findings

**R2-1, minor, confidence high. A decision that may have been saved is called "unsent" when the complaint was rejected meanwhile.**
`apps/service-portal/src/moderation/decision-form.tsx:42-61` (`isOver`, `Over`). The same in `apps/service-portal/src/complaints/complaint-card.tsx:329-356` (`Unavailable`), which round 1 did not report.
- Defect: `isOver` does not look at `draft.unconfirmed` or `draft.isSending`. The message "We could not confirm that this was saved" is replaced by "This complaint has changed", the comment stands under "Your unsent text", and only "Close" is left.
- Scenario: PA-A hides e1 with a comment. The service saves, the answer is lost. EX1 rejects the complaint. PA-A returns to the window, which reads the card again. The comment is shown as unsent although it is in the log for good, and the repeat, which the server would still answer with 200 (repeats are looked up before any refusal), can no longer be sent. While a request is still running, the same heading and an active "Close" appear.
- Expected: spec 4.9, "Unknown outcome: message, input stays, sending again is safe". The forms of 6a keep an unknown request sendable (`isUnknown` in `complaint-card.tsx`).
- Why minor: it needs a lost answer and a rejection together, and the history on the same page shows the saved decision.
- Fix: while `draft.unconfirmed` is set, keep `moderation`'s unconfirmed message and offer to send the same request again; while `isSending`, do not show `Over`. Add a story: `lost`, then a rejected card, then "Refresh".

**R2-2, minor, confidence high for the code, medium for how often. The new 404 rule also removes forms in which somebody is typing.**
`packages/ui/src/app/loadable.tsx:23-24` with `apps/citizen-web/src/report-dialog.tsx:145-155` and `apps/citizen-web/src/map-page.tsx:64,130`.
- Defect: the rule fits a complaint that is gone, but `toLoadable` serves every screen. Categories and limits of a city that is no longer published answer 404 (`services/catalog-service/src/infrastructure/postgres-catalog-reader.ts:217`), and they are read again whenever the resident returns to the tab.
- Scenario: a resident has typed a description. The city is switched off. The resident looks at another tab and returns. The form is replaced by a loading error with "Try again", which cannot help, and the text can no longer be read or copied. Before this change the form stayed and sending gave the reason. If the object itself answers 404, the whole window with its warning about unsaved input is replaced by the object window. The draft stays in memory in both cases.
- Expected: "What is typed stays" (stage1-complaints AC-65, story `HiddenMeanwhile`; the comment on `canReport`).
- In the portal the fields for a transfer and for the rejection reason use the same rule. There the comment is outside these fields and stays. The card itself already handled 404. Units, sign-in and account pages have no realistic 404 after a good answer.
- Fix: make the rule a choice of the caller, for example `toLoadable(query, { dropWhenGone: true })`, and use it for the two complaint pages, the followed view and the evidence in the object history. Add a story of the report form whose second read of the categories answers 404.

**R2-3, minor, confidence high. On the card, the time stands in the form but not at the earlier evidence.**
`packages/ui/src/complaints/earlier-evidence.tsx:28-32` against `apps/service-portal/src/complaints/facts.tsx:54-58`.
- Defect: `EarlierEvidence` compares only the earlier closings with each other, `useFileName` also counts the present one.
- Scenario: closed at 10:00, reopened, closed again at 12:00 on 24 December. The form says "Resolved 24 December 2026 at 10:00", the section of the same photo says "Resolved 24 December 2026", which is also the date in the head of the card. The previews in the form and the heading "Earlier evidence" reduce the harm.
- Fix: pass the present `closedAt` to `EarlierEvidence` and include it in `closingDates`.

### Criteria and tests

The tables of round 1 stay valid with these changes: AC-08, AC-27 (API part), AC-46, AC-50 and AC-52 are now "Yes"; AC-NFR-04 no longer has the gaps B1-3 and B1-4. No P1 criterion lacks its planned automated test. Open by plan, for acceptance: AC-41, AC-56, AC-NFR-01 (the measurement is running), and the manual parts of AC-16 and AC-NFR-03 to NFR-06.

### Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-moderation`, exit 0, criteria intact.
- Not run, as instructed: tests, build, lint, type check, stack. This verdict does not cover their results; the gate has to pass on the present files.

### Skill improvement

**SKILL-IMPROVEMENT, proposal for the human.** Target: `developer`. Class: an unknown outcome is shown as a known failure.
- Evidence 1: B1-1, `apps/citizen-web/src/complaint-pages.tsx`, `reread` (round 1): a failed read was taken for "not saved".
- Evidence 2: R2-1, `apps/service-portal/src/moderation/decision-form.tsx:42-61`: a lost answer is shown as "unsent".
- Rule to add: "After a request without a clear answer, every later state of the screen (failed read, changed or missing entity, running request) keeps the outcome 'unknown' until the server has confirmed it. Write one story per later state." Example: lost answer, then the entity is rejected, then the message is still 'not confirmed' and the same request can be repeated.

**PASS, 0 blockers.**

## Round 3

**Verdict: PASS** (0 blockers, 0 major, 2 new minor)

### Scope

Only the fixes for R2-1 to R2-3, the changed API fixtures and the load script. Everything comes from reading; nothing was reproduced in a browser.

### State of the round 2 findings

| Finding | State | Can the new test fail? |
|---|---|---|
| R2-1 | Solved for a rejected complaint: the message stays "could not confirm", the comment is not called unsent, and the same request can be sent again. While a request runs, "Close" is not available. The missing card (`Unavailable`) has the same view; small rests: R3-1, R3-2 | Yes for the rejected card. `RejectedAfterLostAnswer` checks the message, the missing "unsent" heading, an identical second request and the end of the browser's warning. No story covers the missing card or a repeat that answers 404 |
| R2-2 | Solved. The rule is off by default and used only for the own page, the public page, the followed view and the evidence in the object history. All other callers behave as before | Yes. `CityGoneMeanwhile` reads the categories, types, then gets a 404; with the rule of round 2 the form would be replaced. The B1-2 stories still guard the pages that need the rule |
| R2-3 | Solved, for the card and both pages of residents. `closingDates` now also counts the present closing | Yes. `ClosedTwiceInADay` has one earlier closing on the day of the present one and expects the time in the heading; the old code showed only the day |

### New findings

**R3-1, minor, confidence high for the code, low for how often. After a confirmed repeat on a missing card nobody says that it was saved.**
`apps/service-portal/src/complaints/complaint-card.tsx:319-361` (`Unavailable`) with `apps/service-portal/src/moderation/use-decision.ts:101-102`.
- Defect: `decision.saved` is shown only by `DecisionSection`, which is not rendered when the card answers 404.
- Scenario: PA-A's answer is lost, then the card is no longer theirs, for example after a change of city. PA-A sends again. The service looks up the repeat before it checks whether the complaint may be seen (`services/complaint-service/src/application/moderation.ts:52-57`) and answers 200. The message, the comment and the button disappear, and only "not found" is left. The forms of 6a show their success message in this state (`notice` stands above the card; stories `CloseWithoutAnswerAndGone` and others).
- Expected: spec 4.9, the person learns the outcome.
- Fix: show the success alert in `Unavailable` when `decision.saved > 0`. Add a story: `lost`, then the card is gone, then a repeat that answers 404 (message and button stay), then one that answers 200 (success is shown). This also covers `isRepeat && isGone(error)`, which has no test now.

**R3-2, minor, confidence high for the code, low for how often. A repeat that is refused before it reaches the complaint still ends the unknown state.**
`apps/service-portal/src/moderation/use-decision.ts:114-117`.
- Defect: only 401, 400 and 404 keep an earlier `unconfirmed`. 429 and `CSRF_REJECTED` do not, although they say nothing about the first request. The forms of 6a keep it for both (`isBeforeComplaint` in `apps/service-portal/src/complaints/action-form.ts:169`).
- Scenario: lost answer, complaint rejected, repeat answered with one of these. The comment is again called "unsent" and cannot be sent, as in R2-1. I found no limit in the gateway or complaint-service that gives 429 for this route today, so this is about consistency.
- Fix: export `isBeforeComplaint` and use it here for a repeat, together with `isGone`.

### Fixtures and load script

- `BUILDINGS` numbers the buildings of a city with the districts in turn, so the 7 reserved ones are spread evenly. `objectNo` takes places 0 to 6, `placeOf` from 7 on, both from the same numbering, so they cannot meet. The order is fixed within one seed. No assertion changed. `staff-close` and `moderation-disclosure` both use number 1, but in different districts. I did not count whether every district has enough buildings; if not, the fixtures fail with a clear error.
- The load script still checks its planned data. Processing files are now spread over the days, and `pages` demands both kinds of entries. The limit, the number of requests and the measured paths are not relaxed. Waiting for the city happens after the judged measurement and ends with an error after 90 seconds.

### Criteria and tests

The tables of rounds 1 and 2 stay valid. AC-46 also covers a lost answer followed by a rejection. No P1 criterion lacks its planned automated test. Open by plan, for acceptance: AC-41, AC-56, AC-NFR-01, and the manual parts of AC-16 and AC-NFR-03 to NFR-06.

### Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-moderation`, exit 0, criteria intact.
- Not run, as instructed: tests, build, lint, type check, load check, stack. This verdict does not cover their results; the gate has to pass on the present files.

### Skill improvement

The proposal of round 2 stands. R3-1 and R3-2 belong to the same class. Addition to the rule: "A second form with the same kind of request uses the existing rule for repeats and has the same stories, instead of its own version."

**PASS, 0 blockers.**
