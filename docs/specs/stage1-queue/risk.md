# Risk triage: stage1-queue, delivery 6a

**Tier:** critical. Written while the spec was being written, without reading it or any acceptance criteria. Based on the reconciliation (X-1, X-2, Q-1 to Q-10, agreed 2026-12-25), both BA reviews, `docs/app-core/app.md` and targeted code reading. Nothing was run.

Scope: everyday staff work on complaints: staff access in `complaint-service`, list and filters, "Unrouted", card with log and staff names, take, release, return by the portal admin, transfer, reject, close with evidence and its recovery, stuck complaints (new staff event), portal screens, help articles. Out: moderation, reopening and the subscriber's view of a rejected complaint (Q-5), all 6b; emails, priority and overdue (step 7); admin panel (step 8).

References: "tech" = `reviews/ba-technical.stage1-queue.md` (C-1 to C-10, T-1 to T-14).

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | First staff routes of `complaint-service`; `AccessKind` in `api/access.ts` has no `staff`; role, city and unit scope; new internal call to identity (Q-8) |
| `pii` | yes | Full text and photos before moderation, staff names, free-text comments in a log that cannot change, evidence public at once |
| `money` | no | Nothing billed or metered |
| `data-integrity` | yes | Irreversible transitions, attach and release for evidence (C-1), concurrency (C-2), migrations in two services |
| `external-input` | yes | Comments, reason codes, IDs, filters, cursor; staff uploads through the step 4 pipeline |
| `perf` | yes | Staff list over up to 100,000 complaints (tech 6), card calls to media, identity and catalog, about 81 of 100 connections spoken for (T-14) |
| `ui` | yes | List, "Unrouted", card with map, action windows, evidence upload, new menu sections |
| `public-contract` | yes | `/staff/complaints*`, four problem codes, new events with closed schemas (C-9), staff event, field in the assertion (T-5) |

## 2. Failure scenarios

"Silent" means no user or log shows it. "Permanent" means it cannot be repaired afterwards.

### 2.1 Silent or permanent

| # | Scenario | Why | Check that should catch it |
|---|---|---|---|
| S1 | A late or recovery release takes the evidence off a closed complaint | Permanent: deleted after 24 h, invariant 1 broken. Every attempt at one closing has the same key (complaint, `EVIDENCE`, `resolutionNo`), see `sameAttachment` | Release only a spent number and never a file in `complaint_media`; delayed release after a successful second attempt; two overlapping closings; then move `Clock` past 24 h |
| S2 | A lost answer of the commit or of attach is read as "not saved" | Permanent, as S1 | Fault at every step of closing, including commit done and answer lost; restart between attach and save |
| S3 | Evidence rows are written before the closing is saved | Disclosure: files of an abandoned attempt become public when a colleague closes with the same number (`provesClosing`) | Abandon attempt of A, close by B with other files, read public, author and staff views |
| S4 | A release chosen from an earlier read runs after the number was spent by another closing | Files of the winning closing detached | Decide under the complaint row lock or prove "spent" first; two instances of recovery |
| S5 | `media.ready` arrives between attach and save; the row stays `PROCESSING` (C-5) | Silent and permanent: the event is marked processed | T-2: every file `READY` before attach; event held at a barrier |
| S6 | A blocked or moved executor keeps a complaint: `take` in flight, event handled before the commit | Silent: nobody else can release or close | Revision checked in `take` under a per-person lock shared with the consumer (T-5); both orders held at a barrier |
| S7 | Block then unblock are delivered in the reverse order, and only the newest revision is kept | Silent: complaints taken before the block are never returned | Decide whether a later unblock keeps them, then test both orders; an older role event after a newer one releases nothing wrongly |
| S8 | An access change releases complaints the person may still hold (unit added, one of several removed) | Work taken away; log and event cannot be undone | Table: role, city, units before and after, against each held complaint |
| S9 | The staff event is lost: the identity relay does not declare `complaint.staff` (`outbox-relay.ts` lists three queues), or `changeRole` publishes outside its transaction | Silent: stuck for ever | Publisher-first start on an upgraded RabbitMQ; event written in the same transaction for block, unblock and role change |
| S10 | Mass release fails half way, event already marked processed | Silent: some complaints stay assigned | Fault after the first of several; redelivery gives one log entry and one event each |
| S11 | Status, log entry and outbox event are not one transaction, or a staff name, comment or reason text enters an event or service log | Permanent in outbox rows kept for stage 2 | Fault between writes; exact schemas; marker search in outbox, queues and service logs |
| S12 | A staff write restores `author_id` after account deletion (all columns written from an earlier read) | Silent and permanent (PRV-07) | Read `FOR UPDATE`; delete the account while each action is held at a barrier |

### 2.2 Authorization and disclosure

| # | Scenario | Check that should catch it |
|---|---|---|
| D1 | Unit, role or city is checked on the row before the lock: an executor acts on a complaint just transferred away | Transfer against take, close and reject in parallel (T-3) |
| D2 | Release and close do not check the current unit or the newest revision (`requireAssignee` checks the person only): a removed executor still closes | Lose the unit with the event held back, then release and close |
| D3 | Another unit's or city's complaint answers differently from an unknown ID, in card, log, files, actions or unit filter (T-8) | Matrix: executor of another unit, controller and admin of another city; same 404 body |
| D4 | A controller or platform admin can act; a colleague transfers or rejects work in progress (Q-4); a portal admin takes or closes | Every role against every action and status, on the server |
| D5 | A resident session is accepted on a staff route, or a staff action without CSRF; a new route is missing from the matrix | Permission matrix and `completeness.spec.ts`, directly and through the gateway |
| D6 | "Return" reachable by an executor, or across cities; "send unrouted on" used to move a routed complaint | Negative cases per command |
| D7 | Staff names, unit, transfer or return comments reach the public page, history or the author's answer | Exact closed schemas and marker search (B-6, B-7) |
| D8 | The new names call returns email or role, accepts any caller or token, or is reachable through the gateway | Bypass test; own credential; only IDs asked, only names answered |
| D9 | Media links asked for IDs outside the caller's scope, or another person's unattached files listed | Table of IDs sent to media per viewer; `GET /staff/media` |

### 2.3 Actions, repeats and data

| # | Scenario | Check that should catch it |
|---|---|---|
| I1 | **An overlapping or late repeat is refused although the first was saved** (step 5 lesson): double click, or retry after 502 or time-out, answers `VERSION_CONFLICT`, `INVALID_TRANSITION` or "file already used" | The spec says what each repeat gets, per action; lost-answer and overlapping tests for every action, close first |
| I2 | The loser of that repeat runs the failure path and releases the winner's files | As S1, with identical requests in parallel |
| I3 | Catalog, attach and commit exceed the gateway's 5 s (`upstream.ts`) | One time budget; slow-dependency test; the card shows the truth on reload |
| I4 | A row lock or pool connection is held during an HTTP call; the pool of 10 runs out | No call inside a transaction (T-1); parallel closings with media slow |
| I5 | Transfer: old `categoryName` kept (C-3); unknown district read as "no route"; disabled category or inactive unit accepted; an unrouted one cannot be sent on | Assert every stored field and each refusal (Q-3); catalog rules tell the cases apart |
| I6 | Catalog outage or a switched-off city: actions use built-in reasons or limits, or staff cannot finish work | Invariant 9; a refusal saves nothing; switched-off city (B-21) |
| I7 | The 1000-character comment limit is counted differently by form, server and database; NUL or lone surrogate fails after attach | Validate before any call; 0, 1, 1000, 1001 with emoji and spaces |
| I8 | Files of an abandoned attempt stay attached: retry with other files, then transfer or rejection | Define what happens to them; the executor is not blocked by 409 |
| I9 | List: cursor reused after filters or units changed; repeats or gaps at equal times; date filter in UTC, not city days; platform admin over several time zones | Cursor scope test; days of 23 and 25 hours; `withoutRepeats` |

### 2.4 Start, upgrade and portal

| # | Scenario | Check that should catch it |
|---|---|---|
| E1 | New identity credential and URL: an existing `.env` lacks them or two tokens are equal, and services refuse to start | `pnpm env:start` on current volumes and on a clean clone |
| E2 | A new shared package with a `dev` script exceeds the `--concurrency` of `pnpm dev` (step 5 lesson) | `scripts/dev-start.spec.mjs` in the gate |
| E3 | Race tests or several application copies use up the 100 database connections (step 5 lesson) | No new pool (T-14); test pools small and closed; count connections in the full gate |
| E4 | Old assertion without revision, or old identity with a new complaint-service | Define the missing value; mixed-version test or an ordered upgrade |
| E5 | **Focus lost** when an action window closes and its button is gone, a list row disappears, or a page finishes loading (step 5 lesson; the portal has no counterpart of `window-focus.ts`) | A story per window and loading state asserting the focused element |
| E6 | The 30-minute session ends during upload or typing: comment or files lost, or given to the next person | `WorkProvider` per staff ID; expiry during each form; refreshing must not keep the session alive (T-13) |
| E7 | Portal sections and card address: `canOpen` and `toPortalPath` know three fixed paths | Each role's menu and deep links; the return path stays inside the portal |

## 3. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, pii, external-input | 3.1 |
| performance | yes | perf, data-integrity | 3.2 |
| accessibility | yes | ui | 3.3 |

### 3.1 Security

Local or test stack only; invented data.

1. D1-D9 on real answers, through the gateway and directly; every role, two units, two cities.
2. Revocation: block and change role while requests are in flight and with a signed-in tab (S6, D2).
3. S11, S12: search logs, outbox and queues for comments, names, text and signed links.
4. Markup in comments and descriptions shown as text in the card, log and resident's page; CSRF on each action; malformed IDs, filters, cursor and body.

Sign-in, 2FA and file decoders: unchanged.

### 3.2 Performance

One machine, with its size and the seeded volume stated (100,000 complaints, tech 6). Not a production capacity claim.

1. NFR-04 (95% of reads under 500 ms): list for each role, with each filter, a rare filter over a whole city, "Unrouted", a late page; query plans and new indexes.
2. Card with a long log and many files: number of calls to media and identity; it opens with identity down.
3. Closing under load and with slow media or catalog against the 5 s limit; connections in use.
4. Residents' reads not worse after the new indexes and tables; portal bundle and lazy map (tech 6).

### 3.3 Accessibility

WCAG 2.2 AA, 360 px, `uk` and `en`.

1. Keyboard and screen reader over take, release, return, transfer, reject and close: focus after each window, after success, refusal and reload (E5).
2. "Somebody else was faster", processing and failed files, the disabled close button with its reason: announced.
3. List and filters at 360 px; priority, status and unit-without-executors marks not by colour alone; a text equivalent for the map.

## 4. Missing NFR criteria

Not compared with `acceptance-criteria.md`. Each needs an `AC-NFR-*` criterion or an explicit waiver.

1. No crash, lost answer, repeat or late release removes evidence of a closed complaint (S1-S4).
2. A repeated action is answered as success or with a clear state, never destructively (I1, I2).
3. A time limit within which the complaints of a blocked or moved executor are free, whatever the event order (S6-S10).
4. Scope and revocation on every route, unknown and foreign alike (D1-D3).
5. No comment, name or text in events or service logs (S11, D7).
6. NFR-04 for staff reads with the volume named; closing within the gateway limit.
7. The card and the actions degrade as agreed with identity, catalog, media or RabbitMQ down.
8. WCAG 2.2 AA including focus, 360 px and both languages on portal screens.
9. An upgrade of an existing installation keeps data and queues and starts with one command.
10. No new database pool; the full gate stays inside the connection limit.

SPEC-ISSUE candidates:

- What an overlapping or late repeat of the same action by the same person gets (I1).
- Block followed by unblock before the first event is handled (S7).
- Fate of the files of an abandoned closing on a complaint that is never closed (I8).
- The portal admin's "return" has no domain command yet: which version and revision rules apply, and may it return an unrouted complaint or one of a disabled unit.
- Personal data typed into permanent comments cannot be erased: a warning on the form, or a waiver.

Noted and accepted risk: evidence is public at once, and hiding it exists only from 6b, so in 6a nobody can take down a photo with a face or a number plate. Acceptable because nothing is released to residents before step 7.

## 5. Regression scope

| Existing behaviour | How it can break | Guard |
|---|---|---|
| Public history, public page, author's page | First real closings and rejections; evidence appears | Closed schemas; complaint API tests |
| Resident submission and recovery | Shared stores, attach port, recovery job | Existing complaint integration and lost-answer tests |
| Account deletion | New writes of complaint rows | S12; `complaint-deletion.spec.ts` |
| Block, unblock, role change | New publishing and revision; `staff.blocked.v1` must stay as it is | Identity suite; upgrade |
| Sign-in and sessions | The assertion gains a field | Access tests of all services |
| Portal | Menu, routes, `WorkProvider`, session warning | Portal tests and stories |
| Shared components and upload | `apps/citizen-web/src/upload.ts` moves to a package; the staff upload route refuses `cityId` | Citizen-web tests, `test:storybook`, e2e |
| Log scan, bypass, matrix | New routes and credential | `log-scan.spec.ts`, `gateway-bypass.spec.ts`, `completeness.spec.ts` |

Run the full gate, `integration`, `contract`, `api`, `storybook` and `e2e` included, plus one manual upgrade.

## 6. Exploratory charters

1. Explore closing from a phone on an interrupted network with large video, double taps and Back, then wait past recovery and 24 hours, to discover vanished evidence or a "failed" message for a closed complaint.
2. Explore one complaint with two executors and an admin in three browsers (take, transfer, reject and return at once), to discover lost comments, misleading messages and work taken unnoticed.
3. Explore blocking, unblocking, moving and re-roling a signed-in executor, also with RabbitMQ or `complaint-service` stopped, to discover stuck or wrongly returned complaints.
4. Explore one complaint as staff, author and guest after transfer, rejection and closing, to discover names, comments or files shown to the wrong reader, and stale category names.
5. Explore the portal path by keyboard and screen reader in Ukrainian with an expired session, a failed file and identity down, to discover lost focus and dead ends that axe does not see.
