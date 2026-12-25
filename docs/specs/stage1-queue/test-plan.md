# Test plan: stage1-queue (delivery 6a)

Tier: critical. Inputs: `acceptance-criteria.md` (74 criteria: AC-01 to AC-68, AC-NFR-01 to AC-NFR-06), `spec.md`, `risk.md`, `docs/app-core/TESTING.md` and the existing tests. Planned only: nothing here has been run and no suite time has been measured.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a second behaviour or a supporting proof elsewhere. Paths are planned unless marked "exists". Test titles start with the AC-ID and requirement ID.

| Key | Path | Runs against |
|---|---|---|
| `U-CMP` | `services/complaint-service/src/` | Nothing external |
| `I-CMP` | `services/complaint-service/test/integration/service/staff/` | In-process app, `TestClock`; real PostgreSQL (database per file), RabbitMQ (vhost per file), real media-service child; stand-ins for geo, catalog, identity |
| `F-CMP` | `services/complaint-service/test/integration/faults/` | As `I-CMP`, service as a child process (`kill -9`) or behind `HttpFaultProxy`. Serial |
| `I-ID`, `I-CAT`, `I-MED`, `I-GW` | `services/{identity,catalog,media}-service/test/integration/`, `services/api-gateway/test/integration/` | As today |
| `API` | `tests/api/src/` | Full stack through the gateway |
| `SB` | `apps/service-portal/src/screens/*.stories.tsx`, `packages/ui/src/**/*.stories.tsx` | Storybook test runner, faked API functions |
| `E2E` | `tests/e2e/src/` | Real browser, API stack, both web applications |

### Part A: access, list, card (service)

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Guest and resident get 401 on every staff route | api | Gateway and service both decide (ROLE-02) | `API/permissions/permissions.spec.ts` (exists, extend); `API/staff-complaints-access.spec.ts` |
| AC-02 | Controller and admins: 403 on forbidden actions, also unknown ID | api | Authorization through the public API | As AC-01 |
| AC-03 | Outside unit or city: 404 equal to unknown ID | api | Real roles, units and cities; bodies compared | `API/staff-complaints-access.spec.ts`. Split: every role against every action, `API/permissions/permissions.spec.ts` |
| AC-04 | Colleague cannot touch work in progress | api | ROLE-05 as a server permission | Matrix target "colleague's complaint". Split: rule, `U-CMP/domain/transitions.spec.ts` |
| AC-05 | No version, extra field, no CSRF, foreign Origin | api | CSRF and Origin are gateway rules | `API/staff-complaints-access.spec.ts` |
| AC-06 | List scope per role | integration | Exact sets need a database of their own | `I-CMP/list-scope.spec.ts` |
| AC-07 | Priority first, oldest first, paging by 2 | integration | SQL order and cursor | `I-CMP/list-order.spec.ts` |
| AC-08 | Every filter, Kyiv days, `mine` | integration | Query over rows; `TestClock` sets 23:30 and 00:30 | `I-CMP/list-filters.spec.ts`. Split: day bounds over both clock changes, `U-CMP/domain/local-day.spec.ts` |
| AC-09 | Bad parameters and platform admin without `cityId` 400, 403, empty | integration | Input parsing per role | `I-CMP/list-input.spec.ts`. Split: cursor scope (role, city, units, filters), `U-CMP/domain/staff-cursor.spec.ts` |
| AC-10 | `unrouted=true` | integration | Query | `I-CMP/list-filters.spec.ts` |
| AC-11 | Card fields, `actions` per role, no author data | integration | Closed schema and marker search on real rows and links | `I-CMP/card.spec.ts`. Split: `actions` table, `U-CMP/domain/actions.spec.ts` |
| AC-12 | History with staff names and comments | api | Names come from identity over a new call (D-08) | `API/staff-history.spec.ts`. Split: names route, AC-65; pacts 2.5 |
| AC-13 | Card and list degrade with identity, media, catalog down | integration | Outages by proxy and stand-ins, 5 s limit | `I-CMP/card-degraded.spec.ts` |
| AC-65 | Names call: one credential, 100 IDs, not through the gateway | api | Real ports and gateway paths | `API/gateway-bypass.spec.ts` (exists, extend). Split: answer fields, 101 IDs, each credential, `I-ID/staff-names.spec.ts` |

### Part A: take, release, transfer, reject

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-14 | Take: answer, log, event with exact fields | integration | Rows and outbox | `I-CMP/take.spec.ts`. Split: closed event schema, `packages/contracts/src/events.spec.ts` |
| AC-15 | Two executors, one wins, 20 times | integration | Row-lock barrier (2.2) | `I-CMP/races-take.spec.ts`. Split: API-03, one pair, `API/staff-actions.spec.ts` |
| AC-16 | Same request twice at once and again: 200, one effect | integration | Barrier; rows and events counted | `I-CMP/repeats-actions.spec.ts` |
| AC-17 | Other content or old version: 409 | integration | Saved log is compared | `I-CMP/repeats-actions.spec.ts`. Split: "same content" table, `U-CMP/domain/repeat.spec.ts` |
| AC-18 | Release and return, comment rules | integration | Log actions and events | `I-CMP/release.spec.ts`. Split: `return` command, `U-CMP` |
| AC-19 | Closed or rejected: every action 409; return of a waiting or unrouted one 409 | unit | State transitions | `U-CMP/domain/transitions.spec.ts` (exists, extend). Split: 409 code and unchanged rows, `I-CMP/release.spec.ts` |
| AC-20 | Transfer effects on card, public and own page; old unit 404 | api | Crosses catalog, gateway and three audiences (API-09) | `API/staff-actions.spec.ts` |
| AC-21 | Transfer to another district keeps address | integration | Stored snapshot and filter | `I-CMP/transfer.spec.ts` |
| AC-22 | Refusals of transfer, in order | integration | Stand-in sets each case | `I-CMP/transfer-refusals.spec.ts`. Split: unit of a switched-off district gives no unit, `I-CAT/submission-rules.spec.ts` with 1 s sync |
| AC-23 | Disabled category kept on district change | integration | Rule with catalog data | `I-CMP/transfer.spec.ts` |
| AC-24 | Send an unrouted complaint on | integration | Stand-in removes and restores the route | `I-CMP/transfer.spec.ts`. Split: API-11, `API/staff-actions.spec.ts` |
| AC-25 | Reject: states, own page, public 404 | integration | One service serves all three views | `I-CMP/reject.spec.ts` |
| AC-26 | Reason and comment refusals; enabled reasons only | integration | Stand-in disables a reason or stops | `I-CMP/reject.spec.ts`. Split: public route, `I-CAT/rejection-reasons.spec.ts`, matrix |
| AC-27 | Portal admin transfers and rejects work in progress | unit | Permission rule of the domain | `U-CMP/domain/transitions.spec.ts`. Split: one call each, `I-CMP/transfer.spec.ts` |
| AC-66 | Transfer saved while an action waits; unit lost before the event | integration | Row barrier; the test signs the new assertion and holds back the event | `I-CMP/races-transfer.spec.ts` |
| AC-67 | Log or event cannot be saved: nothing changes; mass return redelivered | integration | SQL trigger in the file's own database | `I-CMP/save-failure-actions.spec.ts` |
| AC-68 | Comment of 1000, 1001, U+0000, lone surrogate | integration | Every action; for closing, no file attached | `I-CMP/comment-limits.spec.ts`. Split: counting rule, `U-CMP/domain/comment.spec.ts`; NUL and surrogate once through the gateway, `API/staff-actions.spec.ts` |

### Part A: close

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-28 | Full closing, public evidence, event, 409 on removal | api | Upload to resolved page (API-01, without email) | `API/staff-close.spec.ts` |
| AC-29 | Evidence required, every file `READY` | integration | Media states are seeded; no scanner to stop | `I-CMP/close-refusals.spec.ts`. Split: rule, `U-CMP`; API-02, `API/staff-close.spec.ts` |
| AC-30 | Foreign, removed, used, unknown file; too many | integration | Real media ownership | `I-CMP/close-refusals.spec.ts` |
| AC-31 | Same close twice, repeats, lost answer | integration | Barrier, proxy before the service, stopped dependencies | `F-CMP/close-repeats.spec.ts` |
| AC-32 | Failure at each step of closing | integration | `kill -9`, proxy, SQL trigger in own database | `F-CMP/close-crash.spec.ts` |
| AC-33 | Colleague closes after a failed attempt | integration | Release job and real media rows | `F-CMP/close-release-job.spec.ts` |
| AC-34 | Held release calls delivered late, twice | integration | Proxy holds; the recorded call is sent again | `F-CMP/close-release-job.spec.ts` |
| AC-35 | Files of an unclosed complaint stay attached, invisible | integration | Record aged by SQL, job run by call | `F-CMP/close-release-job.spec.ts` |
| AC-36 | Return or reject during attach | integration | Attach gate | `F-CMP/close-late-attach.spec.ts` |
| AC-37 | Dependencies down or slow: 502 in 5 s; broker down | integration | Real delays: time is the behaviour | `F-CMP/close-outages.spec.ts` |

### Part A: changed staff, city, account deletion, upgrade, non-functional

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-38 | Block returns complaints in progress | api | identity, broker and complaint together | `API/staff-access-change.spec.ts`. Split: event in the transaction, `I-ID/staff-access-event.spec.ts` |
| AC-39 | Lost unit, role or city | integration | Table of published events (S8) | `I-CMP/staff-access.spec.ts`. Split: rule, `U-CMP/domain/staff-access.spec.ts`; role change publishes, `I-ID`; one unit removed for real, `API/staff-access-change.spec.ts` |
| AC-40 | Added unit or 2FA reset keeps work | integration | Consumer rule | `I-CMP/staff-access.spec.ts`. Split: what 2FA reset publishes, `I-ID` |
| AC-41 | Takes during a block | integration | Both orders held by a barrier (S6) | `I-CMP/races-access.spec.ts`. Split: the burst of 20 with a real block, `API/staff-access-change.spec.ts` |
| AC-42 | Block and unblock delivered in reverse while stopped | integration | Published to `complaint.staff` before start | `I-CMP/staff-access-order.spec.ts` |
| AC-43 | Old block repeated | integration | As AC-42 | `I-CMP/staff-access-order.spec.ts` |
| AC-44 | Staff action signed before a known change: 403 | integration | The test signs the old assertion; no proxy needed | `I-CMP/staff-access.spec.ts`. Split: revision in the assertion, `I-ID`, `packages/service-kit` |
| AC-45 | Switched-off city: all work but transfer | integration | Stand-in and 1 s city sync | `I-CMP/city-off.spec.ts`. Split: rules, reasons and limits still served, `I-CAT`; staff upload accepted, `I-MED` |
| AC-64 | Account deletion during staff actions | integration | Deletion held against each action (S12) | `F-CMP/deletion-staff-actions.spec.ts`. Split: burst with real deletions, `API/complaint-deletion.spec.ts` (exists, extend) |
| AC-46 | Upgrade of an installation | acceptance-only | Needs the previous release's volumes | Acceptance, 6.3. Split: variables, `scripts/env-file.spec.mjs`; migration over rows of the old schema, `I-CMP/upgrade-rows.spec.ts` |
| AC-47 | Access message waits for the new service | integration | Publisher first, then consumer | `I-ID/staff-queue.spec.ts`; `I-CMP/first-start.spec.ts` (exists, extend) |
| AC-NFR-01 | Read p95 under 500 ms at 100,000; no refused database connection | acceptance-only | Machine dependent | `tests/perf/complaint-staff-reads.mjs`; the run also searches service logs for refused connections |
| AC-NFR-02 | No leak to public or resident answers, events, logs | api | Real answers and process logs | `API/staff-disclosure.spec.ts` (guest, R2 and R1's own answers); `API/log-scan.spec.ts` (exists, extend) |

### Part B: screens

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-48 | Sections per role | storybook | Menu and page state | `SB/home.stories.tsx` (exists). Split: `access.spec.ts` (exists, extend) |
| AC-49 | 60 entries, priority, "Show more" | storybook | Faked pages | `SB/complaints.stories.tsx`. Split: server order, AC-07 |
| AC-50 | Filters survive reload, open, Back | storybook | Memory router, mount at the address | `SB/complaints.stories.tsx` |
| AC-51 | Each empty and error state | storybook | Faked failures | `SB/complaints.stories.tsx` |
| AC-52 | Card with map, hidden object | storybook | States | `SB/complaint-card.stories.tsx` |
| AC-53 | Buttons per role and status | storybook | Renders `actions` | `SB/complaint-card.stories.tsx`. Split: who gets which `actions`, `U-CMP/domain/actions.spec.ts` and AC-11 |
| AC-54 | "Already taken" | storybook | Fake answers `VERSION_CONFLICT` | `SB/complaint-actions.stories.tsx` |
| AC-55 | Changed under an open form | storybook | As AC-54 | `SB/complaint-actions.stories.tsx` |
| AC-56 | Rejection form and window | storybook | `play` asserts the fake was not called | `SB/complaint-actions.stories.tsx` |
| AC-57 | Send to a unit; transferred away | storybook | As AC-54 | `SB/complaint-actions.stories.tsx` |
| AC-58 | Resolve with evidence on a phone | e2e | See section 3 | `E2E/resolve-complaint.spec.ts`. Split: disabled button and reasons, `SB/complaint-close.stories.tsx` |
| AC-59 | File problems, retry, earlier files | storybook | Faked upload breaks on demand | `SB/complaint-close.stories.tsx`; `packages/ui` file field stories |
| AC-60 | Double click; lost answer, then the same form sent again | storybook | Fake saves, loses the answer, then serves a card without the action or 404; the second call must carry the first `version` and content | `SB/complaint-actions.stories.tsx`, one story per form and one for Take. Split: one change on the server, AC-16 and AC-31 |
| AC-61 | Unfinished input kept per person; EX2 sees none of it | storybook | `play` reads storage and pages after sign-in | `SB/complaint-drafts.stories.tsx`. Split: `work.tsx` store, unit |
| AC-62 | No timer refresh; stop asking after 10 min | storybook | Injected give-up time, short in the story | `SB/complaint-close.stories.tsx`. Split: 10 minutes default with fake timers, `packages/ui` upload spec |
| AC-63 | Help articles in both languages | acceptance-only | "Steps match the screens" needs a reader | Acceptance. Split: files and their `uk`/`en` pairs exist, `scripts/help.spec.mjs` |
| AC-NFR-03 | Keyboard and focus | storybook | `play` asserts the focused element | All new stories. Split: full keyboard walk in `uk`, accessibility pass |
| AC-NFR-04 | Announcements, names, axe | storybook | Live regions and axe per story | All new stories; `story-list.spec.ts` (exists, extend). Split: VoiceOver or NVDA, accessibility pass |
| AC-NFR-05 | 360 px and 200% zoom | storybook | Runner checks overflow at 360 px; add long-text stories | All new stories. Split: zoom, acceptance |
| AC-NFR-06 | Texts in `uk` and `en`, city time zone | storybook | Runner fails on the other language | All new stories. Split: texts against spec 4.10, `packages/i18n` spec; time zone, `packages/ui/src/complaints/dates.spec.ts` (exists) |

## 2. Placement rules, determinism, helpers

- Transitions, "same content", actions per caller, access rule, cursor scope: `unit`. Queries, locks, attach, release job, consumers, crashes: `integration`. Permissions, cross-service chains, disclosure: `api`. Screens: `storybook`. One journey: `e2e`.
- TESTING.md scenarios API-01, 02, 03, 06, 07, 09, 11 get one case each in `API` (06 and 07 are the matrix). The rest of their variants stay lower.
- Contracts, pacts and matrix rows come before the code.

### 2.1 Design requirements on the implementation

- The release job is callable on an instance (like `recover()`); its ages use database time, so tests age `closing_attempt` rows by SQL.
- `handle(event)` of the staff consumer is callable; timers start only from `main.ts` or a test that asks.
- The portal takes the file-state give-up time (DF-04) as a prop or option with the 10-minute default.
- AC-60, spec 4.8: each action form keeps the `version` it first sent, with its content, until a definite answer. The card read again after an unknown outcome does not replace it, and the form stays mounted and sendable when `actions` no longer offers the action or the card is 404. Take has no form: a re-read card that says "Yours" shows the success result.

### 2.2 Race tests: barriers, no sleeps

Two barriers. **Row barrier** (new helper): one client of the harness pool opens a transaction with `SELECT ... FOR UPDATE` on the complaint, the test sends the requests, waits until `pg_stat_activity` shows the expected number of lock waits in this database, then commits. A count never reached fails the test. **HTTP gate** (exists): `arrived()`, `release()`, `discard()` of `HttpFaultProxy`.

| Race | Barrier | Fails if |
|---|---|---|
| AC-15 two takes | Row; 2 waiters | Two winners, two log rows |
| AC-16 same request twice (each action) | Row; 2 waiters | The second answers 409 |
| AC-31 same close twice | Both attach calls held until both arrived | The loser releases the files or answers an error |
| Two closes, same person, different files (S1, I2) | As AC-31 | Loser is not 409; winner's files are released |
| AC-41 and S6 | (a) take first: take and then the event queue on the row barrier; (b) event first, then take | A complaint stays with the blocked person |
| AC-66 transfer against take, reject, close | Row; transfer queued first | The waiting action is not 404 or 409, or changes something |
| AC-36 | Attach held; delivered after the first release call is seen (rejected run) | No second release; evidence shown |
| AC-64 | Deletion event handled while each action waits on the row, then the reverse order | `author_id` is written back; action is not 200 |
| S4 two release jobs | Release calls held; two instances run the job | A saved file is released; record handled twice badly |

Order of two waiters is fixed by starting the second only after the first is seen waiting. Each "Fails if" is checked once by breaking the code on purpose before review (`pipeline-eval` seeds).

### 2.3 Fixtures and helpers to reuse or extend

| Helper (exists) | Change |
|---|---|
| `complaint-service/test/integration/harness.ts` | Staff actors (role, city, units, revision); row barrier; `publish` of access events; aging of closing attempts; `state()` and `placesOf()` cover `closing_attempt`, `staff_access` |
| `stand-ins.ts` | `CatalogStandIn`: units U1 to U3, routes per category and district, `district` field, reasons, `/internal/cities/{id}/units`; new `IdentityStandIn` (names only) |
| `client.ts` | `staffList`, `card`, `act`, `close`, each checking the response schema |
| `child.ts` | `IDENTITY_SERVICE_URL`, `IDENTITY_COMPLAINT_TOKEN` |
| `test/fixture/complaint-fixture.ts` | Keep for resident-view tests only, never for staff action tests; pass a role to the domain and set `assignee_revision` |
| `packages/test-kit` `HttpFaultProxy`, `TcpProxy` | Unchanged. The second delivery of AC-34 re-sends the recorded body with the media credential |
| `tests/api/src/fixtures/{people,complaints,media}.ts` | Signed-in EX1, EX2, EX3, CO-A, PA-A in units of their own per file; real `take`/`close` through the gateway; video bytes |
| `tests/api/stack/env.ts` | `IDENTITY_COMPLAINT_TOKEN`; recovery stays 1 s and 10 s, catalog and city sync 1 s |
| `apps/service-portal/src/story-kit.tsx` | Complaint data and fakes; add invented typed text to `TYPED_DATA` of `test-runner.ts` |

Speed: no test waits for a criterion's wall time. "2 minutes" becomes 1 s sync with `expect.poll`; "30 s" is a poll limit, not a wait; "60 s later" is delivery after the caller gave up; "passed several times" and "24 hours" are SQL aging or a moved media clock; "10 minutes" is the injected time. Real delays remain only in AC-37. One harness per file, several tests per harness.

### 2.4 Scenarios of `risk.md` 2.1 to 2.4

"Added" means a supporting test without a criterion.

| Risk | Test that catches it, or gap |
|---|---|
| S1 late release takes evidence | AC-33, AC-34, AC-31. Added: two closes with different files; media clock past 24 h plus media cleanup, files still there |
| S2 lost answer read as "not saved" | AC-32. Added: commit done, answer lost, in `F-CMP/lost-commit.spec.ts` (exists, extend) |
| S3 evidence rows before saving | AC-32, AC-33 (public, own and staff views) |
| S4 release chosen from an old read | Added: two job instances (2.2) |
| S5 `media.ready` between attach and save | AC-29 (only `READY` is attached). Added: event held at the attach answer in `F-CMP/event-race.spec.ts` (exists, extend) |
| S6 blocked person keeps a take | AC-41, both orders |
| S7 reversed block and unblock | AC-42, AC-43. Added: older role event after a newer one |
| S8 wrong release on access change | AC-39, AC-40 table |
| S9 event lost | AC-47. Added: block, unblock, role change each write the event in one transaction (`I-ID`, outbox trigger fails, staff unchanged) |
| S10 mass release fails half way | AC-67 |
| S11 not one transaction; text in events or logs | AC-67, AC-32, AC-NFR-02 |
| S12 `author_id` restored | AC-64 |
| D1 check before the lock | AC-66 |
| D2 removed executor closes | AC-44, AC-66 |
| D3 different 404 | AC-03. Added: unit filter and `/units` of another city |
| D4 wrong role acts | AC-02, AC-04, AC-53; full matrix role by action by status |
| D5 resident session, CSRF, missing route | AC-01, AC-05; `completeness.spec.ts` (exists) |
| D6 return across cities or by executor; "send on" moves a routed one | AC-03, AC-19, AC-22 |
| D7 names or comments leak | AC-NFR-02 |
| D8 names call | AC-65 |
| D9 links or files outside scope | AC-03, AC-35. Added: IDs sent to media per viewer, recorded by proxy in `I-CMP/card.spec.ts` |
| I1 repeat refused | AC-16, AC-17, AC-31, AC-60. Added: repeat with catalog down for transfer and reject |
| I2 loser releases winner's files | AC-31 barrier |
| I3 over 5 s | AC-37; `F-CMP/time-budget.spec.ts` (exists, extend for close: no save after 4 s) |
| I4 lock or connection held during a call | AC-NFR-01 (acceptance). Added: media delayed, more parallel closings than the pool, a list read still answers; review |
| I5 transfer stores wrong facts | AC-20 to AC-24 assert every stored field |
| I6 catalog outage, built-in values | AC-26, AC-37, AC-45. Added: transfer 502; missing setting 502 for transfer, reject, close |
| I7 comment length, NUL, surrogate | AC-68 |
| I8 files of an abandoned attempt | AC-33, AC-35 |
| I9 list cursor, days, time zones | AC-07 to AC-09. Added: cursor after a unit change; equal submission times; 23 and 25 hour days; platform admin over two time zones |
| E1 existing `.env` | AC-46 (acceptance); `env-file.spec.mjs`; equal tokens refused, `start.spec.ts` |
| E2 `--concurrency` | `scripts/dev-start.spec.mjs` (exists); no new package is planned |
| E3 100 connections | AC-NFR-01 covers the read load at acceptance only. **Gap**: no automated count for test copies and the full gate; suites run as in 4.1, `pg_stat_activity` recorded once during the gate |
| E4 old assertion or old identity | AC-47. Added: assertion without revision 403 |
| E5 focus lost | AC-NFR-03 |
| E6 session ends | AC-61, AC-62. Every staff request extends the session, so "Refresh" and focus reads move the warning with it; no timer sends requests (corrected with the human on 2026-12-25) |
| E7 portal addresses | AC-48, AC-50; `access.spec.ts` return path with filters and card address |

### 2.5 Contracts and matrix

- Pacts: gateway to complaint (staff routes); complaint to identity (names), catalog (`district`, units), media; message pact identity to complaint; `service-portal` to gateway (part B). `turbo.json`: `identity-service#test:contract` already follows complaint; check that complaint's provider run follows `service-portal` through the gateway's order. Run once from a tree without `pacts/`.
- `check:generated`; the OpenAPI diff shows additions and the new enum values only.
- Matrix: every new route with every role; new targets own unit, other unit, other city, colleague's complaint, unknown ID; a valid body and the expected success status per operation.

### 2.6 Existing tests that must change

No assertion is removed or widened without an equal or stronger one in the same change.

| Existing test or file | Why it changes | What keeps it strict |
|---|---|---|
| `complaint-service/src/domain/transitions.spec.ts`: "LIF-05: closes with processed evidence" | Closes with a `PROCESSING` file beside a ready one; now every file must be `READY` (T-2) | The same case expects `EVIDENCE_REQUIRED`; success case with two ready files |
| Same file: table, `COMMANDS`, "a new district alone is enough", transfer and reject cases | New `return` command; transfer refuses no unit and carries the category name; from `IN_PROGRESS` only assignee or portal admin (ROLE-05), so actors need a role | Add the `return` column; no unit expects refusal; colleague expects `FORBIDDEN`; unrouted unchanged pair accepted only with a unit |
| `domain/fixtures.ts` | Actor role | Data only |
| `test/fixture/complaint-fixture.ts`, `service/fixture.spec.ts` | Role in the actor; stricter close | Add the mixed ready and processing refusal |
| `catalog-service/test/integration/submission-rules.spec.ts`, catalog pacts, `provider.spec.ts` | `district` added; units open to the complaint credential (line refusing it must change) | Exact body; identity and complaint each open it, gateway and media stay 401 |
| `API/gateway-bypass.spec.ts` | "submission rules are open to complaint-service only" refuses the complaint token on internal units; new staff and names paths (AC-65) | Units 200 for complaint only; names route 401 for every other token, 404 through the gateway |
| `service-portal/src/access.spec.ts`, `screens/home.stories.tsx` | Menu gains "Complaints" and "Unrouted"; assert `['/']` for executor today | Exact lists per role |
| `service-portal` sign-in return path | Accepts `/complaints...` with filters | Foreign addresses still go to `/` |
| `API/permissions/matrix.ts` | New routes | `completeness.spec.ts` unchanged |
| `API/log-scan.spec.ts` | New token, staff names, staff comments, signed links | Exact file list kept |
| `packages/contracts` `events.spec.ts`, `public-answers.spec.ts` | New events; new public reasons route | Exact keys; route added to the closed list |
| `identity-service` `provider.spec.ts`, `media-queue.spec.ts`, `complaint-queue.spec.ts`, `start.spec.ts` | Relay declares a fourth queue; new credential and pact | Deletion still reaches only its queues; equal tokens refused |
| `complaint-service` `src/settings.spec.ts`, `test/integration/child.ts` | New variables | Missing value refused |
| `api-gateway` pacts, `app.spec.ts`, `complaint-stub.ts` | New routes, `staff` access, `/units` before `/{id}` | Unlisted route stays 404 |
| `citizen-web` upload and file field stories, `story-list.spec.ts`, focus helper | Move to `packages/ui` | Same stories and assertions at the new place |
| `tests/e2e/playwright.config.ts` (comment only) | Says six journeys; there will be seven | No setting changes |

## 3. E2E budget

**One new journey, E2E-7.** Six journeys exist, so there will be seven. A complaint is prepared through the API; EX1 signs in to the portal on a phone-size touch screen (360 px), finds it in the list, opens the card with the map, takes it, adds a photo and a video, waits until ready, confirms; a guest then sees it as resolved with the evidence on `citizen-web`.

An API test is not enough: the upload from the portal's origin to storage with a staff session (CORS, signed form, video), the file picker and processing states against the real pipeline, the card with its map, and the chain portal to public page exist only in a browser. Only this journey may go to `playwright-test-planner` / `-generator`. Transfer, rejection, release, filters and focus stay in `api` and `storybook`. The six existing journeys are regression.

## 4. Test data, environment, order

- Each test creates its own accounts, units where the list is checked, complaints and files with a unique marker, and deletes only what it created. SQL in `API` touches `catalog`, `geo`, `media` rows the test made and `is_priority`; settings and routes change only through stand-ins or a file's own database. No run against a shared environment.
- Shared PostgreSQL, RabbitMQ, MinIO and ClamAV are never stopped or reconfigured. New dependencies: none. No new database pool in product or tests.

### 4.1 What may run together

| Suites | Together? |
|---|---|
| Unit, lint, typecheck | Yes, with anything |
| `API` and contract | Yes |
| Integration and contract | No, one after the other |
| Integration and Storybook | No |
| `API` and `E2E` | No (same ports and databases) |
| Integration and `API` or `E2E` | No |
| `I-CMP` files | At most 4 at once (as today: each has a media child) |
| `F-CMP` files | One at a time, after `I-CMP` |
| complaint integration and another package's | No (root `test:integration` order as today) |

CI: complaint integration grows by about 28 files. Record durations on the first run; if its job exceeds the limit, run `service` and `faults` as two jobs, never skip.

### 4.2 Order

**Part A:** 1. contracts, pacts, matrix rows. 2. domain and unit tests. 3. identity revision, event, names (`I-ID`); catalog and media splits. 4. harness extensions, stand-ins, row barrier. 5. reads. 6. consumer and access races. 7. actions, repeats, save failures, comment limits, transfer races. 8. closing, release job, faults. 9. gateway, `API`, bypass, log scan, environment. Full gate, review.

**Part B:** 1. move file field, upload and focus helper to `packages/ui` with stories (citizen-web tests green first). 2. texts and i18n spec. 3. portal screens with stories, `service-portal` pact, help. 4. E2E-7. Full gate, manual upgrade.

## 5. Regression scope

Before each hand-off: `lint`, `typecheck`, `test:unit`, `test:contract`, `test:integration`, `test:api`, `test:storybook`, `test:e2e`, `build`, `check:generated`, ordered as in 4.1.

| Existing behaviour | Guard |
|---|---|
| Public history, public and own page (first real closings and rejections) | `I-CMP/{visibility,history,own}.spec.ts`, `complaints-public.spec.ts` |
| Submission, recovery, lost answers | All existing `F-CMP` and `repeats`, `concurrency`, `save-failure` |
| Account deletion | `deletion-race`, `account-events`, `complaint-deletion.spec.ts` |
| Block, unblock, role change, sign-in, sessions | Identity suite; access tests of every service (assertion gains a field) |
| Staff upload and resident upload | `media` suites, `citizen-web` tests and stories, E2E-6 |
| Portal menu, routes, drafts, session warning | Portal unit tests and stories |
| Logs, bypass, matrix | `log-scan`, `gateway-bypass`, `completeness` |

## 6. Acceptance, specialist passes, upgrade

### 6.1 Only acceptance can show (gaps) and what testers need

- AC-46, AC-63, AC-NFR-01; screen reader in `uk`, full keyboard walk, browser zoom, the reload warning, a real phone on a poor network, real waits with default intervals, `risk.md` 6 charters.
- To prepare: a disposable stack with cities A and B as in the test conditions; accounts EX1, EX2, EX3, CO-A, PA-A, PA-B, PL, EXB with 2FA codes, residents R1, R2; a script that creates W, P and N through the API; the fault proxy started before `identity-service` and `media-service` with a short how-to; a way to publish to a named queue and read `msrp.events`; photo, video, damaged, wrong-format and too-large files; a phone on the same network or device emulation.
- Credentials come from environment variables, not from the reports.
- One copy of the stack per tester at most, and count connections first: five copies used up the 100 connections in step 5.
- Performance: generator extending `tests/perf/complaint-data.mjs` (100,000 complaints built by the domain, unrouted, priority, 6 files, 100 subscribers, 50 log entries), staff accounts in identity so the card resolves names; machine size stated; service logs searched for refused database connections.

### 6.2 Required passes (local or test stack only)

Security, performance and accessibility (`risk.md` 3).

### 6.3 Upgrade check

On the previous release with waiting complaints (one unrouted), staff accounts and its own `.env`: `pnpm env:start` twice, no volume deleted; old complaints listed, one taken and closed; no dead-lettered message. Also AC-47 with the previous `complaint-service` kept running, and a clean clone.

## 7. SPEC-ISSUEs

All twelve were resolved in the criteria and the specification before approval. None of the criteria was edited by this role.

| ID | Issue | Resolution |
|---|---|---|
| SI-1 | A lost answer could not be resent | AC-60 and spec 4.8: the form keeps its first `version` and stays sendable |
| SI-2 | EX2 had no form on P | AC-61: nothing of EX1's is shown; a form on W is empty |
| SI-3 | No `unitsUnavailable` on the list | Spec 4.5 |
| SI-4 | Resident answers not covered | AC-NFR-02 |
| SI-5 | Platform admin filters without `cityId` | Spec 4.5 and AC-09 |
| SI-6 | "A request" could mean a read | AC-44: a staff action |
| SI-7 | Names call had no criterion | AC-65 |
| SI-8 | Transfer race and lost access | AC-66 |
| SI-9 | Atomicity and mass release | AC-67 |
| SI-10 | Comment limits | AC-68 |
| SI-11 | Return of a waiting or unrouted complaint | AC-19 |
| SI-12 | Database connections | AC-NFR-01 |

## 8. Totals

| Layer | Criteria |
|---|---|
| unit | 2 (more as split proofs) |
| integration | 39 |
| contract | 0 (pacts support, 2.5) |
| api | 11 |
| storybook | 18 |
| e2e | 1 |
| acceptance-only | 3 |
| **Total** | **74** (part A 54, part B 20) |

E2E budget: 1 new journey (E2E-7); six exist, seven after it.
