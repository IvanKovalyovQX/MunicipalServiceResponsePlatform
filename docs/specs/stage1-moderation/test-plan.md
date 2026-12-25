# Test plan: stage1-moderation (delivery 6b)

Tier: critical. Inputs: `acceptance-criteria.md` (62 criteria: AC-01 to AC-56, AC-NFR-01 to AC-NFR-06), `spec.md`, `risk.md`, `docs/app-core/TESTING.md` and the existing tests. Planned only: nothing here has been run and no suite time has been measured.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a second behaviour or a supporting proof elsewhere. Paths are planned unless marked "exists". Test titles start with `stage1-moderation`, the AC-ID and the requirement ID.

| Key | Path | Runs against |
|---|---|---|
| `U-CMP` | `services/complaint-service/src/domain/` | Nothing external |
| `I-CMP` | `services/complaint-service/test/integration/service/moderation/` (new folder, same harness) | In-process app, `TestClock`, real PostgreSQL, RabbitMQ, media-service child; stand-ins |
| `F-CMP` | `services/complaint-service/test/integration/faults/` | As `I-CMP`, plus proxies and child processes. Serial |
| `API` | `tests/api/src/` | Full stack through the gateway |
| `SB-P`, `SB-C`, `SB-UI` | `apps/service-portal/src/`, `apps/citizen-web/src/`, `packages/ui/src/` (`*.stories.tsx`) | Storybook test runner, faked API |
| `E2E` | `tests/e2e/src/` | Real browser, API stack, both web applications |

### Part A: moderation

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Who may list and decide; CSRF, Origin | api | Gateway and service both decide | `API/moderation-access.spec.ts`. Split: matrix, `API/permissions/` (exists, extend) |
| AC-02 | Waiting list: contents, order, fields | integration | Exact set needs own database | `I-CMP/list.spec.ts` |
| AC-03 | Paging, bad parameters, foreign cursor | integration | Query and input parsing | `I-CMP/list.spec.ts`. Split: cursor scope, `U-CMP/staff-cursor.spec.ts` (exists, extend) |
| AC-04 | Show all: public answers and links | api | Decision to downloadable link through gateway and media | `API/moderation.spec.ts` |
| AC-05 | Five combinations, five `content` values (5 is `ALL_FILES`) | integration | Rows, links asked from media, three readers | `I-CMP/visibility.spec.ts`. Split: note table, `U-CMP/visibility.spec.ts` (3.4) |
| AC-06 | Refused bodies | integration | Order of checks over saved state | `I-CMP/input.spec.ts`. Split: rule table, `U-CMP/moderation.spec.ts` |
| AC-07 | Processing file blocks content, not evidence | integration | Real media states and events | `I-CMP/processing.spec.ts` |
| AC-08 | Failed files | integration | As AC-07 | `I-CMP/processing.spec.ts` |
| AC-09 | Decision against a file becoming ready, 20 times | integration | Row barrier, controlled event (2.2) | `I-CMP/races-files.spec.ts` |
| AC-10 | Changes after deciding, in every status | integration | State over a whole life cycle | `I-CMP/changes.spec.ts` |
| AC-11 | Hide and show evidence, comment rules | integration | Saved state, log, answers | `I-CMP/evidence.spec.ts`. Split: code-point counting, `U-CMP/comment.spec.ts` (exists, extend) |
| AC-12 | A decision raises no `version` | integration | Two update statements on one row | `I-CMP/independence.spec.ts` |
| AC-13 | Repeats and two admins | integration | Row barrier; log rows counted | `I-CMP/races-decisions.spec.ts`. Split: "same content" table, `U-CMP/repeat.spec.ts` (exists, extend) |
| AC-14 | Log entry, no event, 6a repeats survive | integration | Log and outbox rows | `I-CMP/log.spec.ts` |
| AC-15 | Log insert fails | integration | SQL trigger in the file's own database | `I-CMP/save-failure.spec.ts` |
| AC-16 | No new link; old link ends | integration | Media links recorded by proxy | `I-CMP/links.spec.ts`: signed expiry is at most 600 s, new links open. The real 10 minutes: acceptance |

### Part A: reopening

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-17 | Effect, log, event, queue | integration | Rows, outbox, list | `I-CMP/reopen.spec.ts`. Split: fields of the command, `U-CMP/transitions.spec.ts` (exists, extend); closed event, `packages/contracts/src/events.spec.ts` |
| AC-18 | Who may reopen; identical 404 | api | Sessions of both kinds, CSRF | `API/reopen-access.spec.ts` |
| AC-19 | Reason and body refusals; emoji | integration | Input to stored text | `I-CMP/reopen-input.spec.ts`. Split: trim, NUL, surrogate, 1000 code points, `U-CMP/transitions.spec.ts` |
| AC-20 | Wrong status, old version | integration | Saved state | `I-CMP/reopen-input.spec.ts`. Split: transition table (exists) |
| AC-21 | Window edges, clock change, fixed end | integration | Stored `reopen_until` and `TestClock` | `I-CMP/reopen-window.spec.ts`. Split: 1 s before, at, after, `U-CMP/transitions.spec.ts` |
| AC-22 | 6a closing uses the present setting | integration | SQL empties the column; catalog stand-in | `I-CMP/reopen-window.spec.ts` |
| AC-23 | Inactive unit, disabled category, city off, transferred | integration | Stand-in sets each case; 1 s city sync, no 2 minutes wait | `I-CMP/reopen-units.spec.ts` |
| AC-24 | Repeats: at once, after take, late, catalog down | integration | Barrier, stand-in, `TestClock` | `I-CMP/reopen-repeats.spec.ts` |
| AC-25 | Old request after a second closing | integration | Full cycle | `I-CMP/reopen-repeats.spec.ts` |
| AC-26 | Lost answer, lost commit, outbox failure | integration | Proxies and SQL trigger | `F-CMP/reopen-faults.spec.ts` |
| AC-27 | Reopen against account deletion, 20 times | integration | Both orders held, then the burst (2.2). | `F-CMP/deletion-reopen.spec.ts`. Split: one burst with real deletions, `API/complaint-deletion.spec.ts` (exists, extend) |
| AC-28 | Catalog down, setting missing, broker down | integration | Time is the behaviour (5 s); proxies, never the shared broker | `F-CMP/reopen-outages.spec.ts` |
| AC-29 | A new closing needs new files | integration | Media ownership and rounds | `I-CMP/reopen-close.spec.ts` |

### Part A: rounds, reads, card, upgrade, non-functional

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-30 | Three rounds on every view, hidden e1 | integration | Exact files per round and viewer | `I-CMP/rounds.spec.ts`. Split: round table, `U-CMP/visibility.spec.ts` |
| AC-31 | More than 100 files | integration | Proxy shows batches of at most 100; rounds seeded with ready photos and videos | `I-CMP/rounds-links.spec.ts`. Also W-04: one batch fails, `filesUnavailable` |
| AC-32 | Public answers identical and closed | api | Real roles and cookies | `API/moderation-public-answers.spec.ts`. Split: schemas, `packages/contracts/src/public-answers.spec.ts` (exists, unchanged) |
| AC-33 | Reason seen by author and staff only | api | Every route and the process logs | `API/reopen-disclosure.spec.ts`. Split: `API/log-scan.spec.ts` |
| AC-34 | Author's marks over the life cycle | integration | State sequence on one complaint | `I-CMP/own-marks.spec.ts`. Split: mark rule, `U-CMP/visibility.spec.ts` |
| AC-35 | Rejected after reopening leaves the public | integration | One service serves every view | `I-CMP/rejected-after-reopen.spec.ts`. Split: similar and page once in `API/reopen-disclosure.spec.ts` |
| AC-36 | Subscriber view, exact fields | integration | Closed answer and marker search | `I-CMP/followed.spec.ts`. Split: closed schema, `packages/contracts` |
| AC-37 | 401, identical 404, city off | api | Sessions and byte comparison | `API/followed-access.spec.ts`. City off only in `I-CMP/followed.spec.ts`: switching a city off would disturb other API tests |
| AC-38 | Unsubscribe, account deletion | api | identity and complaint together | `API/followed-access.spec.ts` |
| AC-39 | Card fields, `canModerate`, `actions` as 6a | integration | Closed schema per role | `I-CMP/card.spec.ts` |
| AC-40 | Matrix; log cannot be changed | api | Every role times new route | `API/permissions/{matrix,permissions.spec}.ts`. Split: `UPDATE` and `DELETE` on real `moderate` and `reopen` entries, `service/log-rules.spec.ts` (exists, extend) |
| AC-41 | Upgrade of an installation | acceptance-only | Needs the volumes of the previous release | 6.3. Split: rows of the old schema, `I-CMP/upgrade-rows.spec.ts` |
| AC-42 | `version`, `reopenUntil`, `canReopen`, city off | integration | `TestClock` around the instant | `I-CMP/own.spec.ts` |
| AC-NFR-01 | Waiting list p95 under 500 ms at 100,000 | acceptance-only | Machine dependent | `tests/perf/complaint-moderation-reads.mjs` (4.3) |
| AC-NFR-02 | No leak in public answers, events, logs | api | Real answers, queue and process logs | `API/moderation-disclosure.spec.ts`; `API/log-scan.spec.ts` |

### Part B: screens

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-43 | Section per role, waiting list | storybook | Menu and page state | `SB-P/moderation/waiting-list.stories.tsx`; `screens/home.stories.tsx` (exists). Split: `access.spec.ts`; 47 h and 48 h (W-07), unit |
| AC-44 | Missing choice, "Show everything", save | storybook | Form state; `play` asserts the fake was not called | `SB-P/moderation/decision-form.stories.tsx`. Both new missing-choice texts, 3.4 |
| AC-45 | Processing; hiding evidence with comment | storybook | As AC-44 | `decision-form.stories.tsx` |
| AC-46 | Version conflict, lost answer, no links | storybook | Fake saves and loses the answer; second call carries the first `moderationVersion` | `decision-form.stories.tsx`. Split: one log entry, AC-13 |
| AC-47 | Public notes, AC-05 (1) to (5), evidence some and all | storybook | Rendering of `notShown` in both languages | `SB-UI/complaints/public-notes.stories.tsx`, `object-complaints.stories.tsx`; `SB-C/complaint-page.stories.tsx`. Split: which value, AC-05 |
| AC-48 | Author's marks | storybook | Flags to words | `SB-C/my-complaints.stories.tsx` |
| AC-49 | Reopen on a phone, foreign browser zone | e2e | See section 3 | `E2E/reopen-journey.spec.ts`. Split: field error and ended state, `SB-C/reopening.stories.tsx`; time format, `packages/ui/src/complaints/dates.spec.ts` (exists, extend) |
| AC-50 | Double click, lost answer, two refusals | storybook | Fake breaks on demand | `SB-C/reopening.stories.tsx`. Split: one reopening on the server, AC-24 and AC-26 |
| AC-51 | Earlier evidence for three readers | storybook | Faked rounds | `SB-C/complaint-page`, `my-complaints`, `SB-P/complaint-card.stories.tsx` |
| AC-52 | Subscriber view, guest signs in and returns | e2e | See section 3 | `E2E/followed-rejected.spec.ts`. Split: three viewers and fields, `SB-C/complaint-page.stories.tsx` |
| AC-53 | "Your complaint", link to object | storybook | Faked pages of `/me/complaints?objectId=` (two pages) | `SB-UI/objects/object-window.stories.tsx`, `SB-C/complaint-wiring.stories.tsx`. Split: mark to own page to map once in E2E-9 |
| AC-54 | "Reopened" and history entries | storybook | Faked card and list | `SB-P/complaint-card.stories.tsx`, `complaints.stories.tsx` |
| AC-55 | Required stories exist and pass axe | storybook | Runner plus list | `story-list.spec.ts` (exists, extend) and all new stories |
| AC-56 | Help articles | acceptance-only | "Steps match the screens" needs a reader | Acceptance. Split: `scripts/help.spec.mjs` (exists, unchanged) |
| AC-NFR-03 | Keyboard and focus | storybook | `play` asserts the focused element | All new stories. Full walk in `uk`: accessibility pass |
| AC-NFR-04 | Announcements, names, axe | storybook | Live regions and axe per story | All new stories. Screen reader: accessibility pass |
| AC-NFR-05 | 360 px, 200% zoom, 1000 characters without spaces | storybook | Runner checks overflow and clipping | Long-text stories for card, own page, forms. Zoom: acceptance |
| AC-NFR-06 | Texts of 4.10 in `uk` and `en` | storybook | Runner fails on the other language | All new stories. Split: 3.4 |

## 2. Placement rules, determinism, helpers

- Rules (decision, window, notes, rounds, repeat, cursor): `unit` as split proofs, and `integration` where the criterion is about saved state. Permissions, identical answers and disclosure: `api`. Screens: `storybook`. Two journeys: `e2e`.
- Contracts, event, pacts and matrix rows come before the code.
- TESTING.md: API-10 gets one case in `API/reopen-access.spec.ts`; API-22 is `API/moderation-disclosure.spec.ts`; API-23 is `API/followed-access.spec.ts`.

### 2.1 Design requirements on the implementation

- The media event handler and the decision are serialised by a lock the test can hold (the complaint row, `risk.md` S1).
- Link batches run through the one media client, so a proxy can count and fail each call.
- The reopening and decision forms keep the first `version` or `moderationVersion` with the content until a definite answer.
- The evidence release job stays callable, as in 6a.

### 2.2 Race and fault tests: proof that the arrangement took effect

A test may claim "nothing happened" only after its positive control passed. "Unchanged" is `h.trace(id)` (or `stored(id)`) equal before and after, plus no new media link call where it matters.

| Case | Arrangement | Proof it took effect, before the negative assertion | Fails if |
|---|---|---|---|
| AC-09, event first | Publish `media.ready` for f3, then decide without f3 | `isProcessed(eventId)` and the row of f3 is `READY`; then 400 | f3 becomes public |
| AC-09, decision first | `h.hold(id)`, send decision, then publish | `waiting(1)`, then `waiting(2)`; only then release: 409, event applied after | 200, or f3 public |
| AC-09, 20 pairs | Both sent without a barrier | All 20 events processed and f3 `READY` in the database; every answer 409 or 400 | Any 200 or any public content |
| AC-13 same request twice; pairs PA-A and PA-A2 | Row barrier | `waiting(2)`; 20 pairs also count one 200 and one 409 each | Two log rows, two winners |
| Decision against take, close, reject, reopen, transfer (S8, AC-12), both orders | Row barrier, second sent after the first is seen waiting | `waiting(2)`; then both effects are in the row and log | One overwrites the other, `version` raised by a decision |
| AC-24 same reopening twice | Row barrier | `waiting(2)` | 409, two entries or events |
| AC-27 both orders | (a) reopen queued on the row, then deletion event; (b) deletion handled, then reopen | (a) `waiting(2)`; (b) `erased_citizen` holds the ID. Then `placesOf()` is empty | ID written back, `CLOSED` not kept after 401 |
| AC-27 burst | 20 authors at once | All 20 deletion events processed; only then `placesOf()` | As above |
| AC-26 lost answer | `HttpFaultProxy` before the service, `discard()` | `arrived()`, and the database already shows `OPEN` | Two entries or events |
| AC-26 lost commit | As `lost-commit.spec.ts` (exists) | The proxy cut the connection (counted) and the row is `OPEN` | Told as saved-not, or done twice |
| AC-15, AC-26 failing insert | SQL trigger that calls `nextval` on a test sequence, then raises | Sequence advanced (it survives rollback) and the answer is 5xx | Row, outbox or public answer changed |
| AC-28 catalog down or setting deleted | Stand-in mode | The stand-in counted the call; 502 within 5 s | Saved, or a built-in value used |
| AC-28 broker down | `TcpProxy` before RabbitMQ, own vhost | Proxy refused a connection and the outbox row is unsent; then up and the event arrives | Event lost or sent twice |
| AC-31, W-04 one batch fails | Proxy fails the second links call | Two calls recorded | Partial links shown |
| AC-24 repeat with catalog down | Stand-in stopped | First reopening succeeded while it was up; a new reopening of another complaint gets 502 | Repeat refused |
| Earlier rounds against cleanup (S3, added) | Media clock past 24 h, release job and media cleanup run by call | The job's run is observed on an aged unsaved file, which is released | Evidence of an earlier round released |

Events that must not exist (a decision): read the queue or outbox only after the `complaint.created` or `complaint.closed` event of the same complaint is there. Markers that must not be in logs or events: first assert that the request with the marker answered 200 and that the log or queue holds the complaint ID.

Each "Fails if" is broken on purpose once before review (`pipeline-eval` seeds).

### 2.3 Fixtures and helpers to reuse or extend

| Helper (exists) | Change |
|---|---|
| `test/integration/harness.ts` | `decide`, `reopen`; `trace()` also reads `complaint_media`; broker proxy option. `hold()`, `waiting()`, `age`, `publish`, `isProcessed`, `placesOf` reused |
| `client.ts`, `stand-ins.ts` | New routes with schema check; settings `reopenWindowHours` changeable and removable |
| `test/fixture/complaint-fixture.ts` | `reopen` by the domain, for resident-view tests only. Decisions are made through the route, never by SQL in new tests |
| `packages/test-kit` `HttpFaultProxy`, `TcpProxy` | Unchanged |
| `tests/api/src/fixtures/{complaints,staff-work,people,media}.ts` | `decide`, `reopen`; `note()` kinds for the reopening reason and hiding comment |
| `apps/*/src/story-kit.tsx`, `complaints/story-kit.tsx` | Data and fakes for new fields; invented typed text added to `TYPED_DATA` of `packages/ui/.storybook/test-runner.ts` |

No test waits for a criterion's wall time: "2 minutes" is the 1 s sync, "1 minute" is a poll limit, "8 days" and "168 hours" are `TestClock`, "10 minutes" is the signed expiry.

### 2.4 Scenarios of `risk.md` 2

"Added" means a supporting test without a criterion.

| Risk | Test that catches it |
|---|---|
| S1 ready after decision | AC-07, AC-09, both barrier orders |
| S2 hidden content by another path | AC-05, AC-30, AC-32, AC-NFR-02; proxy check that no link of a hidden file is asked |
| S3 wrong or released round | AC-29, AC-30, AC-35. Added: release job and cleanup (2.2) |
| S4 more than 100 files | AC-31. Added: 101 and 200 boundaries of batching, unit; failing batch |
| S5 rejected still public | AC-35, AC-37 |
| S6 late or repeated reopen | AC-24, AC-25, AC-26 |
| S7 deletion | AC-27, AC-38 |
| S8 overwrite | AC-12, AC-13. Added: decision against each action (2.2). Added: unit, no `version` key in the `moderate` payload (C-5) |
| S9 text in events or logs | AC-NFR-02, AC-33, event snapshot |
| S10 moving end | AC-21, AC-22. Added: migration writes no `reopen_until` (upgrade rows) |
| D1, D2 decision scope and foreign IDs | AC-01, AC-06, AC-11, AC-40 |
| D3, D4 | AC-18, AC-36, AC-37 |
| D5 mark or data for the next person | AC-53. Added: sign out, sign in as another, Back, in `SB-C/complaint-wiring.stories.tsx` (SI-5) |
| D6 | AC-32, AC-34, AC-36 |
| I1 untrue note | AC-05, AC-47, 3.4 table |
| I2 second moderator | AC-13, AC-46 |
| I3 paged mark | AC-53 with two pages |
| I4, I5 | AC-23, AC-17, AC-28 |
| I6 portal 500 or wrong history | AC-14, AC-54. Added: `toChangeEvent` for both actions, `staffRefusal` for the new code |
| E1 upgrade | AC-41, 6.3 |
| E2 focus | AC-NFR-03 |
| E3 session ends while typing | Added: expiry stories for both forms, kept per person as `complaint-drafts.stories.tsx` (SI-6) |

### 2.5 Contracts and matrix

- `packages/contracts` first: routes, closed schemas, `complaint.reopened.v1`, `REOPEN_WINDOW_EXPIRED`; then `check:generated`. OpenAPI diff shows additions and new enum values only.
- Pacts: gateway to complaint (four routes); `service-portal` and `citizen-web` to gateway (new and widened answers). No internal contract changes. Run once from a tree without `pacts/`.
- Matrix: four new operations with every role, own city, other city, unknown ID; targets "followed and rejected", own closed complaint, other author's complaint.

## 3. Test details

### 3.1 E2E budget: 2 new tests (15 now, 17 after)

Only these two may go to `playwright-test-planner` / `-generator`. All other existing journeys are regression.

| Test | Journey | Why an API test is not enough |
|---|---|---|
| E2E-8 `E2E/reopen-journey.spec.ts` | Closed complaint prepared by API. PA-A decides in the portal and hides e1 with a comment; a guest sees the note; R1 at 360 px, browser zone `America/New_York`, sees the end in Kyiv time and reopens; EX1 closes with a new photo from the portal; the guest sees new and earlier evidence | Three applications and two sessions, real signed links after hiding, the browser's time zone, and each page showing the state the previous step left |
| E2E-9 `E2E/followed-rejected.spec.ts` | R2 follows, staff reject by API. A guest opens the public address, signs in from the page, lands on the view, unsubscribes and then sees not-found. R1's "Your complaint" mark in the object window leads to the own page and the object link to the map | The sign-in return path, cookie, router, cached answers and the map exist only in a browser |

### 3.2 Existing tests that change

No assertion is removed or weakened without an equal or stronger one in the same change. No locked behaviour of steps 5 and 6a changes (spec 3.5).

| Existing test or file | Why | What keeps it strict |
|---|---|---|
| `domain/visibility.spec.ts:57` "HIS-04: only a closed complaint has evidence" | D-07 | Retitled to D-07: a reopened complaint has no current `evidence`, and its earlier round lists exactly the ready, not hidden files; unprocessed and hidden ones stay out |
| Same file, other tables | New return shape (rounds, notes) | Exact ID lists kept; "evidence of another closing" must not appear as current |
| `domain/transitions.spec.ts` reopening, closing | End comes from `reopenUntil`; reason rules | Same edges on the stored end, plus the case without one; unit and category unchanged asserted |
| `domain/fixtures.ts` | New fields | Data only |
| `service/staff/upgrade-rows.spec.ts` | It deletes "the latest migration", which will be the 6b one | Rewinds both migrations (6b columns and index too); expected rows add `moderation_version: 0`, `reopen_until: null`; all 6a assertions stay. A new 6b case starts from the 6a schema |
| `contracts/events.spec.ts` and `__snapshots__` | New event | Snapshot diff is one added entry only; new accept case; refuse reason and resident ID; queue bindings unchanged |
| `contracts/public-answers.spec.ts` | Not changed | The forbidden-name pattern stays; the followed schema gets its own closed test |
| `api-gateway/src/app.spec.ts`, `test/contract/complaint-stub.ts`, pacts | New routes | Staff `reopen` stays in the list of addresses that do not exist (line 361) |
| `API/gateway-bypass.spec.ts` | `COMPLAINT_PATHS` gains four routes; `toHaveLength(17)` becomes 21 | Exact count |
| `API/permissions/{matrix,permissions.spec}.ts` | New rows and target | `completeness.spec.ts` unchanged |
| `API/log-scan.spec.ts` | New kinds: reopening reason, hiding comment | Exact file list; each new kind must have at least one value |
| `i18n/complaint-texts.spec.ts` | New row for 4.10 (namespaces `moderation`, `reopening`, `visibility`), including "The files are not shown." and the new missing-choice text | Existing rows unchanged |
| `service-portal/src/access.spec.ts`, `screens/home.stories.tsx` | Menu gains "Moderation" for the portal admin; return path `/moderation` | Exact lists per role; foreign addresses still go to `/` |
| `complaint-page.stories.tsx` `NotFound` | Guest sentence added | Guest: both texts; resident: not-found only |
| Story kits, consumer pacts of both applications | New required fields | Data added; assertions kept |
| `story-list.spec.ts` | 6b stories | Lists only grow |
| `tests/e2e/playwright.config.ts` comment | Counts journeys | No setting changes |

`service/visibility.spec.ts` keeps its assertions; the step 5 hidden-text sentence stays for waiting complaints.

### 3.3 Migration

Covered by `upgrade-rows.spec.ts` and 6.3. Added assertions: the partial index exists and the waiting-list plan uses it (acceptance, `EXPLAIN`).

### 3.4 Approved texts and notes

| What | Test |
|---|---|
| All texts of spec 4.10, `en` and `uk` | `complaint-texts.spec.ts` row: every cell found, no other key in the three namespaces |
| `content`: `ALL`, `DESCRIPTION`, `FILES`, `ALL_FILES`, `DESCRIPTION_AND_FILES`, absent; `evidence`: `SOME`, `ALL` | `U-CMP/visibility.spec.ts` table over text x files (shown, hidden, failed, processing) x evidence. Includes: text shown and all files hidden with one failed is `ALL_FILES`; only failed or no files gives no note; waiting has no `content` |
| Each note on page, history and similar | `public-notes.stories.tsx`, one story per value, asserting the exact sentence in the story's language and that no other note shows; similar shows the content note only |
| "The files are not shown." | Story for `ALL_FILES` with the description visible |
| Missing choice: "Choose “Show” or “Hide” for the description and every file." / «Виберіть «Показувати» або «Приховати» для опису та кожного файлу.» | `decision-form.stories.tsx` (error at its field, nothing sent) and the i18n row |

## 4. Test data, environment, order

### 4.1 Data and environment

- Each test creates its own accounts, units, complaints and files with a unique marker and deletes only what it created. New markers: `MARKER-9001` (reason), `MARKER-7777` (rejection comment), plus one for the hiding comment.
- SQL in `API` follows the test conditions: `catalog`, `geo`, `media`, and in `complaint` only emptying `reopen_until`. No run against a shared environment. No new dependency or database pool.
- Shared PostgreSQL, RabbitMQ, MinIO and ClamAV are never stopped; outages use proxies.

### 4.2 What may run together

| Suites | Together? |
|---|---|
| Unit, lint, typecheck | Yes, with anything |
| complaint-service integration (`service`, then `faults`) | Alone: nothing else beside it |
| Other integration suites, Storybook | One at a time |
| `API` and `E2E` | Never beside each other (same ports and databases) |
| `I-CMP` files / `F-CMP` files | At most 4 at once / one at a time |

Complaint integration grows by about 25 files; record durations on the first run, split into two CI jobs if needed, never skip.

### 4.3 Load script

`tests/perf/complaint-moderation-reads.mjs`, reusing `complaint-data.mjs` (`connect`, `build`, `save`, `measure`); disposable database only.

- Seed: 100,000 complaints of city A, all `PENDING`: 50,000 `OPEN`, 10,000 `IN_PROGRESS`, 40,000 `CLOSED`, none rejected; some unrouted; a known share with a `PROCESSING` file. Print the counts and fail if they differ.
- Measure: page 1 and page 10 of `GET /staff/moderation` as PA-A, 200 requests each, 10 at a time; all 200, p95 under 500 ms. Before measuring, assert 50 items, page 10 reached through nine cursors, both values of `filesProcessing` seen.
- Recorded, not gating (`risk.md` 3.2, SI-7): 99% decided (decisions built by the domain, not by hand SQL); `EXPLAIN` of both; 10 parallel decisions and reopenings beside list reads; public page, own page, card and history with 1, 3 and 20 rounds; migration time on this volume. State machine size and power source; search service logs for refused connections.

### 4.4 Order

**Part A:** contracts and event, pacts, matrix rows; domain and unit tests; migration and upgrade rows; harness; decisions and list; reopening; rounds and reads; races and faults; gateway, `API`, log scan; load script.

**Part B:** shared components with stories; texts and i18n spec; portal; resident screens; help; E2E-8 and E2E-9.

## 5. Regression scope and review

Gate before each hand-off, ordered as in 4.2: `lint`, `typecheck`, `test:unit`, `test:contract`, `test:integration`, `test:api`, `test:storybook`, `test:e2e`, `build`, `check:generated`.

| Existing behaviour | Guard |
|---|---|
| Public history, public and own page | `service/{visibility,history,own,similar,snapshots}.spec.ts`, `complaints-public.spec.ts` |
| Staff card, list, actions, closing (now writes `reopen_until`), evidence release | `service/staff/*`, `F-CMP/close-*`, staff stories and pacts |
| Submission, file events | `F-CMP` submission files, `media-events`, `processing-files` |
| Account deletion, subscriptions, sign-out cache | `deletion-*`, `account-events`, `subscriptions`, `complaint-deletion.spec.ts`, sign-in stories |
| Uploads and links | `media` suites, E2E journeys |
| Staff reads at volume | `tests/perf/complaint-staff-reads.mjs` rerun at acceptance |

**Review part A** (after its gate without Storybook changes; `code-reviewer`): domain, migration, routes, permissions, race tests and the seeded breaks of 2.2; contracts additive. Part B starts after its findings are fixed.

**Review part B** (after the full gate): screens, texts, stories, focus, E2E; any part A file touched again is re-reviewed.

## 6. Acceptance, specialist passes, upgrade

### 6.1 Checked by hand

- AC-41, AC-56, AC-NFR-01.
- The real 10 minutes for an old link (AC-16, AC-35) and cache headers of file answers.
- Screen reader in `uk`, full keyboard walk, 200% zoom, a real phone on a poor network.
- Portal and site pages loaded before the upgrade, used after it.
- `risk.md` 6 charters. Not verifiable here: `risk.md` 7.

### 6.2 Acceptance passes and their data

Disposable stack, cities A and B and everything in the test conditions; staff EX1, EX2, EX3, CO-A, PA-A, PA-A2, PA-B, PL with 2FA; residents R1 to R3; credentials from environment variables. One stack copy per tester, started one after another, connections counted first.

| Pass | Scope | Data |
|---|---|---|
| `tester-a` | Part A, AC-01 to AC-42, through the API | A script creating W and C through the routes; the states of AC-05 (1) to (5); photos, a video, a damaged file; a way to stop the scanner, SQL per the test conditions, test clock, fault proxy, queue reader |
| `tester-b` | Part B, AC-43 to AC-56, NFR-05, NFR-06, through the screens | O1 with complaints submitted 3 and 72 hours ago (by test clock), one processing, one closed and reopened twice, one rejected and followed by R2; `uk` and `en`; phone or emulation |
| security | `risk.md` 3.1 | State x viewer x route, markers in every text, a second city. Send only named project credentials |
| performance | `risk.md` 3.2 | 4.3 |
| accessibility | `risk.md` 3.3 | All screens and states, both languages |

Decided data is made through the routes or seed code. If the guard hook refuses a command, report it as not covered; do not work around it.

### 6.3 Upgrade from commit 9eb5557

`9eb5557` differs from `8c279c4` (named in `risk.md`) in documents only. Start it with its own `.env`; create every status, one closed and followed, one rejected, one unrouted, a failed and a processing file, an unfinished submission and closing attempt, unsent outbox rows; record counts, log, public and own answers. Then `pnpm env:start` of the new version twice, no volume deleted. Check AC-41, and also: nothing dead-lettered, a repeated 6a action still succeeds, the second start changes nothing.

## 7. Gaps and SPEC-ISSUEs

Not automated: "10 minutes" as wall time (signed expiry only), AC-41 on real volumes, AC-56 match with screens, AC-NFR-01, screen reader and zoom.

Found while planning and settled before the approval:

| ID | Issue | Result |
|---|---|---|
| SI-1 | Reopening against account deletion can also answer 404 | AC-27 allows it |
| SI-2 | Evidence may be visible beside the B-19 sentence | AC-47 says "file of the resident" |
| SI-3 | A failing batch of links | Added to AC-31 |
| SI-4 | Evidence of earlier closings against release job and cleanup | Added to AC-30 |
| SI-5 | Another person in the same tab | Added to AC-53 |
| SI-6 | Session ending while something is typed | Added to AC-46 and AC-50 |
| SI-7 | Sparse waiting list, many rounds and connections under load | Measured and recorded in the performance pass, no limit |

## 8. Totals

| Layer | Criteria |
|---|---|
| unit | 0 (split proofs only) |
| integration | 33 |
| contract | 0 (pacts and schema tests support, 2.5) |
| api | 9 |
| storybook | 15 |
| e2e | 2 |
| acceptance-only | 3 |
| **Total** | **62** (part A 44, part B 18) |

E2E budget: 2 new tests (E2E-8, E2E-9); 15 now, 17 after.
