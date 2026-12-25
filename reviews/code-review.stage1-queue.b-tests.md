# Code review: stage1-queue, part B, tests and documents (round 1)

**Verdict: CHANGES REQUESTED.** 0 blockers, 4 majors, 8 minors.

Target: working tree against HEAD. Static review only: no suite, build or server was run, so nothing here says that a test passes. The only check executed was `node .claude/hooks/guard.mjs verify stage1-queue`: exit 0, criteria intact.

No weakened assertion, skip, retry or fixed sleep was found in the reviewed files. No reviewed criterion is without a test. The majors are "Then" parts that no test would notice breaking.

SB = `apps/service-portal/src/complaints/`.

## Criterion to test

| Criterion | Planned layer | Test | Result |
|---|---|---|---|
| AC-48 P1 | storybook, unit | `src/access.spec.ts:6`; `src/screens/home.stories.tsx:35-101` (menus) | **Partly**: the "not available" page for EX1 is not tested (TB-1) |
| AC-49 P1 | storybook | SB`complaints.stories.tsx:40`, `:71`; `packages/ui` `paged.spec.ts` | **Partly**: several entry fields and the icon are not asserted (TB-2) |
| AC-50 P2 | storybook | SB`complaints.stories.tsx:93`, `:122`; `filters.spec.ts:9` | Covered; reload is a mount at the address, as planned |
| AC-51 P2 | storybook | SB`complaints.stories.tsx:166-218`; `filters.spec.ts:18-42` | Covered; "Unrouted" only when empty, the other states share the component |
| AC-52 P1 | storybook | SB`complaint-card.stories.tsx:71`, `:117`; E2E-7 `:42` (real map) | **Partly** (TB-2) |
| AC-53 P1 | storybook | SB`complaint-card.stories.tsx:195-218` | Covered for "renders exactly `actions`". EX2 and PL on W and CO-A on P have no story. Who gets which actions belongs to part A |
| AC-54 P1 | storybook | SB`complaint-actions.stories.tsx:75` | Covered; only "Take" is checked to be gone, not Transfer and Reject |
| AC-55 P1 | storybook | SB`complaint-actions.stories.tsx:115`, `:139` | Covered |
| AC-56 P1 | storybook | SB`complaint-actions.stories.tsx:158`, `:201`; card `:149` | **Partly**: the shown rejection comment is not asserted (TB-2) |
| AC-57 P1 | storybook | SB`complaint-actions.stories.tsx:218`, `:246` | Covered |
| AC-58 P1 | e2e, storybook | `tests/e2e/src/resolve-complaint.spec.ts:19`; SB`complaint-close.stories.tsx:64`; `action-form.spec.ts:48` | Mostly covered (TB-7) |
| AC-59 P2 | storybook | SB`complaint-close.stories.tsx:115`, `:150`; `file-check.spec.ts:38` | Covered |
| AC-60 P1 | storybook | SB`complaint-actions.stories.tsx:92`, `:316-366`; close `:221`; drafts `:151` | Mostly covered; no double click on Transfer (TB-9) |
| AC-61 P1 | storybook, unit | SB`complaint-drafts.stories.tsx:67-148` | **Partly**: one check cannot fail, planned `work.tsx` unit test missing (TB-3) |
| AC-62 P2 | storybook, unit | SB`complaints.stories.tsx:227`; card `:221`; close `:171`; `draft-files.spec.ts:185` | The 10 minutes are proved by the unit test; "only then" and "Check again" are weak in stories (TB-6) |
| AC-63 P2 | acceptance; files by script | `scripts/help.spec.mjs:17`, `:28` | Split part covered; text problems in TB-5, TB-12 |
| AC-NFR-03 P1 | storybook | Focus assertions in the stories above; E2E-7 `:40` | **Partly** (TB-8) |
| AC-NFR-04 P1 | storybook | `test-runner.ts` (axe), `story-list.spec.ts:33` | **Partly**: some states are never on screen when axe runs (TB-4) |
| AC-NFR-05 P2 | storybook | `test-runner.ts` (360 px); card `:160` | **Partly** (TB-4) |
| AC-NFR-06 P2 | storybook, i18n | `complaint-texts.spec.ts:42`; `dates.spec.ts:17`; card `:109`; runner | Covered, except for the states of TB-4 |

## Findings

### TB-1, major: nothing tests that EX1 is refused on `/complaints/unrouted` (AC-48)
`apps/service-portal/src/screens/home.stories.tsx:111`

- **Why:** the only story of the "not available" page renders `NoAccessScreen` directly, for a controller, with no assertion, and carries an older criterion. The controller is a role that may open "Unrouted". `access.spec.ts` proves `canOpen`, but not that the route uses it.
- **Failure it misses:** if `UnroutedPage` in `complaints-pages.tsx` passed `path="/complaints"` to `Protected`, EX1 would get the "Unrouted" screen with an error from the server, and every test would stay green.
- **Fix:** a story or component test that opens the route as EX1 through `Protected` and asserts the "section is not available" text, with a controller on the same route as the positive case.
- Confidence: high.

### TB-2, major: the entry and card stories leave out much of what the criteria list (AC-49, AC-52, AC-56)
`complaints.stories.tsx:51-58`, `complaint-card.stories.tsx:78-113`, `:149-157`, `complaint-actions.stories.tsx:195`

- **List entry (AC-49):** category, object, deadline and the priority icon are never asserted. The submission date is checked only as the text "21". No story in the portal asserts `queue.label.deadline`, so removing the deadline from `StateLine` breaks nothing.
- **Card (AC-52):** `Everything` does not assert status, category, object address, unit, description, submitted, deadline, resolved date or closing comment, nor the category, district, comment and names inside history entries.
- **Rejection (AC-56):** the "Then" is "with reason and comment". Only the reason is asserted. The rejection comment uses the same `TYPED` text as the description (`story-kit.tsx:53`), so even a search for it would find the description.
- **Fix:** assert each listed field by its label. Give the description, closing comment, rejection comment and log comments different texts (in the digits-only style that the language check needs).
- Confidence: high.

### TB-3, major: the "late answer" check in `AnotherPerson` cannot fail (AC-61)
`complaint-drafts.stories.tsx:106-119`

- **Why:** `begin()` waits until the file is ready, so `completeUpload` has already been answered. The `late` promise is then set as the next answer, but nothing uploads again, so nobody receives it. `late.resolve(...)` does nothing, and the comment above it claims a protection that is not tested.
- **Same class, weaker:** in `LateAnswer` (`:143-146`) the `waitFor` is already true before the answer is rejected, because the card was read twice by then. Nothing shows that the late answer was processed before the absence checks.
- **Also missing:** EX2 never opens the list or the closing form with its earlier files, although the criterion says "on any page". The unit test of the `work.tsx` store that the plan names for AC-61 does not exist.
- **Fix:** start a second upload whose `completeUpload` is held, then change the person, then release it. Add `work.spec.tsx` for `work`, `update`, `settle` and `clear`. In `LateAnswer`, wait for something the rejection causes, or flush it explicitly.
- Confidence: high for the first point, medium for `LateAnswer`.

### TB-4, major: the transfer form and the open filters are never checked for axe, 360 px or language (AC-NFR-04, AC-NFR-05, AC-NFR-06)
`packages/ui/.storybook/test-runner.ts` (`postVisit`), `complaint-actions.stories.tsx:218-275`, `complaints.stories.tsx`

- **Why:** the runner checks only the state in which a story ends.
  - Every story with a working transfer or "Send to a unit" form ends with the form closed. The one that ends with it open is the switched-off city, which has no select fields. So "New category", "New district", "No active unit…" and "Choose a new category or district." are never checked.
  - Below 768 px the filters are hidden until "Filters" is pressed. Stories play on a wide page and the runner narrows it afterwards, so the open panel is never measured at 360 px.
  - The rejection form with both field errors is not an end state either.
  - `LongTexts` covers the card only. No list, unit or category has a long name.
- **Fix:** add stories that end in these states: transfer form with an error, rejection form with errors, filters open (press the toggle through the DOM so that `data-open` is set), and a list with long names. Add them to `story-list.spec.ts`.
- Confidence: high.

### TB-5, minor: help says the list does not change by itself, but it does on return to the window (AC-63)
`docs/help/en/complaints-executor.md:14`, `docs/help/en/complaints-view.md:23`, and the same lines in `uk`

- **Why:** `useRefreshOnReturn` reads the list again on window focus (T-13). A reader who switches windows sees it change.
- **Fix:** "The list is updated when you come back to the window or choose **Refresh**." / «Список оновлюється, коли ви повертаєтеся до вікна або натискаєте **Оновити**.»

### TB-6, minor: `StillProcessing` does not show that "Check again" asks again (AC-62)
`complaint-close.stories.tsx:187-189`

- **Why:** `giveUpMs = undefined` has no effect, because `DraftFiles` took the value 1 when the form was opened. After the click only the focus is asserted, never a call of `getMedia`. The unit test does prove `checkAgain`, but the button could be unconnected and the story would pass.
- **Also:** `RefreshedOnRequest` proves that focus and "Refresh" update the list, but would not notice a timer. The story's `QueryClient` also has other defaults than the real one in `session.ts` (`refetchOnWindowFocus`).
- **Fix:** use a give-up time that leaves room for one request, then assert that `getMedia` was called and the file became ready. Export the default query options and use them in `story-kit.tsx`.

### TB-7, minor: gaps in the closing journey (AC-58)
`tests/e2e/src/resolve-complaint.spec.ts:53-81`, `complaint-close.stories.tsx:72-85`

- The journey never asserts progress, processing or that the button is unavailable until both files are ready. It reads only the reason before any file is added.
- In the `Close` story the held `completeUpload` leaves the file in "Uploading", so "Processing" never appears there. No story closes with a video.
- `:81` asserts that the guest does not see the closing comment, but the comment was never shown to exist. Assert it on the staff card first.
- The guest check looks at the first image only, not at both files.

### TB-8, minor: focus rules without a test (AC-NFR-03)
- `useHeadingFocus` runs in `main.tsx` only, so no story covers focus on the heading of a loaded page. E2E-7 covers the card; the list, "Unrouted" and return by "Back to the list" are not covered.
- Escape in a window: `complaint-actions.stories.tsx:182` sends an artificial `cancel` event and asserts only that nothing was sent, not that the window closed or where the focus went.
- "Cancel" in the closing window has no test.

### TB-9, minor: not every form is covered for AC-60, and the guard list is incomplete
- A double click is tested for Take, Reject, Close and Release, not for Transfer. Closing is not tested when the card is 404 after the lost answer.
- `story-list.spec.ts:33` exists to notice deleted stories, but leaves out `TransferAway` (AC-57), `OpenedWithFilters` (AC-50), `Take`, `Rejecting`, both `RefreshedOnRequest` (AC-62), `LateAnswer` and all stories of AC-53.

### TB-10, minor: "without naming a city" cannot fail for that reason
`apps/service-portal/test/contract/complaints.spec.ts:187-205`

- **Why:** the shared file store does pass a `cityId`, and `PortalApi.createUpload` removes it. The test passes a body that never had one, so it stays green if the removal is lost. The real server refuses the extra field; only E2E-7 would notice. `complaint-close.stories.tsx:86-90` has the same comment and also does not check it.
- **Fix:** call `createUpload({ ...body, cityId: CITY })` through a variable and keep the expected request without it.

### TB-11, minor: the card pact leaves out `evidence`
`apps/service-portal/test/contract/complaints.spec.ts:47-58`

- **Why:** the card reads `evidence.length` without a guard, and the contract requires the field, but the pact does not ask for it. `assignee`, `rejection` and `closingComment` are not described either.
- **Fix:** add `evidence`, and one interaction for a closed or rejected complaint.

### TB-12, minor: inexact help texts (AC-63)
- **Transfer needs a comment**, which neither `complaints-executor.md:25` nor `complaints-portal-admin.md:27` says, in both languages. The other rows do mention theirs.
- `complaints-portal-admin.md:30`: "take a unit from them, their complaints return" reads as all complaints. Only those of that unit return, as `staff-management.md` says correctly.
- `complaints-executor.md:48-49`: text and files "are lost" on reload, but the next line says that uploaded files stay for a day. Say that the text is lost and the files are under "Your earlier files".
- Ukrainian wording, for a native reader to confirm:
  - `complaints-executor.md:26` and `complaints-portal-admin.md:28`: «і те, і те» → «і те, і інше».
  - `complaints-portal-admin.md:11`: the title lost "on": «Як надіслати нерозподілені звернення в підрозділ».
  - `complaints-executor.md:35`: «Візьміть звернення в роботу та виконайте її» → «…та виконайте роботу».

The button names in the articles match the interface texts in both languages.

## Fake server, stubs and contract

- The refusals used in the stories and pacts (`VERSION_CONFLICT` 409, `NO_DEPARTMENT` 409 on `districtId`, `FILE_UNAVAILABLE` 404 on `evidenceMediaIds[n]`) match `complaint-service/src/application/problems.ts` and `evidence-checks.ts`.
- One harmless difference: `action-form.spec.ts:67` uses `CATEGORY_DISABLED` with 409; the server answers 422. The code reads only the problem code.
- The gateway stubs are typed by the generated contract types, and I found no contradiction with `api.yaml`.
- `staff-unrouted.spec.ts` sets up its Given, shows the complaint in "Unrouted" before asserting that it is gone, restores the routes in `finally`, and runs after the main API project. If the process is killed in between, the routes of that unit stay deleted in the test stack.

## Recurring class

**SKILL-IMPROVEMENT (proposal, target `developer`).** Class: a test prepares a late or changed condition that never reaches the code. Evidence: `complaint-drafts.stories.tsx:107` (answer nobody waits for) and `complaint-close.stories.tsx:187` (setting changed after it was read). Rule to add: "After arranging a late answer or a changed setting, assert that it was used (the call count went up, or the held request was pending) before asserting that nothing happened."

## Not checked

- No suite was run; whether the stories, pacts and E2E-7 pass is unknown.
- Product code was read only to judge the tests. The other part B report was not read.
- Unchanged specs in the area, the provider side of the pacts and the `api` files outside the scope were not reviewed. For AC-53, the server rule for `actions` was not traced to its unit test.
- The lifetime of photo links ("a few minutes" in `complaints-view.md:31`) was not compared with the setting.
- Ukrainian was read by a non-native reviewer.
- The review took longer than the 10-minute budget, partly because of tool delays.
