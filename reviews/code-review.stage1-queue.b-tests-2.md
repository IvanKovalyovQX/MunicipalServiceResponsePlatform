# Code review: stage1-queue, part B, tests and documents (round 2)

**Verdict: PASS.** 0 blockers, 0 majors, 5 minors open. None of them has to hold the merge.

Target: working tree against HEAD. All four majors of round 1 are resolved. No assertion was weakened, and no skip or retry was added.

SB = `apps/service-portal/src/complaints/`.

## Status of the round 1 findings

| Finding | Status | Evidence |
|---|---|---|
| TB-1 major, "Unrouted" refused for EX1 | **Fixed** | `apps/service-portal/src/complaints-pages.stories.tsx:47-55` opens the real `UnroutedPage` through `Protected` and asserts the text and that no list was requested. `:68-70` are the positive cases for the three other roles, so the refusal can fail. |
| TB-2 major, fields of list and card | **Fixed** | List: SB`complaints.stories.tsx:52-68` (icon, both dates, category, object, district). Card: SB`complaint-card.stories.tsx:82-135`. Comments now differ (`111 / 1` to `444 / 4`), so the rejection comment is really found: SB`complaint-actions.stories.tsx:199-200`, card `:172-181`. |
| TB-3 major, late answer | **Fixed**, two small remarks (N-1, N-2) | SB`complaint-drafts.stories.tsx:107-121`: a second upload is held, and the held call is proved by the call count before the person changes. `src/work.spec.ts:24-45` covers owner, `updated`, `settled` and `claimed`. `LateAnswer` now waits after the rejection. |
| TB-4 major, states never checked by axe, 360 px, language | **Fixed** | Stories that end in the state: `RejectMistakes`, `TransferMistakes` (SB`complaint-actions.stories.tsx:368-387`), `FiltersOpen`, `LongNames` (SB`complaints.stories.tsx:174-209`). All are in `story-list.spec.ts:35`, `:53`. The "No active unit" message is still not an end state, but it uses the same field error as `TransferMistakes`. |
| TB-5 minor, help on refreshing | **Fixed** | `complaints-executor.md:14`, `complaints-view.md:23`, both languages; matches `refresh.ts`. |
| TB-6 minor, "Check again" and refreshing | **Partly** | "Check again" is fixed: SB`complaint-close.stories.tsx:178-195` proves no request before the click and exactly one after it. The part about timers and query defaults is open (N-3). |
| TB-7 minor, closing journey | **Partly** | `tests/e2e/src/resolve-complaint.spec.ts:61-66` checks processing, the reason and the unavailable button; `:77` shows the comment to staff before `:96` says the guest does not see it. The guest check still loads the first image only (N-4). |
| TB-8 minor, focus | **Fixed** | List heading after signing in and after "Back to the list": E2E `:38`, `:84`. Escape closes the window and returns the focus: SB`complaint-actions.stories.tsx:184-187`. "Cancel" in the closing window: SB`complaint-close.stories.tsx:94-97`. |
| TB-9 minor, AC-60 and guard list | **Fixed** | Double click on Transfer: SB`complaint-actions.stories.tsx:242-244`. Closing when the card is gone: SB`complaint-close.stories.tsx:253`. The named stories were added to the guard list; the new `CloseWithoutAnswerAndGone` is not in it (N-5). |
| TB-10 minor, no city in the upload | **Fixed** | `apps/service-portal/test/contract/complaints.spec.ts:212-232` passes a request with `cityId` and expects one without it. |
| TB-11 minor, `evidence` in the pact | **Fixed** | Same file `:52`, and `:121-143` for an ended complaint with evidence, closing comment, rejection and assignee. Provider state: `services/api-gateway/test/contract/complaint-stub.ts:102-106`, `:125`. |
| TB-12 minor, help texts | **Fixed** | Transfer comment, the units sentence, text and files after a reload, and the Ukrainian wording, in both languages. |

## Open findings, all minor

### N-1: `LateAnswer` waits for the code, not for the screen
SB`complaint-drafts.stories.tsx:152-156`

- **Is it unstable?** It cannot fail by accident: with correct code nothing changes, whatever the order. The risk is only a false pass.
- **Why:** the comment says that everything has run before the next task. That holds for the promise handlers, but React may draw the result in a later task. I measured this outside the repository with the installed React 19.3.1 and Chromium, using a handler of the same shape: in 2 of 200 runs the screen was not yet updated after `setTimeout(0)`. A real defect would therefore be caught nearly always, not always.
- **Also:** the story does not assert that `act` was called before the person signs out. If nothing had been sent, it would pass without testing anything.
- **Backing:** `work.spec.ts:41-45` proves the rule for `settled` without any timing, which is why this is minor.
- **Fix:** add `await expect(server.port.act).toHaveBeenCalledOnce()` after the click, and wait two animation frames or a few tens of milliseconds instead of one task. Correct the comment.
- Confidence: high.

### N-2: nothing tests that signing in calls `claim`
`apps/service-portal/src/staff-pages.tsx:44-48`, SB`complaint-drafts.stories.tsx:129-133`

- **Why:** `claimed` has a unit test, but the `Pages` of the story kit do not use `Protected`, so no test runs the call. In `AnotherPerson` the first person starts again only because the second one opened a form.
- **Failure it misses:** without the call, EX1's text and files stay in memory after EX2 signs in, EX2 is warned on leaving the page, and EX1 finds the old form again. EX2 still sees nothing, so AC-61 itself holds.
- **Fix:** a story with `Protected`, or let the story kit call `claim` in the same way and assert that `beforeunload` does not warn EX2.
- Confidence: high.

### N-3: a list that refreshes by a timer would not be noticed (rest of TB-6, AC-62)
SB`complaints.stories.tsx:276-295`, SB`complaint-card.stories.tsx:247-262`, SB`story-kit.tsx` (`QueryClient` in `Pages`)

- **Why:** the call counts are exact, but no time passes between them. The story client also has its own defaults instead of those in `session.ts`, so a `refetchInterval` set there would not reach any story.
- **Fix:** export the default query options and use them in the story kit, and assert that they and the list query set no interval.
- Confidence: high.

### N-4: the guest's video is not opened (rest of TB-7, AC-58)
`tests/e2e/src/resolve-complaint.spec.ts:90-95`

- **Why:** two entries are counted, but only the first image is loaded. A video preview that does not load for a guest would pass.
- **Fix:** run the `naturalWidth` check for every image in the list.
- Confidence: medium.

### N-5: two closing stories are missing from the guard list
`packages/ui/src/complaints/story-list.spec.ts:56-59`

- `CloseWithoutAnswerAndGone` (AC-60) and `FileNoLongerThere` can be deleted unnoticed. Add both.

## New or changed tests

- **`placeOf` and `RESERVED_OBJECTS`** (`tests/api/src/fixtures/complaints.ts:37-40`, `staff-work.ts:50-66`): correct. Both number the active buildings of a city by ID, so `objectNo` 0 to 6 are exactly places 1 to 7, which `placeOf` skips. `objectNo` refuses a higher number, so the overlap cannot come back silently. The assertions of `staff-close.spec.ts` and `staff-disclosure.spec.ts` are strict: exact history and exact event count, and each absence stands beside a proof that the texts exist.
- **"Processing" in E2E-7** (`:62-64`): not a race in practice. The page first asks for the state 1.5 s after an upload ends, so "Processing" is on screen for at least that long.
- **`StillProcessing`**: takes about 1.5 s of real time, with a limit of 5 s. Acceptable.

## Help articles

The three articles say the same in `en` and `uk`, and the button names I compared match the interface texts. The steps match the code: who must write a comment, what is offered when, the 10 minutes, and files of an unfinished closing (spec, line 209). No open finding. The Ukrainian was read by a non-native reviewer.

## Recurring class

The proposal from round 1 for the `developer` skill stands: assert that a held answer was really requested before asserting that nothing happened. `AnotherPerson` now does this (`complaint-drafts.stories.tsx:111`), `LateAnswer` still does not (N-1).

## Checks run

| Check | Result |
|---|---|
| `pnpm --filter service-portal test:unit` | 80 passed |
| `pnpm --filter @msrp/ui test:unit` | 96 passed |
| Typecheck of `service-portal`, `@msrp/ui`, `api-tests`, `e2e-tests` | no errors |
| ESLint on the reviewed folders of the portal, `packages/ui`, API fixtures and E2E | no findings |
| `guard.mjs verify stage1-queue` | criteria intact |

**Not run:** Storybook, contract, API, integration and E2E suites, as instructed. Whether the new stories, pacts and E2E-7 pass is not known from this review.

**Not reviewed:** product code, except where needed to judge a test.
