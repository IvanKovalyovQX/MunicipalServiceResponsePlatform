# Risk triage: stage2-threshold-email (11e-3)

2026-12-31. Base `3b973ee` with the uncommitted code of 11e-2. **Tier: Critical, confirmed.** `notification-service` can newly read who the controllers of a city are and their address and language (E-1), and gets a new credential for `catalog-service` (E-2). Both change rules of access and of personal data. Both gates are explicit and the security pass is mandatory. The rest (one added migration, a new queue, restore rules) would be Standard on its own.

E-1 to E-12 are recommendations, not decisions. E-1, E-2, E-6 and E-10 need a yes by name at the approval of the criteria.

No test was run. Findings come from reading code and the reports. The specification did not exist yet.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | Two new reads in `identity/.../internal.controller.ts`; `catalog.controller.ts` `allUnits` admits one more caller; sixth catalog credential (E-1, E-2) |
| `pii` | yes | Addresses of staff leave `identity-service` and go to a mail server; `staff_id` is stored while an email waits |
| `money` | no | Nothing of the kind |
| `data-integrity` | yes | Migration, deduplication by `event_id`, one row for each recipient, restore rules (`restored-rows.ts`, `broker.ts`) |
| `external-input` | yes, low | Names of departments and districts, typed by admins, go into subject and HTML; `layOut` escapes the HTML |
| `perf` | yes, low | Units times controllers emails at once (E-3); one more consumer and worker on a pool of 10 (E-9) |
| `ui` | email only | A new email in two languages; no screen changes, one help sentence |
| `public-contract` | yes | Two internal paths, a new required setting `CATALOG_NOTIFICATION_TOKEN`, a queue for `threshold.exceeded.v1`, changed NOT-07 and ANL-05 (E-6) |

## 2. Specialist passes

No pass runs integration tests, browser journeys or browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes, narrow | auth, pii | The new reads and the new credential, see below |
| performance | no | none that a measurement would settle | No page or request path changes. Pool sum: `connections.spec.mjs`. Separate worker and tables: code review and a unit test |
| accessibility | no | none | No screen. Code review checks that the email goes through `layOut` (`lang`, a link with a text label, plain text part) |

**Security focus** (API tests and reading; disposable local stack only)

- Each new read of `identity-service` refuses no credential, a wrong one, and every other service's credential; it has no route through the gateway, with or without `/api/v1`.
- The contact read answers 410 for: other city, other role, blocked, no password set, unknown ID, a resident's ID. No answer lets another city's address out.
- The recipient read returns IDs only, of `ACTIVE` controllers with a password of that city. The contact answer has `no-store` and only address and language.
- `CATALOG_NOTIFICATION_TOKEN` opens the units read and nothing else (not `structure`, not the public routes as gateway); `catalog-service` refuses to start with a value equal to another.
- No address, staff ID, name or credential in any log or error, also for a refused SMTP recipient; no address in `notification` tables; `staff_id` cleared when the email ends, on every end (sent, cancelled, given up, restored).
- The email holds the unit, figures and link only: no complaint, no person, no ID, no token.

## 3. Main risks and the cheap test that catches each

L = likelihood, E = effect (low, mid, high), judged for a build without the care named here. "Review" means the code review: no allowed test reaches it.

| ID | Risk | L / E | What shows it | Cannot be shown |
|---|---|---|---|---|
| R-1 | **The wrong person gets the figures.** Recipient read without city, role, status or password; contact read by person only; the check made once at expansion and not before each attempt | mid / high | API: controller of city B, portal admin, blocked and never-signed-in controller get nothing. Unit: 410 on a later attempt cancels | A change in the instant between the check and the send |
| R-2 | **A lost alert that looks finished.** 410 or an empty list given for a fault (wrong path, mismatch); a 404 of an older `identity-service` taken as "do not send"; a unit missing from the names answer ending the email, or sent with IDs | mid / high | Unit: 404, 5xx, timeout and unreadable answer stay `PENDING`; names not available stays `PENDING`. `analytics` will not send the event again, so nothing repairs it later | Start order on a real update |
| R-3 | **Duplicates.** A repeated event expands again; a failure for one controller resends to another; two notices for one event | low in the pattern / mid | Unit: same `eventId` twice; one recipient fails, the other gets exactly one | Crash between sending and saving (same Message-ID); two instances at once |
| R-4 | **A restore sends old alerts or misses the queue.** `cancelOldEmails` knows three tables, `QUEUES` in `broker.ts` is written by hand, a delivery must take the age of its notice, `OWN_TABLES` must name the new ones | high if forgotten / high | Unit where the backup tool has one; a check that every queue of the contracts is in `QUEUES`. Review: the SQL of `cancelOldEmails` | A real restore |
| R-5 | **Other emails held up.** Alerts put on the account queue or workers, or more than one worker on the complaint pool; a slow `identity` or `catalog` answer occupying it | low / high | Unit: `ComplaintSender` tests unchanged; a failing alert goes to later. `connections.spec.mjs`: 10 and 120. API: complaint and password emails arrive as before | Pool exhaustion with a slow mail server |
| R-6 | **Existing API tests become unstable.** `newestEmail` waits for exactly N emails to an address; the check runs every 5 s over all cities, so a controller of a shared city can get an alert first | high / mid | Full API run, repeated. Select by subject in the fixture; do not loosen a count. New alert tests use their own city and controllers | That no rare order remains |
| R-7 | **Burst at first start or after a repair** (E-3): every unit already above, times every controller | sure / mid | Count the emails on the seeded city and write it in the release note. Accepted by E-3 | The number and the mail provider's limits on a real city |
| R-8 | **Silent nothing.** `analytics-service` still has `queues: []` or starts first and the event is confirmed with no queue; units reported under 11e-2 alone never send; no controller in the city (E-5) | mid / mid | API: cross a threshold end to end. Log line with the number of recipients. `TRUNCATE threshold_state` for development | What an installation already dropped |
| R-9 | **Start fails.** `.env`, `.env.example`, `turbo.json` or the API stack lack the new credential; `catalog-service` stops and with it everything that reads it | mid / mid | `env-file.spec.mjs`, settings specs, `pnpm env:start` on a copy without the line | An operator's own environment |
| R-10 | **A late or outdated email** (E-7, E-8): no time in it, sent also when the unit is normal by then | low / low | Unit: an old event is sent once. Accepted; the text must not claim the present state | - |

## 4. NFR criteria needed

- **N-1. Entitled at the moment of sending.** Before every attempt the person is an active controller, with a password, of the city of the unit; otherwise the email ends unsent and keeps no `staff_id`. Each new read answers only its one credential and is not reachable through the gateway.
- **N-2. No personal data left behind.** No address, staff ID or credential in logs, errors or events; no address in any table of `notification-service`.
- **N-3. Alerts hold up no other email.** With `catalog-service` or the contact read failing, complaint and account emails still arrive, complaints can still be closed, and the alert arrives after recovery without a second copy.

**Record as not in this slice:** opting out, one email for several units, time of the crossing, templates set by a city, any mark on the page.

**Not proven anywhere in this slice:** a real restore, a broker outage, two instances, a crash between sending and saving, the migration on a database with data, the SQL of the new store beyond what the API run reaches, a real mail server and its limits, the look in mail programs, the Ukrainian wording (a speaker must read it). Integration tests are not run.

## Regression areas

- Complaint emails: shared pool, pattern and `delivery.ts`; account emails and one-hour links.
- `identity-service` access guard and internal routes; the units read for `identity` and `complaint`.
- Settings and start of `catalog-service` and `notification-service`; contracts, pacts and their order in `turbo.json`.
- 11e-2: relay and its test (AC-08 replaced), threshold tests, event queue list in `events.spec.ts`.
- Backup and restore: waiting emails, queue check, own tables.
- Help texts and `scripts/help.spec.mjs`; log scan and `gateway-bypass.spec.ts`; permission matrix.

## 5. Exploratory charters

For the owner, by hand on the local stack with the email stub.

1. Explore the first start on the seeded city with two controllers, one in each language, to discover how many emails one installation gives and whether they can be told apart and understood.
2. Explore a mail stub that is stopped while you block one controller, move another to a different role and change a third one's language, to discover who still receives the figures after it returns.
3. Explore names with long text, quotes, angle brackets and an inactive department or district, to discover a broken subject, broken HTML or a misleading mark.
4. Explore `catalog-service` or `identity-service` stopped while a threshold is crossed and a complaint is closed, to discover lost alerts, delayed complaint emails or log lines that do not tell an operator what waits.
5. Explore an update from 11e-2 and a `backup:create` and restore by following only `README.md` and `BACKUP.md`, to discover a missing setting, unreported units or old alerts sent again.
