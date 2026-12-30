# Risk triage: stage2-facts (slice 11a-1)

2026-12-30. Based on reading only: nothing was run or started. Inputs: `reviews/reconcile.stage2-facts.md` (G-1 to G-10), both BA reports, `SLICES.md` stage 2, `ARCHITECTURE.md`, the code named below.

## Tier

**Standard.** No Critical condition applies as planned:

- Auth and permissions: a fourth service caller is added to the closed guard (`complaint-service/src/api/access.ts`) with its own credential, as `catalog` was. No existing rule changes. The pipeline does not count a new endpoint as Critical.
- Personal data: facts hold IDs, times, state and closing numbers only. Exposure does not change.
- Data: a new database is filled; no existing data is migrated.
- Contracts: additive. There is no deployed consumer.

One condition on this: the new upper limit of `COMPLAINT_OVERDUE_SECONDS` (G-2) is a breaking configuration change unless R-1 is solved. 11a-2 is a different matter: it changes how personal data is recovered.

## R-1. Blocker found: G-2 as accepted stops `complaint-service` on existing installations

- `.env.example:69` has `COMPLAINT_OVERDUE_SECONDS=300`, and so does `.env` in this folder (line 104).
- `scripts/env-file.mjs` `completeEnv` never changes an existing line.
- With a maximum of 240, `settings.ts` refuses to start on every such installation. Nothing can then be submitted or closed.
- Changing the default in `.env.example` helps new installations only.
- The same change contradicts the locked criteria of `stage1-deadline` (default 300, 600 starts, 601 refused) and breaks `settings.spec.ts`, `env-file.spec.mjs:119`, `tools/backup/test/system/platform.spec.ts:79` (sets 600) and `tests/human/src/settings.spec.ts:46`.

The spec must say how an old value is handled. Options: accept up to 600 and use at most 240 with a log line (no installation breaks; recommended), or a documented upgrade step that rewrites the line. Refusing to start needs the human's explicit consent.

## Other risks nobody asked about

| No. | Risk | Evidence | Proof (allowed kinds) |
|---|---|---|---|
| R-2 | `overdue` carries the `version` of the change before it. A rule "drop anything not newer" loses it when `taken` or `transferred` (higher version) is applied first, which the random order of the history makes likely. Merge it by `slaStartedAt`: it counts only for the current round, and a reopening clears it | `ARCHITECTURE.md` 9, `change-event.ts` | Unit: all permutations of one complaint's events, with duplicates, give one result |
| R-3 | A rebuild that empties facts but keeps `processed_event` rebuilds nothing. A rebuild while the consumer runs can leave a half state or a false "complete" | G-8; `ARCHITECTURE.md` 5 | Integration: rebuild on a filled database, with events arriving, equals a fresh build |
| R-4 | `EventConsumer` sends only `InvalidEventError` to the dead-letter queue. Any other permanent failure (constraint, unexpected combination) is requeued for ever with prefetch 1, so every later event waits | `service-kit/src/events/event-consumer.ts` `handle` | Integration: one event that always fails to apply, then a good one |
| R-5 | One stored row that fails its schema, or cannot be applied, ends the history read at each start. It must not end in "complete" | G-8 | Integration with a bad `outbox` row |
| R-6 | The history is paged by random `id` while rows are added. It is complete only if the queue is bound before the first page; the consumer gives no sign of that today. A queue deleted while running is not declared again by the relay, and its events are dropped silently | `event-consumer.ts`, `outbox-relay.ts` | Integration: writes between pages; start with no queue |
| R-7 | "Complete until" can advance while events still wait in the `outbox` or queue (relay or broker down), so 11b would show old figures as current | BA G-5 | Integration with the broker stopped. At least define what the time means |
| R-8 | Between 11a-1 and 11a-2 a restore leaves facts and the new queue untouched. Facts then have **higher** versions than the restored complaints, so reading the history, and later real actions, are ignored as old. Only a rebuild repairs it. A running `analytics-service` does not stop the restore | `tools/backup/src/adapters/broker.ts` (seven queues), `target.ts`, G-3 | No test in this slice. Say in `BACKUP.md`: stop the service, restore, rebuild. R-3 proves the rebuild |
| R-9 | `git pull` then `pnpm dev`: `complaint-service` requires the new token and does not start; the database is missing; `max_connections` changes only at the next `infra:up`, which restarts PostgreSQL | `settings.ts` `readTokens`, `ensure-databases.mjs`, compose | `env-file.spec.mjs` case for an old `.env`; documented command is `pnpm env:start` |
| R-10 | A connection test with a hand-written list of pools stays green when a pool is added. Geo pools rely on the default of `pg` | BA 3.4 | Unit or integration test that reads the real pool limits and the compose value |
| R-11 | The queue arguments can not be changed later, and one relay declares it together with the complaint-email queue: a mismatch stops emails too | `topology.ts`, `start.ts` | Contract test of the queue definition; fix the arguments now, no `reject-publish` |
| R-12 | The history answer passes stored payloads on. A later event type in the `outbox` could carry more. Allow the eight types by name and validate each against its schema | `outbox.ts` | Contract test (pact) with closed schemas; integration test with a ninth type in the `outbox` |

## Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New internal read with a new access kind and `COMPLAINT_ANALYTICS_TOKEN` |
| `pii` | yes, low | Facts keyed by complaint ID; ANL-07; the history answer and logs must hold no resident data |
| `money` | no | |
| `data-integrity` | yes | New database, events in any order, overlap of history and live events, rebuild (G-3, G-8) |
| `external-input` | no | Input comes from our own services. The only client value, the correlation ID, is checked as a UUID |
| `perf` | yes | Full history read at every start, shared broker and database, 200 connections, job every 60 s |
| `ui` | no | No screen |
| `public-contract` | yes, internal | New internal call, queue, settings, narrower limit of `COMPLAINT_OVERDUE_SECONDS` (R-1) |

## Specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | auth, pii | API and integration tests: the history refuses no token, each other service token and a gateway request with a session; its token opens no other route; `/internal` is not routed; it is in the "must differ" check; database, logs, dead-letter entries and errors hold no token, connection string, author or text (`log-scan.spec.ts` with the new log, secrets and database) |
| performance | **yes** | perf, data-integrity | Time of a full history read and of draining a backlog; submit time meanwhile; page limit on the server, one page at a time, pool of analytics at most 5; queue size per event. The speed data has no events (`tests/perf/complaint-data.mjs`), so the `outbox` must be seeded |
| accessibility | no | no `ui` | |

No browser, no CI: every check above is an API, integration, unit or contract run named in the hand-off.

The overdue job at 60 s needs no pass of its own: it reads a partial index. Cover R-1 and the interval in unit tests.

## NFR gaps that need a criterion

The numbers are proposals. None was measured.

1. **Upgrade.** An installation with the `.env` and data of the previous version, `COMPLAINT_OVERDUE_SECONDS=300` included, starts with the documented command; submitting and closing work; overdue complaints are marked at least every 240 s.
2. **History under load.** With 500,000 events (about 100,000 complaints) the history is read completely within 15 minutes, one page at a time, while 95% of complaint reads and submissions still finish under 500 ms (NFR-04).
3. **Nothing gets stuck or silently wrong.** An event or stored row that cannot be applied is logged by its ID only, does not stop the others and keeps the state from being "complete"; a rebuild run while events arrive gives the same facts as a new build.

## Exploratory charters for the final human review

1. Explore the upgrade with a copy of an installation made before this slice (old `.env`, running containers, existing complaints), using only the documented command, then `pnpm dev` without it, to discover a service that does not start or a half-made setup.
2. Explore the facts with one complaint taken through submit, overdue, transfer, close, reopen, reject, while `analytics-service` is stopped and started between steps, to discover a difference from the complaint's history in the portal.
3. Explore a restore of an older backup on this slice, following `BACKUP.md`, with `analytics-service` running and then stopped, to discover whether the written steps really bring the facts back.
4. Explore the logs, the dead-letter queue (RabbitMQ console) and the analytics tables after a day of ordinary use with marker texts and emails, to discover resident data or secrets.
5. Explore an outage: stop `complaint-service` at the first start of analytics, then the broker, then the database, to discover whether the state ever says "complete" when it is not, and whether submitting or emails are affected.

## Note

`tests/api/src/complaint-events.spec.ts` proves a locked criterion of `stage1-emails` that complaint events reach one queue. It changes on purpose; the traceability should say so.

## Result

Labels: `auth`, `pii` (low), `data-integrity`, `perf`, `public-contract` (internal). Passes required: **security, performance**. Accessibility: no. R-1 must be settled in the spec before approval.
