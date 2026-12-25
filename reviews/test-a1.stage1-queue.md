# Acceptance test A, part 1: stage1-queue (service criteria)

Copy `a`, black box, running application. Scope: AC-01 to AC-45 and AC-64 to AC-68.

## Verdict: ACCEPTED (for this scope)

50 criteria: 50 PASS, 0 FAIL, 0 PARTLY, 0 SPEC-ISSUE, 0 NOT RUN. No product defects found. One wording note (AC-64).

## How outages and timing were set up

- Fault proxies were small HTTP forwarders of the tester, between `complaint-service` and `media-service` / `identity-service`, and between the gateway and `complaint-service`. The service in front of the proxy was restarted to point at it, then restored.
- RabbitMQ "stopped" was simulated by starting `complaint-service` with an unreachable broker address. The shared broker was not touched.
- "Database refusing the save" was `ALLOW_CONNECTIONS false` plus ending connections, on the copy's complaint database only.
- AC-67 refusals were temporary triggers on `complaint_log` and `outbox` of the copy, removed afterwards.
- AC-66 waiting take: the database advisory lock that a take holds was observed, then held by the tester.
- Catalog routes, categories and reasons, and map district and city states, were changed by SQL and restored. `is_priority` was set by SQL. The complaint clock was moved for AC-08 and reset.
- Recovery timing: `COMPLAINT_RECOVERY_SECONDS=1`, `COMPLAINT_RECOVERY_AFTER_SECONDS=10`.

## Results

| AC | Result | Evidence (observed) |
|---|---|---|
| 01 | PASS | Guest, resident on site and portal origin: 401 on every list, card and action route; W unchanged |
| 02 | PASS | 48 calls by CO-A, PA-A, PL (incl. unknown ID): all 403 `FORBIDDEN`; unchanged |
| 03 | PASS | 38 calls: 404 `NOT_FOUND`, same body as for an unknown ID; unchanged |
| 04 | PASS | EX2 release, transfer, reject, close: 403 four times; unchanged |
| 05 | PASS | 400, 400, 403 `CSRF_REJECTED`, 403 `CSRF_REJECTED`; unchanged |
| 06 | PASS | Lists equal the database sets: EX1 U1 only; CO-A, PA-A city A with unrouted, no B; PL both |
| 07 | PASS | `limit=2`, 7 pages, 14 items, no duplicates; the five in order 2,4,1,3,5 |
| 08 | PASS | Every status, category, district, unit, priority true/false, both days, a pair, `mine`: sets equal; 21:30Z counted on 12-20, 22:30Z on 12-21 (Kyiv) |
| 09 | PASS | 11 requests 400; `unrouted` (EX1) and `mine` (PA-A) 403; EX1 `unitId`=U2 empty |
| 10 | PASS | PA-A, CO-A, PL get N, not W |
| 11 | PASS | Fields present, 336 h, 2 subscribers, `PENDING`, photo links 200; actions per role as worded; no author or subscriber ID or email |
| 12 | PASS | submit, take, release, take, return; statuses, three staff names, both comments; no resident name |
| 13 | PASS | Identity dropped/held: 200 in 40 ms / 1.5 s, `namesUnavailable`, links kept. Media stopped: `filesUnavailable`, no links. Catalog stopped: `unitsUnavailable` on card and list |
| 14 | PASS | 200 `{id,status,version}`, assignee EX1, one entry, one `complaint.taken.v1` with the six fields |
| 15 | PASS | 20 rounds: one 200 and one `VERSION_CONFLICT` each (wins 11/9); one entry, one event |
| 16 | PASS | take, release, return, transfer, reject: 200 x3 with identical body; one entry, one event |
| 17 | PASS | Both 409 `VERSION_CONFLICT`; unchanged |
| 18 | PASS | 200; 400 (comment required); 200; both `OPEN`, entries release and return, one event each |
| 19 | PASS | 9 requests 409 `INVALID_TRANSITION`; unchanged |
| 20 | PASS | `OPEN` in U2, new category on card, public and own page; deadline same; EX1 404; history before/after; event without comment |
| 21 | PASS | Unit U3, object and address unchanged, district filter A2 only |
| 22 | PASS | 422 `CATEGORY_DISABLED`; 409 `NO_DEPARTMENT` for deleted route and hidden district (waited 124 s); six 400. The log of W has no transfer entry. In the last case the script's snapshot differed only because the AC-38 block had returned W to the queue meanwhile (log: submit, take, system release) |
| 23 | PASS | 200, U3, category kept |
| 24 | PASS | 409 `NO_DEPARTMENT` unchanged, then 200 to U1; logged and published as transfer |
| 25 | PASS | Both `REJECTED`, no assignee; own page shows reason and comment; public 404, absent from history; event with code, no comment |
| 26 | PASS | 400 x5, 502 with catalog stopped; unchanged; the disabled reason is not listed |
| 27 | PASS | Both 200 |
| 28 | PASS | `CLOSED`; comment on own page only; 2 photos on own and public, links 200; resolved in history; event fields as spec 3.3; delete 409 |
| 29 | PASS | EX1 422 `EVIDENCE_REQUIRED` with `FILE_PROCESSING` / `FILE_UPLOADING` / `FILE_FAILED` at the right position; PA-A, PL 403; ready file unattached |
| 30 | PASS | 404 `FILE_UNAVAILABLE` at `evidenceMediaIds[1]` for all five; six photos 422 `MEDIA_LIMIT_EXCEEDED` |
| 31 | PASS | Concurrent, repeat, media and catalog stopped, and answer dropped at the gateway (client 502, upstream 200): 200 same body; one entry, one event; public after 31 s |
| 32 | PASS | Four cases (kill before attach, kill after attach, answer dropped, database refusing: 503): `IN_PROGRESS`, evidence 0/0/0, no event; repeat 200, evidence 1/1/1 |
| 33 | PASS | Only y shown; x unattached after 1 s, 24.00 h to live, in EX1's files |
| 34 | PASS | 25 held release calls delivered after 60 s, twice (all 204); x links 200 on three pages; z unattached |
| 35 | PASS | After 36 s and, after a transfer, 61 s: attached, not listed, delete 409, on no page, never in a release call |
| 36 | PASS | Attach delivered 5 s late: EX1 502; return: `OPEN`, no evidence; reject: `REJECTED`, x unattached within 30 s |
| 37 | PASS | Catalog stopped, media stopped, media +10 s: 502 (20 ms to 1.5 s), unchanged, later 200. Broker unreachable: 200, event only after restore |
| 38 | PASS | Both returned in under 1 s, system entry cause `BLOCKED`, one event each; resolved and EX2's unchanged |
| 39 | PASS | Remove U2: only U2 returns; controller and move to B: both return; cause `ACCESS_CHANGED` |
| 40 | PASS | Unit added and 2FA reset: complaint stays |
| 41 | PASS | 20 takes during a block (10 accepted, 10 answered 401); 30 s later none assigned to EX1 |
| 42 | PASS | Two messages republished reversed (unblock, then block); complaint returned at start |
| 43 | PASS | Block message republished twice and consumed; complaint stays, nothing logged |
| 44 | PASS | Take held at the gateway across a role change, delivered after 0.8 s: service answered 403; unchanged |
| 45 | PASS | City off 122 s: read, list, close, take, release, reject 200; transfer 409 `NO_DEPARTMENT` |
| 64 | PASS | 20 deletions (204) against take/transfer/reject (200), 7 later closes 200; after 31 s no ID in complaint tables or `complaint.*` events; texts, files, history kept. See note |
| 65 | PASS | Only the complaint credential 200 with `id`, `name`; 101 IDs 400; 12 other or no credentials 401; gateway 404; other internal routes 401 |
| 66 | PASS | Transfer saved while take waits (5 of 5 rounds): 404. Reject and close waiting: 404. U1 lost before the event: new release and close 404; unchanged |
| 67 | PASS | 6 actions x (log, event) refused: 503, nothing changed. Block event with the second of three failing (log and event runs): all returned after recovery, one entry and one event each |
| 68 | PASS | Five actions: 1000 code points with emoji 200; 1001, U+0000, lone surrogate 400, unchanged, no file attached |

## Notes (not defects)

- AC-64 wording: identity's `citizen.deleted.v1` carries the deleted resident's ID, as a deletion notice must. The criterion was read as complaint events. If it meant every event, it cannot be met and the wording should be narrowed.
- Tester mistake to know about: the AC-65 script sent every `*_TOKEN` variable of the tester's shell, including some unrelated to the project, as a credential header to the local `identity-service` of copy `a` (loopback only, all answered 401). Their values were not found in the copy's logs. No value was printed.

## Not run

Nothing in this scope. AC-46 to AC-63 and AC-NFR belong to others.

## State of copy `a`

Services, routes, categories, reasons, district and city states are restored and the fault triggers removed. Test complaints and residents remain. `ex-a@` had its 2FA reset (AC-40) and was enrolled again (copy state file updated).
