# Risk triage: stage1-missed-checks (slice 9d-1)

Date: 2026-12-28, code at `c2acb78`. By reading only: nothing was started, `.env` was not read. Written without `spec.md` or the acceptance criteria. Inputs: `reviews/reconcile.stage1-missed-checks.md` (M-1 to M-8), both BA reports, the risk files of 6b and 8b-2, targeted code reads.

## 1. Tier: Standard, with two conditions

The slice runs checks on finished behaviour. It changes no rule of auth, permissions, personal data or money, no migration and no contract. 6b was Critical because it made those rules; this slice only reads them.

- A repair in `visibility.ts`, `access.ts`, session or sign-out code, or the file links of `media-service` gets the Critical treatment for that point: a test that fails without the fix, an independent review, and a recheck by the security scope.
- The limit "no change of permission" needs one sentence in the spec: restoring a rule that 6b approved is a repair; a different rule goes to the human. Without it, a leak of hidden content could be read as outside the slice.

## 2. Risk labels

| Label             | Applies     | Evidence                                                                                                                                  |
| ----------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `auth`            | yes         | Real decisions seen by every role; old links; second person (6b AC-16, 35, 52, 53)                                                        |
| `pii`             | yes         | Hidden text, photos, video and staff evidence must stay hidden (PRV-02, PRV-04, PRV-06)                                                   |
| `money`           | no          | Nothing billed or metered                                                                                                                 |
| `data-integrity`  | yes, narrow | Two moderators, a rename or disabling under an open form (AC-46; 8b-2 AC-05, 06). The set-up can also damage development data (section 5) |
| `external-input`  | yes         | Reopening reason, hiding comment, reason names, shown on real screens and in emails                                                       |
| `perf`            | no          | No product change planned; see section 3                                                                                                  |
| `ui`              | yes         | Moderation, reopening, subscriber view and reasons page were never walked as a person would                                               |
| `public-contract` | no          | M-4 forbids contract changes                                                                                                              |

## 3. Required specialist passes

| Pass          | Required? | Triggered by              | Focus                                                                                                                                             |
| ------------- | --------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **yes**   | auth, pii, external-input | 3.1. 6b only                                                                                                                                      |
| performance   | **no**    | no `perf` trigger         | 9c measured the public reads and the waiting list with 100,000 complaints (`SPEED.md`). A repair that changes a query or adds a call reopens this |
| accessibility | **yes**   | ui                        | 3.2. 6b in full, 8b-2 narrow                                                                                                                      |

### 3.1 Security

Make every state through the applications, never by script or SQL. A refused command is "not covered", not worked around. Use marker texts in each text, reason and comment.

1. **Every role after real decisions.** Guest, author, subscriber, former subscriber, other resident, executor and controller of the unit, portal admin, portal admin of the other city, platform admin. States: waiting; shown; text hidden; one file hidden; evidence hidden; hidden then shown again; closed, reopened, closed again (at least two rounds); rejected after reopening. Look at screens and at the real answers: public page, object history, similar list, own page, card, subscriber view. Unknown, foreign and rejected give the same 404. Evidence of each round goes only to who may see it.
2. **Old links, real 10 minutes.** Copy links of one hidden file and of evidence before a rejection. Do not move the test clock: `media-service` signs with real time. After 10 minutes each link fails when fetched afresh, and no role except author and staff gets a new one. Note the `Date` header of storage and the host time: after a sleep the container clock can lag, and a link then lives longer.
3. **Cache headers.** By the code, API answers that pass the gateway are `no-store` (`pass-on.ts`), but stored files have no `Cache-Control` (`s3-storage.ts`, `store` and `link`). Read the headers of the API answers and of the file answers. Then open an expired link again **in the browser that loaded it**, and by Back and history: the browser may serve its own copy. This is expected to be a finding; the spec or the human should say its severity before the round. A header added to file links is a change in one service, without contract or permission change.
4. **Second person in the same tab.** R1 views own complaint, a followed rejected one and an object with "Your complaint", starts a reopening reason and a report, signs out; R2 signs in in the same tab and uses Back. Repeat with an expired or ended session instead of "Sign out": that path clears no drafts by itself (they are kept by owner). Repeat with two tabs: `citizen-web` has no `BroadcastChannel`, so the other tab learns of a sign-out only when it asks again. Portal: portal admin signs out during a moderation form, an executor signs in.
5. **Input and traces.** Markup and odd characters in reason and comment shown as text; marker search in browser storage and in the copy's logs.

Not for this pass: 8b-2 (its risk file says no), the permission matrix, events and outbox (covered by tests).

### 3.2 Accessibility

Running screens of the copy, never stories alone. `uk` unless stated.

1. **Whole keyboard walk, 6b** (AC-NFR-03, P1): one unbroken path per role, from sign-in. Portal admin: waiting list, open, each choice, "Show everything", save, refusal because another admin was first, change a decision. Resident: own page, reopen, cancel, send, refusal after the window; subscriber view, unsubscribe; the mark and the object link. Staff: card of a reopened complaint. Every control reachable and named; focus visible, moves to the page heading, returns after "Cancel", goes to the result, never ends on the page body.
2. **200% zoom** (AC-NFR-05): 1280 px window at 200%, every screen and state of 6b spec 4.9, with a 1000-character reason and comment without spaces. No loss, overlap or horizontal scroll. Record how zoom was done; a 640 px viewport is a substitute that has to be named.
3. **axe on the running screens**, WCAG 2.2 A and AA, with the axe-core already installed (nothing downloaded), in each state: loaded, form open, error, result, gallery open. Record the list of screens and states, so "no violations" can be checked. Read names and live messages from the accessibility tree. This is not a screen reader: 6b AC-NFR-04 stays open for 9e.
4. **Reasons page, narrow** (8b-2): page, its dialogs and the link to it; keyboard only; 360 px in `uk` and `en` with 80-character names; each input labelled with its language; errors tied to fields; status not by colour alone; focus after add, disable, enable and the dialog.

## 4. NFR criteria needed

1. **Disclosure.** For the states and roles of 3.1, no screen or answer gives content that the decision hides; a file link fetched afresh fails 10 real minutes after it was made; a second person in the same tab sees nothing of the first.
2. **Operable and readable.** The walks of 3.2 finish by keyboard alone with focus never on the page body; nothing is lost at 200% zoom or, for reasons, at 360 px; axe reports no A or AA violation on the recorded screens and states.
3. **The check harms nothing.** Every copy uses its own databases, broker space, Redis space, buckets and mail server; no development database, bucket, queue or mailbox receives data; only what this run created is removed.

## 5. Risks of the test set-up

The repository has no command for a disposable copy; earlier slices built the tools outside it.

| Risk                                  | Evidence                                                                                                                                                   | Precaution                                                                                                                                                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A copy silently uses development data | Services start with `--env-file-if-exists=../../.env`: each variable not overridden takes the development value                                            | Override all database, broker, Redis, bucket and SMTP addresses; refuse to start if one equals development (`assertSeparate` in `tests/api/stack/env.ts` is the model, but it expects `-api` buckets). Check the live connections before the testers start |
| Shared containers                     | One PostgreSQL, RabbitMQ, Redis, MinIO, ClamAV; one Mailpit on 1025                                                                                        | Own mail server per copy. No `infra:down`, no restart of a container, no Redis flush. A "storage stopped" case is done by stopping a service of the copy                                                                                                   |
| Development map tiles overwritten     | `pnpm env:start` imports and publishes the map                                                                                                             | Do not use it for copies; do not publish to the shared tiles bucket                                                                                                                                                                                        |
| Removing what is not ours             | Earlier runs left `*_acc_*` databases and `msrp-acc-clamav-*` containers                                                                                   | Names with a marker of this run; remove only those; list other leftovers, leave them                                                                                                                                                                       |
| Database connections                  | A full system can open 105, PostgreSQL allows 100; "too many clients" broke earlier runs                                                                   | At most two copies; no `pnpm dev`, test suite or story run beside them; count connections before each wave. A 500 with error 53300 is an environment fault, recorded and repeated                                                                          |
| Two copies at once                    | Cookies are per host, not per port: two copies, or `pnpm dev`, on `localhost` overwrite each other's sessions in one browser                               | One browser per tester, one browser context per person. Start copies one after the other (shared map cache). Three scopes on two copies: two waves; security does not share a copy, its decisions change the others' data                                  |
| Sign-in limits                        | `RATE_LOGIN_IP_MAX=20` in 15 minutes and others in `.env.example`                                                                                          | Own Redis space and raised limits in the copy, recorded; otherwise false refusals                                                                                                                                                                          |
| The computer sleeps                   | System sleep is set to 1 minute and was held off only by another program when read; sleeps broke runs in three earlier slices and left a process on a port | `caffeinate` for the round, stopped by its process id. After a sleep: check ports and processes, repeat the case, restart the link timer                                                                                                                   |
| Test clock                            | Only `complaint-service` uses it                                                                                                                           | Use it for 72 hours and the reopening window; reset it afterwards; never for link expiry                                                                                                                                                                   |
| Code changes under the testers        | Copies run from source; Vite reloads an edited file                                                                                                        | No repair while a round runs. Restart the copy on the fixed code for the recheck                                                                                                                                                                           |
| Old tools and secrets                 | `reviews/acceptance-state/` is untracked and not ignored                                                                                                   | Never commit it; treat old control pages as out of date until a preflight passes. Reasons cannot be deleted: fresh data per copy                                                                                                                           |

## 6. Exploratory charters

1. Explore one complaint with several photos, a video and two closing rounds, with guest, author and subscriber windows left open while a portal admin hides, shows and rejects, using reload, Back, history and saved file addresses, to discover content that stays visible or a note that is no longer true.
2. Explore a family computer with two residents and two tabs, ending sessions by expiry and by another tab, with half-typed reasons and reports, to discover one person's text, mark or complaint shown to the other.
3. Explore moderation of a long queue as a tired portal admin with similar thumbnails and an unplayed video, two admins at once, to discover how easily the wrong item gets published.
4. Explore an executor's rejection while a platform admin renames, disables and adds reasons, on a phone and a slow connection, then read the emails of author and follower, to discover a rejection under a meaning the executor did not choose.
5. Explore the Ukrainian screens, help steps, public notes and emails of moderation, reopening and rejection as a native reader, to discover wording that hints why something is hidden or promises what does not happen. No agent check covers this.

## 7. Still unverified after this slice

Real screen reader and phone (9e), Firefox and WebKit (9d-2), upgrade from 6a (exception M-3), a poor network, several instances. 6b must not be recorded as fully accepted before 9e.
