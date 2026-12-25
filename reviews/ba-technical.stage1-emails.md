# BA technical review: stage1-emails (slice 7a)

Date: 2026-12-25, at commit `475f306`. Read-only: nothing was run. "Verified" below means read in the code.

**Verdict: MINOR QUESTIONS.** Feasible in the present architecture. No requirement contradicts another beyond repair, but the slice needs three services instead of two, and it overturns one locked criterion of step 5 (AC-48). Both need the human.

## 1. Inputs reviewed

- `docs/app-core/`: SLICES 7a, REQUIREMENTS 3.3 to 3.5, 4, 6, NFR-06; ARCHITECTURE 3, 5, 9, 11, 12; TESTING 3, 4; `app.md` invariants.
- `docs/PROJECT-SPECIFICATION.md` 1, 3.6, 7 to 12; `docs/specs/stage1-moderation/spec.md` (6b); deferrals and AC-48 in `docs/specs/stage1-complaints/`.
- Code: all of `services/notification-service/src`; event, notice and internal API contracts in `packages/contracts`; the event, read, subscription, deletion, access and start-up code of `complaint-service`; notices, email requests, internal routes, language and deletion in `identity-service`; the outbox relay in `service-kit`; complaint pages in `citizen-web`; related API, contract and integration tests.

## 2. Requirement to implementation map

| Req | Status | Works today | Missing |
|---|---|---|---|
| NOT-01 received, author | PARTIAL | `complaint.created.v1` is saved with the complaint in one transaction (`postgres-submission-store.ts:174`) | Queue, recipient, template, sending |
| NOT-02 closed, author and subscribers | PARTIAL | `complaint.closed.v1` with `resolutionNo` (`change-event.ts`); `complaint_subscriber`; public page with evidence | The same, plus several recipients per event |
| NOT-03 rejected, with reason | PARTIAL | `complaint.rejected.v1` (`reasonCode`); reason name in `uk` and `en` in `complaint.rejection_name`; subscriber view from 6b | The same. `renderEmail` prints a reason only for `staff-access-rejected` |
| NOT-05 access decision | **IMPLEMENTED** | Event, notice, both templates, both languages; `decision-email.spec.ts`, pact | Nothing. Regression only |
| NOT-06 link | PARTIAL | Pages `/complaints/:id` and `/my-complaints/:id`; allowed link origins checked in `notice.ts` | Which page each recipient gets (C-4) |
| NOT-07 failure, retry, no duplicates | PARTIAL | Outbox; retries for 24 h; one row per event ID; stable `Message-ID`; closing never waits for email | The same guarantees **per recipient** (C-2) |
| NOT-08 language | PARTIAL | `citizen.locale`, set at registration or Google sign-in and updated by the language switch when signed in | A way for `notification-service` to read it by resident ID |

## 3. Feasibility and boundaries

**F-1. Three services are the minimum; no application is needed.** The slice rule is at most 2 services and 1 application.

| Service | Why it cannot be left out |
|---|---|
| `notification-service` | Consumer, several recipients, templates, migration |
| `complaint-service` | Only it knows author, subscribers and reason. Its relay declares no queue (`start.ts`: `queues: []`). It has no internal route: `AccessGuard` accepts only the gateway credential |
| `identity-service` | Only it has address and language. Its two notice routes work by email request or access request ID, never by resident ID |

Putting address, language or recipient IDs into events would avoid a service, but breaks ARCHITECTURE 9, invariant 8 and the closed step 5 rule that events name no resident (`log-scan.spec.ts`, AC-NFR-01).

**F-2. It fits 12 criteria.** NOT-05 needs none of its own beyond regression. Possible set: received; closed for the author; closed for subscribers; rejected for the author; rejected for subscribers; language; mail outage and retry; repeated event; deleted account or unsubscribed; reopened before sending; NFR privacy (logs, events, queues, tables); NFR access to the new internal routes.

**F-3. Existing patterns cover the rest:** outbox, queue declared by both sides, own credential per caller, `410` meaning "do not send", pacts.

**F-4. A database migration is needed** in `notification-service` (C-2). The pipeline file expects "no migration of existing data"; that stays true only if the change is additive.

**F-5. New personal-data path.** `complaint-service` will give author and subscriber IDs to another service for the first time, and `identity-service` will return any resident's address for an ID. The notification credential becomes more powerful. No rule changes, so Standard tier is defensible; a security pass is advisable. `risk-triage` decides.

## 4. Conflicts

| ID | Severity | Conflict | Evidence |
|---|---|---|---|
| C-1 | HIGH | **Locked AC-48 of step 5 says no `complaint.*` event is bound to `notification.events` and no email is sent.** It was right then and is wrong after 7a. Two tests enforce it | `docs/specs/stage1-complaints/acceptance-criteria.md:269`; `tests/api/src/complaint-events.spec.ts`; `packages/contracts/src/events.spec.ts` ("AC-48") |
| C-2 | HIGH | **One event can produce only one email.** `delivery.event_id` is the primary key, and duplicates, locks, `inHand` and `Message-ID` all use it. Closing and rejection have many recipients | `drizzle/0000_notification_foundation.sql`; `postgres-delivery-store.ts`; `sender.ts`; `smtp-mailer.ts` |
| C-3 | HIGH | **Rollout order can lose emails.** The present consumer sends every event type it does not know to the dead-letter queue. If the types are added to `NOTIFICATION_QUEUE`, the relay of `identity-service` binds them too, so a new identity or complaint service beside an old notification service dead-letters them, and nothing replays that queue | `receive-event.ts` ("no email for this type"); `identity-service/.../outbox-relay.ts` |
| C-4 | HIGH | **"The complaint page" is two pages, and one does not work for a rejected complaint's author.** `/complaints/:id` answers 404 for a rejected complaint; the subscriber view needs a subscription, which an author cannot have. The author must get `/my-complaints/:id`; a subscriber cannot open that one. Step 5 left this choice to step 7 | `complaint-reads.ts` (`findPublic`, `followed`, `subscribe`); `complaint-pages.tsx`; step 5 spec, 2.2 |
| C-5 | MEDIUM | **An email can be out of date when it is sent.** Retries last 24 h and the author can reopen at once. A "closed" email would then lead to an open complaint. `resolutionNo` in the event allows a check | `delivery.ts`; `transitions.ts`; `events.ts` |
| C-6 | MEDIUM | **HIS-07 limits the rejection email of a subscriber:** status, category, dates and reason from the list; no comment, text, number or object. The author may see all of it. The two emails cannot share one content | REQUIREMENTS HIS-07; `toFollowedView` |
| C-7 | MEDIUM | **Account deletion (PRV-07) does not reach `notification-service`.** If its rows hold resident IDs, they outlive the account. It holds none today and does not consume `citizen.deleted.v1` | `schema.ts`; ARCHITECTURE 5 and 9 |
| C-8 | MEDIUM | **`EmailTemplate` is shared.** `identity-service` has an exhaustive `Record<EmailTemplate, ...>`, so adding complaint templates to that type breaks its type check, and would let it claim to know them | `notices.ts` (`linksFor`); `internal.yaml:427` |
| C-9 | LOW | The 6b spec defers emails "about a reopening or new evidence" to step 7; REQUIREMENTS 6 has none | `stage1-moderation/spec.md:25` |

## 5. Specification and implementation drift

| Document says | Code | Correct; rely on |
|---|---|---|
| PROJECT-SPECIFICATION 1, 3.6, 11: moderation, reopening and the subscriber view are not built | Built in 6b | Code and the 6b spec. The document predates 6b |
| PROJECT-SPECIFICATION 7 and 11: no queue receives `complaint.*` events, no complaint email | The same | Both agree. 7a changes it |
| PROJECT-SPECIFICATION 7: `complaint.*` event list | Lacks `complaint.reopened.v1` | Code |
| ARCHITECTURE 9: notification consumes created, closed and rejected | Not yet | ARCHITECTURE is the target |
| ARCHITECTURE 5: `delivery` has one row per event | The same | Must be updated by 7a (C-2) |
| TESTING 3: notification has a contract with identity only | The same | Add `complaint-service` as provider, for HTTP and messages |

## 6. Regression risks

1. **Account emails delayed by complaint emails.** One table, 4 workers, oldest first. A closing with many subscribers, or a slow `complaint-service` (5 s per attempt), would hold up password links that live for 1 hour. The number of subscribers has no limit.
2. **Partial sending.** A retry of the whole event after some recipients succeeded would repeat their emails. State must be kept per recipient.
3. **Steps 1 to 6b.** `delivery`, `Sender` and `parseNotice` also carry confirmation, recovery and NOT-05 emails. Their tests must stay unchanged and pass. The closing, rejection and submission transactions need no change.
4. **Start-up settings.** `notification-service` will need the address of, and a credential for, `complaint-service`. `pnpm env:start` adds them; `pnpm dev` alone stops on an old `.env`. Also affected: `.env.example`, the API stack, the secrets list in `log-scan.spec.ts`, `gateway-bypass.spec.ts`.
5. **Tests that count emails.** Residents who submit now get one more. In `tests/api` I found only `complaint-events.spec.ts` affected; `media.spec.ts` uploads without submitting.

**Must respect:** a reason or comment never enters events, logs or the `delivery` table; internal answers are never logged; only `complaint-service` reads its database; old events are not replayed, so earlier complaints get no late "received" email (DF-20 of step 5).

## 7. Questions

**Q-1. Three services instead of two?**
- A (recommended): keep one slice and allow the third service. The identity part is one read route, and there is no application work.
- B: split into 7a-1, emails to authors (NOT-01, author part of NOT-02 and NOT-03), and 7a-2, emails to subscribers. Each is visible to users, but 7a-1 still needs all three services, and `delivery` is likely to be changed twice.
- C: split by service. The first part has no visible result, against the slice plan.

**Q-2. May 7a replace AC-48 of step 5?**
- A (recommended): yes. The human records it as superseded; the locked file stays as it is. The two tests change to the new bindings and keep their other checks (no dead letters, `media.events` untouched).
- B: no. Then NOT-01 to NOT-03 cannot be built.

**Q-3. Which page does the link open?**
- A (recommended): author `/my-complaints/{id}`, subscriber `/complaints/{id}`. Works in every state; the author also finds reopening there, and must be signed in.
- B: `/complaints/{id}` for all. Evidence opens without signing in, but the author of a rejected complaint gets "not found".
- C: B for "closed", A for the rest. Evidence without signing in, at the cost of one extra click to reopen.

**Q-4. The complaint is reopened before the "closed" email leaves?**
- A (recommended): do not send it. The next closing sends its own.
- B: send it anyway. Simpler, but the email is wrong when read.

**Q-5. What does the rejection email contain?**
- A (recommended): the reason from the list for everybody; the author reads the staff comment on the page. No free text by staff leaves by email.
- B: also the comment for the author. More useful at once, but it is free text that may name people. Never for subscribers (HIS-07).

**Q-6. What identifies the complaint in the email?**
- A (recommended): author: number, category, object; subscriber of a closed one: category, object; subscriber of a rejected one: category, submission date.
- B: only category and link for all. The least data, but hard to tell two complaints apart.

**Q-7. Who counts as a subscriber?**
- A (recommended): those subscribed when the event is processed, checked again before each send, so leaving or deleting the account stops an unsent email.
- B: those subscribed at the moment of closing, without a second check. Someone who has left may still get one.

**Q-8. An email about reopening?**
- A (recommended): no. REQUIREMENTS 6 has none, and the next closing sends its own.
- B: yes, for subscribers. That needs a new requirement.

### Technical defaults, unless the human objects

- **D-1.** `notification-service` spreads one event over its recipients and reads them from `complaint-service`; step 5 already deferred a "recipients read" to this step. The alternative, one event per recipient published by `complaint-service`, leaves `delivery` as it is but adds work to the closing transaction and an event that ARCHITECTURE does not have.
- **D-2.** A separate queue for complaint events, as `complaint-service` has one per kind. It removes C-3, and a stuck complaint event cannot hold up account emails. Risk 1 also needs fair sending from the table.
- **D-3.** Resident IDs in `notification-service` are removed once an email is finished (at most 24 h of retries). This answers C-7 without a new consumer.
- **D-4.** Complaint templates get their own type, separate from the notices of identity (C-8).
- **D-5.** The known exception stays: a crash between sending and saving can send a second copy (PROJECT-SPECIFICATION 7). SMTP cannot exclude it.

### Lower-priority notes

- The "received" email may arrive after "closed" following an outage. Harmless.
- If a city is switched off, the public link answers 404; the author's page still works.
- Changing the language while signed out does not change the account, and a failed save is silent (`session.tsx`). "Chosen by the user" should mean the language stored in the account.
- Emails could say that a subscriber can leave on the complaint page. A one-click link would need a token, which NOT-06 forbids.
- No native reader has checked the Ukrainian emails.

## 8. Readiness

**MINOR QUESTIONS.** Q-1 and Q-2 must be answered before the specification. Q-3 to Q-8 can be accepted as recommended.

**Not inspected:** production mail setup (SPF, DKIM, bounces), RabbitMQ behaviour under load, Storybook, `service-portal`, CI beyond a glance, and the other analyst's report.
