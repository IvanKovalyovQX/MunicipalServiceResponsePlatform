# Risk triage: stage1-emails (slice 7a)

Date: 2026-12-25, code at `475f306`. Read-only: nothing was run. Inputs: REQUIREMENTS, `reviews/reconcile.stage1-emails.md` (Q-1 to Q-9, DF-01 to DF-10), both BA reports, targeted code reads. `spec.md` did not exist.

## 1. Tier: Standard stays, with a mandatory security pass

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No rule changes. PRV-01 and PRV-07 stay, and the recipients are those NOT-01 to NOT-03 already require. The two new reads widen what existing service credentials can obtain; this is the closest call and is covered by the security pass |
| Migrates existing data | No, while DF-08 holds (additive) |
| Breaks a contract a deployed consumer uses | No: new bindings and new internal routes. Superseded AC-48 is a locked criterion, not a consumer contract |
| The human asks | No: DF-09 accepts Standard unless raised here |

**The tier becomes Critical if the design rewrites or re-keys existing `delivery` rows.** `delivery.event_id` is the primary key (`drizzle/0000_notification_foundation.sql`), while one closing now needs many emails. A new table or nullable columns are additive. Replacing that key, or backfilling rows, is a migration of existing data: stop and raise the tier.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New internal reads in `complaint-service` and `identity-service`; `AccessGuard` of `complaint-service` accepts only the gateway credential and needs a second kind of caller |
| `pii` | yes | Resident ID, address and language cross services; author and subscriber IDs are stored in `notification-service` (Q-6, PRV-07) |
| `money` | no | No billing or entitlements |
| `data-integrity` | yes | Additive migration (DF-08), one event to many recipients, retries, duplicates (NOT-07) |
| `external-input` | yes, low | Object name and address from the map import enter emails. No new resident or staff free text (Q-5); the reason comes from the list |
| `perf` | yes | Subscribers are unlimited; `Sender` has 4 workers on one table shared with 1-hour account links |
| `ui` | yes, low | New emails in `uk` and `en`, help sentences (Q-8). No application screen |
| `public-contract` | yes, internal | New queue, internal routes, start-up settings (address and credential of `complaint-service`) |

## 3. High risks

| ID | Risk | What the spec or plan must settle |
|---|---|---|
| R-1 | `identity-service` will return any resident's address for an ID. Today its notice routes work only by an email request or access request it created (`internal.controller.ts`) | Only the notification credential; other service credentials, the gateway and a missing credential are refused. Return only address and language. A deleted or unknown account yields no address |
| R-2 | The recipients read links authors and subscribers to a complaint, against PRV-01 if it leaks | Own credential for this route only; that credential opens no other `complaint-service` route; no gateway route; no staff comment, description or number for subscribers in the answer |
| R-3 | A resident ID in a URL or log line, next to `eventId` or complaint ID, identifies the author in logs (PRV-07) | Keep resident IDs out of paths, query strings and logs; extend the log scan to them |
| R-4 | Q-6 says nothing is kept after account deletion, but `notification-service` does not learn of deletion, and retries are hourly after the first hour (`delivery.ts`). Technical default D-3 (erase only when finished) keeps the ID up to 24 h | Either consume `citizen.deleted.v1` and erase at once, or ask the human to accept erasure at the next attempt. Erase on SENT, CANCELLED and FAILED alike |
| R-5 | Wrong role or stale state at send time: a subscriber gets the number or object of a rejected complaint (HIS-07), or "closed" goes out after a reopening (Q-4) | Decide content by recipient role; check `resolutionNo`, subscription and city state (DF-04) before each send |
| R-6 | Retry or redelivery after partial success repeats emails; `event_id` also keys locks, `inHand` and `Message-ID` (`sender.ts`, `smtp-mailer.ts`) | State and `Message-ID` per event and recipient, with a uniqueness constraint; two instances must not send one row twice |
| R-7 | A separate queue (DF-07) alone does not protect account emails: the table and 4 workers stay shared, and each worker holds a row lock across HTTP and SMTP calls | Fair or separate sending lanes; do not call other services inside the broker consumer while it blocks the queue |
| R-8 | Events published before the new queue is bound are dropped silently by the topic exchange; `complaint-service` declares no queue (`start.ts`: `queues: []`) | The publisher declares the complaint queue too, or the rollout order is fixed and documented. An older consumer must not receive the new types |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** (accepted by the human, DF-09) | auth, pii | R-1 to R-5: who can call both reads, gateway bypass, data in logs, tables, queues and dead letters, content per role, links only to allowed origins, escaping of object names in HTML and subject |
| performance | **yes**, narrow | perf | R-7: on the local stack, one closing with many subscribers while a password reset is requested; time of the account email and of the last complaint email; also with `complaint-service` slow or down. Not a load test (SLICES rule 6, slice 9) |
| accessibility | **no** | `ui` is email text only | No screen changes. The existing renderer sets `lang` and uses labelled links; check in template tests and charter 5. NFR-03 stays in slice 9 |

## 5. NFR criteria needed

The BA set already uses 10 to 12 places. These are the two privacy and access places it reserved plus one load bound; if 12 is exceeded, merge the first two rather than dropping either.

1. **Access.** Each new internal read answers only the notification credential; no credential, a wrong or another service's credential and a request through the gateway are refused and reveal nothing.
2. **Data kept and logged.** After any final outcome, and after account deletion (within the time chosen under R-4), no row of `notification-service` links a resident to a complaint; logs, events, queues and tables hold no address, resident ID, reason, comment or complaint text.
3. **Account emails under fan-out.** With one rejection or closing for 200 subscribers waiting, a password-reset email still leaves within 2 minutes. The figure 200 is a proposal; 2 minutes is DF-06.

Recorded as **not in this slice** (to the spec or backlog):
- load test and a delivery time for very large subscriber lists (DF-06 is for normal operation);
- exactly-once after a crash between sending and saving (accepted, D-5);
- metrics or alerts for FAILED emails and dead letters; replay of failed ones;
- production mail setup: SPF, DKIM, bounces, `List-Unsubscribe`;
- rendering in real mail clients and screen reader check (slice 9);
- a limit on the number of subscribers.

## 6. Exploratory charters

1. Explore account deletion with a resident who follows several complaints and authored one, deleting while the mail server is stopped, to discover emails or stored links that survive the deletion.
2. Explore close, reopen and close again with a mail outage and two subscribers (one unsubscribes, one deletes and re-registers with the same address) to discover outdated, doubled or misdirected emails.
3. Explore the emails of one rejected and one closed complaint side by side, as author and as subscriber, signed in, signed out and as another resident, to discover links that end in "not found" or content beyond HIS-07.
4. Explore an upgrade of a stack with waiting account emails and older complaints, starting services one at a time in both orders, to discover lost, dead-lettered or unexpected old emails.
5. Explore the `uk` and `en` emails in the local mail stub, with long, quoted and URL-like object names, images off and plain text only, to discover broken wording, wrong language or dates near midnight, and misleading links.
