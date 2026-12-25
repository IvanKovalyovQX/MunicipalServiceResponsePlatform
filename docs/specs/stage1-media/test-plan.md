# Test plan: stage1-media

Tier: critical. Inputs: `acceptance-criteria.md` (72 criteria: AC-01 to AC-67, AC-NFR-01 to AC-NFR-05), `spec.md`, `risk.md`, `docs/app-core/TESTING.md` and the existing tests. Planned only: nothing here has been run. Times and memory in section 4 are estimates, not measurements, except the idle stack.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a second behaviour proved elsewhere. All paths are planned unless marked "exists".

| Key | Path | Runs against |
|---|---|---|
| `U-MED` | `services/media-service/src/` | Nothing external |
| `I-MED` | `services/media-service/test/integration/` | In-process media app; real PostgreSQL (own database per file), MinIO (own `-test` buckets), RabbitMQ (own vhost), ClamAV, tools container; HTTP catalog stand-in |
| `I-CAT`, `I-ID`, `I-GW` | `services/{catalog,identity,api-gateway}/test/integration/` | As today |
| `API` | `tests/api/src/` | Full stack through the gateway, buckets `*-api`, database `media_api` |

### Upload, limits, permissions

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Both roles upload a photo and a video to `READY` | api | Gateway, sessions, catalog, storage and processing in one chain | `API/media.spec.ts` |
| AC-02 | Exact size limits at request | integration | HTTP answer and absence of a row. Split: limit rule, `U-MED` | `I-MED/upload-limits.spec.ts`; `U-MED/domain/limits.spec.ts` |
| AC-03 | Storage enforces the policy | integration | Only real MinIO can refuse a form | `I-MED/upload.spec.ts` |
| AC-04 | Bad request bodies give 400 | integration | Pipe and closed schema, rows counted. Split: one case through the gateway, `API` | `I-MED/upload.spec.ts` |
| AC-05 | Expired permission; complete before upload | integration | Permission dated in the past through `Clock`; no wait | `I-MED/upload.spec.ts` |
| AC-06 | City limit changes, stored limit, missing setting | integration | Stand-in changes the limit. Split: catalog returns the row value and 503 when missing, `I-CAT` | `I-MED/upload-limits.spec.ts`; `I-CAT/file-limits.spec.ts` |
| AC-07 | Disabled city: resident 400, executor 201 | integration | `published: false` from the stand-in. Split: catalog computes `published`, `I-CAT` | `I-MED/upload-limits.spec.ts`; `I-CAT/file-limits.spec.ts` |
| AC-08 | 256 MiB ceiling | unit | Pure rule: smaller of city limit and ceiling | `U-MED/domain/limits.spec.ts` |
| AC-09 | Roles, CSRF, blocked session | api | Gateway and service decide together | `API/permissions/permissions.spec.ts` (exists, extend matrix); `API/media-access.spec.ts` |
| AC-10 | Foreign file looks unknown | api | Real accounts and identical public answers. Split: ownership rule, `U-MED` | `API/media-access.spec.ts`; `U-MED/domain/ownership.spec.ts` |
| AC-11 | 30 places, `Retry-After`, concurrency | integration | Per-account lock in the database; time by `Clock`. Split: place counting, `U-MED` | `I-MED/cap.spec.ts`; `U-MED/domain/cap.spec.ts` |
| AC-12 | Request, upload, remove loop is bounded | integration | Cap with real objects, then the sweep run | `I-MED/cap.spec.ts` |
| AC-13 | Complete repeated and concurrent | integration | One job and one outbox row | `I-MED/complete.spec.ts` |
| AC-14 | Browser preflight to storage | integration | MinIO behaviour, no application code | `I-MED/upload.spec.ts` |

### Formats and content (real tools container)

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-15 | Accepted formats become JPEG or MP4 | integration | Proof is in the tools image. Split: "plays" and "natural colours", acceptance | `I-MED/formats.spec.ts` |
| AC-16 | Other formats `UNSUPPORTED_FORMAT` | integration | Detection is by real content. Split: allow-list table, `U-MED` | `I-MED/formats.spec.ts`; `U-MED/domain/formats.spec.ts` |
| AC-17 | Animated becomes still; transparency white | integration | Pixels of the result | `I-MED/formats.spec.ts` |
| AC-18 | No metadata in photo results | integration | Byte search and marker walk of result and preview. Split: repeated through the stack, AC-65 | `I-MED/metadata.spec.ts` |
| AC-19 | Orientation applied | integration | Pixel position in the result | `I-MED/metadata.spec.ts` |
| AC-20 | No sound, extra streams or tags in video | integration | `ffprobe` of the result | `I-MED/metadata.spec.ts` |
| AC-21 | Video rotation applied | integration | Frame size and pixels | `I-MED/metadata.spec.ts` |
| AC-22 | Output sizes, frame rate, previews | integration | Scaling is done by the tools. Split: target sizes if computed in the domain, `U-MED` | `I-MED/geometry.spec.ts` |
| AC-23 | No original after `READY` or `FAILED` | integration | Bucket listing and record | `I-MED/originals.spec.ts` |
| AC-24 | Re-used permission leaves nothing | integration | Sweep run called; `upload_expires_at` moved for the late put | `I-MED/originals.spec.ts` |
| AC-25 | Sweep deletes only what its database knows | integration | Two app instances, one bucket pair, two databases and two vhosts (SI-1) | `I-MED/sweep.spec.ts` |
| AC-67 | Object replaced after the copy was taken | integration | Real storage; the job is held after its copy | `I-MED/originals.spec.ts` |

### Limits of content, scanning, isolation

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-26 | 100 megapixels; lying PNG header | integration | Check must happen before decoding, in the container | `I-MED/content-limits.spec.ts` |
| AC-27 | 4K boundaries | unit | Pure rule on long and short side. Split: one accepted and one refused upload, `I-MED` | `U-MED/domain/limits.spec.ts`; `I-MED/content-limits.spec.ts` |
| AC-28 | Length of decoded content | integration | A lying header is the point. Split: rounding rule, `U-MED` | `I-MED/content-limits.spec.ts` |
| AC-29 | Damaged files fail | integration | Decoder behaviour | `I-MED/content-limits.spec.ts` |
| AC-30 | EICAR becomes `UNSAFE` | integration | Real scanner | `I-MED/scan.spec.ts` |
| AC-31 | Signature at the end of limit-size files | integration | Proves the whole file is read | `I-MED/scan.spec.ts` |
| AC-32 | The same at 256 MiB | integration | As AC-31, limit raised in the stand-in | `I-MED/scan.spec.ts` |
| AC-33 | Exceeded scan limit fails the file | integration | Own small ClamAV container with low limits; the shared one is not restarted. Split: every reply of the protocol, `U-MED` | `I-MED/scanner-limits.spec.ts`; `U-MED/infrastructure/clamd-reply.spec.ts` |
| AC-34 | Shipped scanner limits | integration | `clamconf` in the running container; fails if Compose changes | `I-MED/scanner-limits.spec.ts` |
| AC-35 | Restrictions of the job container | integration | `docker inspect` of a real job. Split: run arguments exactly, `U-MED` | `I-MED/isolation.spec.ts`; `U-MED/infrastructure/container-args.spec.ts` |

### Idempotence, crashes, outages

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-36 | Scanner stopped or suspended | integration | Own small ClamAV, stopped and paused; retry 1 s | `I-MED/scanner-outage.spec.ts` |
| AC-37 | Tools image missing | integration | `MEDIA_TOOLS_IMAGE` set to a tag that does not exist, then tagged; the shared image is never removed | `I-MED/tools-outage.spec.ts` |
| AC-38 | 24-hour processing deadline | integration | Times moved; cleanup run called | `I-MED/cleanup.spec.ts` |
| AC-39 | `kill -9` during processing | integration | Service as a child process; the API stack must not be killed | `I-MED/crash.spec.ts` |
| AC-40 | Three kills end in `PROCESSING_FAILED` | integration | As AC-39. Split: attempt accounting, `U-MED` | `I-MED/crash.spec.ts`; `U-MED/domain/attempts.spec.ts` |
| AC-41 | Video time limit | integration | Real container killed by name | `I-MED/tools-outage.spec.ts` |
| AC-42 | Two instances, one result per file | integration | Two child processes, `SIGSTOP`, short lease; small fixtures | `I-MED/instances.spec.ts` |
| AC-43 | RabbitMQ down: processing and events | integration | `TcpProxy` of `test-kit` | `I-MED/broker-outage.spec.ts` |
| AC-44 | Storage down | integration | `TcpProxy` on `S3_ENDPOINT`; MinIO keeps running | `I-MED/storage-outage.spec.ts` |
| AC-45 | Catalog stopped or suspended | integration | Stand-in refuses or hangs; 5 s measured | `I-MED/catalog-down.spec.ts` |
| AC-46 | Database refuses connections | integration | `ALLOW_CONNECTIONS false` on the file's own database, as identity does | `I-MED/database-outage.spec.ts` |
| AC-47 | Accounts take turns | integration | Claim order is SQL; gated fake `MediaProcessor`, order recorded | `I-MED/fairness.spec.ts` |

### Attaching, links, removal, cleanup, account deletion

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-48 | Each credential opens only its routes | api | Real ports and gateway paths | `API/gateway-bypass.spec.ts` (exists, extend) |
| AC-49 | Attach and repeat | integration | Internal API, rows compared. Split: rule table, `U-MED` | `I-MED/attach.spec.ts`; `U-MED/domain/attach.spec.ts` |
| AC-50 | Refusals, all or nothing | integration | One transaction | `I-MED/attach.spec.ts`; `U-MED/domain/attach.spec.ts` |
| AC-51 | Purpose and resolution number | integration | HTTP codes and database constraints | `I-MED/attach.spec.ts` |
| AC-52 | Concurrent attach, 20 times | integration | Row lock | `I-MED/attach.spec.ts` |
| AC-53 | Release | integration | Rows, expiry and objects. Split: rule table, `U-MED` | `I-MED/release.spec.ts`; `U-MED/domain/release.spec.ts` |
| AC-54 | Links and facts | integration | Internal API | `I-MED/links.spec.ts` |
| AC-55 | Link lifetime and tampering | integration | Real MinIO; signing time from `Clock` gives 9 and 11 minute links | `I-MED/links.spec.ts` |
| AC-56 | Removal in every status | integration | Objects and a running container | `I-MED/removal.spec.ts` |
| AC-57 | Cleanup of expired files | integration | Cleanup run called. Split: defaults (3600), settings test | `I-MED/cleanup.spec.ts`; `U-MED/settings.spec.ts` |
| AC-58 | Cleanup against attach, 20 times | integration | Both started together around a set `Clock` | `I-MED/cleanup.spec.ts` |
| AC-59 | Account deletion removes and unlinks | api | identity, broker and media together. Split: `READY`/`PROCESSING`, `FAILED` states in full, `I-MED` | `API/media-deletion.spec.ts`; `I-MED/account-events.spec.ts` |
| AC-60 | Deletion while media or broker is down | integration | Split: event waits in `media.events` without media (identity); consumer applies it on start (media) | `I-ID/media-queue.spec.ts`; `I-MED/account-events.spec.ts` |
| AC-61 | Duplicate and malformed events | integration | Real queue and dead-letter queue | `I-MED/account-events.spec.ts` |
| AC-62 | Shared relay with RabbitMQ down | integration | Relay and both queues. Split: email sent once, notification suites (exist, unchanged) | `I-ID/media-queue.spec.ts`; `I-ID/outages.spec.ts` (exists) |

### Installation, tests, documentation, non-functional

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-63 | Upgrade of an existing installation | acceptance-only | Needs the previous release's volumes | Acceptance, section 6.3 |
| AC-64 | Suites leave development data alone | acceptance-only | Compares development storage. Split: bucket and database names, `node` spec | Acceptance; `tests/api/stack/env.spec.ts` (exists, extend) |
| AC-65 | API-18 report | api | The criterion is the API report | `API/media-metadata.spec.ts` |
| AC-66 | Documentation wording | acceptance-only | Review | Acceptance |
| AC-NFR-01 | p95 under 500 ms | acceptance-only | Noisy as a gate | Acceptance, `tests/perf/media-reads.mjs` |
| AC-NFR-02 | Ordinary processing times | acceptance-only | Depends on the machine | Acceptance and performance pass |
| AC-NFR-03 | Hostile inputs | integration | Must run in the real isolated container. Split: 10 MB body, `I-GW` and `I-MED` | `I-MED/hostile.spec.ts` |
| AC-NFR-04 | Nothing sensitive in logs | api | Logs of real processes and the scanner container. Split: failures and outages, captured console in `I-MED` | `API/log-scan.spec.ts` (exists, extend) |
| AC-NFR-05 | Worst case, memory | acceptance-only | Several minutes, machine dependent | Acceptance and performance pass |

## 2. Placement rules and supporting tests

- Rules (limits, cap, ownership, attach, release, expiry, attempts, formats): `unit`. Database, storage, scanner, container, jobs, events: `integration`. Access, routing, cross-service chains, logs: `api`. No screen: no `storybook`, no `e2e`.
- Titles start with the AC-ID and requirement ID.

### 2.1 Design requirements on the implementation

- **Clock everywhere:** expiry, 24-hour deadline, cap, leases, `next_attempt_at`, permission expiry and link signing time. SQL receives these as parameters; no `now()` in a decision.
- **Callable runs:** `runCleanup()`, `runSweep()`, `processNext(kind)`, relay `publishPending()` and consumer `handle(event)`. Timers are started only by `main.ts` or by a test that asks for them.
- **No long waits:** no fixed sleep; `vi.waitUntil` and `expect.poll`. Retry, lease, sweep and cleanup intervals are 1 s in tests. Criteria that name minutes are proved as "at least three retry cycles".
- Ports `Storage`, `Scanner`, `MediaProcessor`, `CityLimits`. The fake processor is only for `fairness.spec.ts`; it proves no content rule.
- Job container label and work directory come from settings, so a test instance never removes development or API leftovers.
- Guard before any write: integration harness and `prepare.ts` refuse a database not ending `_test`/`_api`, or a bucket name equal to a development one.

### 2.2 Hostile files stay in the isolated container

- Every untrusted, broken or bomb file is decoded only by the production `ContainerMediaProcessor` with the production image and run arguments. No test decodes one with a host tool, an in-process library or an extra `docker run` with a mount or network.
- Fixture builders only write bytes or run the tools image with `--network none`. Results are inspected with `ffprobe` in the tools image; photos by a small JPEG marker walk. Neither `ffprobe` nor `exiftool` is installed on this machine or assumed in CI.
- `U-MED/dependencies.spec.ts`: the service imports no image or video decoding package.
- `hostile.spec.ts` table, with an expected outcome per row (SI-6): bomb PNG, 60000×60000 header, 10,000-frame WebP, 100 streams, resolution change to 8K, MP4 with external references, HLS and concat playlists, SVG, file renamed to `.mp4`. A marker file and a local listener check that nothing is read or fetched. After the table one good photo becomes `READY`.

### 2.3 Fixtures

| File | How | 
|---|---|
| JPEG with EXIF, XMP, IPTC, comment, thumbnail, ICC, orientation, appended MP4 | Built at run time; segments written by `test/integration/fixtures/make.ts` |
| PNG, WebP, animated, transparent, GIF, AVIF, H.264, VP8/VP9/AV1, MPEG-2, audio-only, 100-megapixel, length boundaries (64×64, 1 fps) | Generated at run time in the tools image, cached per run |
| PDF, ZIP, SVG, text, 1 byte, playlists, lying headers, truncated copies | Written as bytes |
| "Exactly N bytes" and 256 MiB | Padded at run time, deleted after the file; never committed |
| EICAR | Joined from parts at run time, kept in memory; never in the repository |
| HEIC-TILED, MOV-HDR | Committed under `test/fixtures/` (no HEVC encoder in the image): invented tags, flat colour patches at known places, each under 1 MB |

### 2.4 Failure modes of `risk.md` section 2

| Risk | Proof |
|---|---|
| H1, H2, H3, H7 | 2.2; `container-args.spec.ts`; keys and arguments asserted to hold IDs only |
| H4 | `clamd-reply.spec.ts` with a fake server: clean, found, size-limit reply, `ERROR`, cut connection, timeout, empty reply. Only the exact clean reply continues |
| H5 | `originals.spec.ts`: object replaced while the job is held after its copy; result comes from the first (SI-9) |
| H6 | `links.spec.ts`: no link to the uploads bucket in any status; content type of results |
| L1 to L3, L6 | AC-58; table over status × attached for cleanup; sweep run paused between object write and commit; repeated attach (SI-4) |
| L4, L5 | Crash and outage files; two-instance test: old token cannot finish |
| P3 to P6 | AC-24, AC-39, AC-60; search of all media tables, keys and buckets for the citizen ID |
| E1 to E3, E5 | AC-11, AC-12, AC-47, AC-39 |
| R1, R2 | 2.6 |
| T1, T2 | 2.1 guard; `env.spec.ts` |

### 2.5 Contract and matrix

- New pacts: gateway to media (`api-gateway/test/contract/media.consumer.spec.ts`), media to catalog, message pact identity to media (both consumers in `media-service/test/contract/`); media and catalog and identity verify as providers. No complaint pacts yet.
- `turbo.json`: add `media-service#test:contract` after `api-gateway`; `identity-service` and `catalog-service` contract tasks also after `media-service`. Run from a tree without `pacts/`.
- Internal API has no gateway route and no consumer yet: `I-MED` validates its responses against `internal.yaml`.
- `check:generated`; OpenAPI diff: new media paths and `MEDIA_LIMIT_EXCEEDED` only.

### 2.6 Shared outbox relay and deletion event

- Keep `identity-service/src/infrastructure/outbox-relay.ts` as a thin wrapper with the same class, constructor and `toEvent`. Then `outages.spec.ts`, `provider.spec.ts` and `account-deletion.spec.ts` need no change for the move.
- `I-ID/media-queue.spec.ts` (new): the vhost is first given `notification.events`, its dead-letter queue and bindings with **literal** arguments copied from the old code; then the relay starts, publishes and logs no error. After `DELETE /me` with media never started, `media.events` holds the event and `notification.events` does not. Broker-down case for AC-62, including log lines and stop.
- Notification integration and contract suites run unchanged and must be green; the same for identity apart from the additions above.
- Message shape of `citizen.deleted.v1` unchanged (`events.spec.ts`).

### 2.7 Existing tests and files that must change

No assertion may be removed without an equal or stronger replacement in the same change.

| Existing test or file | Change | Why, and what keeps it strict |
|---|---|---|
| `tests/api/src/log-scan.spec.ts` | Add `media-service.log` to the exact list; media tokens, database and storage passwords, `X-Amz-`, policy fields, fixture markers; scanner container log | List stays exact, logs longer than 100 characters |
| `tests/api/src/gateway-bypass.spec.ts` | Exclude the media paths by full path from the identity loop (it would get 404, not 401); add a media loop with own and other credential; media internal routes and encoded variants; media credential on other catalog routes | No widened regex |
| `tests/api/src/permissions/matrix.ts`, `permissions.spec.ts` | Eight operations; own and other account targets; verdict 404 | `completeness.spec.ts` (unchanged) fails without them |
| `tests/api/stack/env.spec.ts` | Also check `_BUCKET` names and the media database | Today's pattern misses buckets |
| `tests/api/stack/env.ts`, `prepare.ts`, `services.ts` | Port 4006, `media_api`, emptied `-api` buckets, tokens, short intervals, start after catalog | `tests/e2e` imports `services()`, so it starts media too; check that journey run |
| `services/api-gateway/test/integration/harness.ts`, `src/app.spec.ts`, `test/contract/provider.spec.ts` | Fourth upstream and a media stub | Assert credential, assertion, no cookie forwarded |
| `services/api-gateway/test/integration/dependency-down.spec.ts` | Media stopped and hanging: 502, sign-in and map work | Extend |
| `services/catalog-service/test/integration/harness.ts`, `src/settings.spec.ts` | Third caller token | Each token opens only its routes |
| `services/catalog-service/test/contract/provider.spec.ts` | Add `media-service` to the explicit consumer list | New consumer |
| `services/identity-service/test/contract/provider.spec.ts` | Verify the media message pact | New consumer |
| `packages/contracts/src/events.spec.ts` | `media.ready.v1`, `media.failed.v1`, exact data keys | New events |
| `scripts/env-file.spec.mjs` | Media variables and secrets; `S3_PUBLIC_ENDPOINT` takes `S3_ENDPOINT` | Secrets differ per installation |
| `scripts/ensure-databases.mjs`, `package.json`, `turbo.json`, `.github/workflows/ci.yml` | `media` databases, `db:migrate` filter, suite order, contract order, CI jobs | Section 4 |

## 3. E2E budget

**No new journey.** This step has no screen; the five journeys stay. Nothing goes to `playwright-test-planner` or `playwright-test-generator`. The journeys are regression, the account deletion one included.

## 4. Test data and environment

- **Accounts:** API tests create their own through existing fixtures. AC-09 blocks an account it created. Catalog limits of the shared cities are never changed; limit changes use the stand-in in `I-MED`.
- **Isolation:** `I-MED` creates a database, two `-test` buckets and a vhost per file and removes only those. It never lists or deletes `media-uploads`, `media-files` or `map-tiles` content. API stack as in 2.7. No e2e run against a shared environment.
- **Stand-ins:** catalog (limits, `published`, refused, hang, 5xx); fake clamd for replies; gated processor for fairness; own small ClamAV containers (test signature database only) for limits and outages.
- **Committed stack services** (PostgreSQL, MinIO, RabbitMQ, ClamAV) are never stopped, paused or reconfigured by a test: outages use a proxy, an own container or the file's own database.
- New test dependency: none beyond the AWS SDK packages of D-04.

### 4.1 Order and concurrency

- Integration and contract suites never run at the same time, nor together with the API or e2e suite.
- `turbo` runs packages in parallel. Make the root `test:integration` run the other packages first, then `media-service` alone.
- `media-service` integration uses `--no-file-parallelism`; pool at most 5 connections per instance, at most two instances in a file: about 15 connections of the 100.

### 4.2 Extra time (measured on 2026-12-25 on 10 CPUs)

| Suite | This machine | CI `ubuntu-latest` (4 vCPU), estimate |
|---|---|---|
| Media integration: 29 files, 155 tests | 1 min 47 s in four parallel groups, about 6 min one after another | 15 to 25 min |
| Integration of the other packages together | 30 s | about 1 min |
| API suite, whole | 47 s and the preparation | 3 to 5 min |
| Browser journeys, whole | 24 s and the preparation | about 3 min |
| First start: tools image build and ClamAV pull | 3 to 6 min once | every job |

CI has a job `integration-media` (limit 35 min), and `api` and `e2e` have 25 min. The tools image is not cached there yet: that needs another builder action, which can only be tried in CI. No test is skipped to fit.

### 4.3 Memory (Docker 7.75 GiB here)

- Idle stack measured now: about 1.1 GiB (without ClamAV).
- ClamAV with full signatures 1.05 GiB, highest value since its start 1.8 GiB (measured). A reload frees the old signatures first and takes 4 s, so it adds nothing (measured). CI makes no signature update during tests.
- Own small ClamAV: under 0.1 GiB. Job limits: photo 1 GiB, video 2 GiB.
- Expected peak about 4 to 5.5 GiB (100-megapixel photo or 256 MiB scan). Two instances could reach limits of 6 GiB of jobs, so `instances.spec.ts` and `crash.spec.ts` use small fixtures.
- Stop `pnpm dev` media work and other containers during the suite. Record `docker stats` peak and each file's duration on the first run, and replace the estimates.

## 5. Regression scope

Before hand-off: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, then `test:integration`, `test:api`, `test:e2e`, `test:storybook`, one after another, `build`, contracts `check:generated`, and the manual upgrade.

| Existing behaviour | Guard |
|---|---|
| Confirmation, reset and access decision emails | 2.6; identity and notification suites with outage cases |
| Account deletion | `account-deletion.spec.ts`, `resident.spec.ts`, `media-queue.spec.ts`, e2e |
| Sessions, CSRF, gateway routing | Gateway suites, permission matrix, bypass |
| Catalog access and contracts | `I-CAT`, contract run |
| Map tiles on the shared MinIO, `tools/osm-import` suite | `map.spec.ts`, osm-import integration (image is now pinned) |
| Logs | `log-scan.spec.ts` |

## 6. Acceptance, specialist passes, upgrade

### 6.1 Only acceptance can show

- AC-63, AC-64, AC-66, AC-NFR-01, AC-NFR-02, AC-NFR-05.
- Real iPhone and Android files: tiled HEIC, Motion or Live Photo, HDR, portrait, panorama; video plays in current browsers and colours look natural (AC-15).
- Real minutes without an injected clock: 16-minute permission (AC-05), 11-minute link (AC-55), hourly cleanup, default retry, lease and sweep.
- Stopping the real ClamAV, MinIO, Docker and PostgreSQL; laptop under load. Account deletion from `citizen-web` (AC-59). Charters of `risk.md` section 6.
- Signature updates and behaviour on amd64 and a clean machine.

### 6.2 Required passes (local or test stack only)

Security (`risk.md` 3.1) and performance (`risk.md` 3.2). No accessibility pass.

### 6.3 Upgrade check

On the previous release with the data of AC-63 and an unsent email: `pnpm env:start` twice, no volume deleted; queues unchanged, one email, photo to `READY`, buckets private, tiles load. Also `pnpm env:start` on a clean clone.

## 7. SPEC-ISSUEs

All fifteen were taken over into the spec and criteria on 2026-12-25, before approval: SI-9 as AC-67, the others in the criteria they name.

| ID | Criterion | Problem | Proposed wording |
|---|---|---|---|
| SI-1 | AC-25 | The second instance shares `media.events`; with an empty database it takes deletion events from the first | Add "and a RabbitMQ virtual host of its own". Replace "for 5 minutes ... the first one runs its cleanup" with "until each has run at least 30 sweeps and cleanups" |
| SI-2 | AC-33, spec 5.7 | Above `StreamMaxLength` clamd answers an `ERROR` reply, which the spec says is retried, so the file would not fail | "A stream-size-limit reply counts as an exceeded limit." In AC-33 check the stream limit and the file-size limit separately |
| SI-3 | AC-29 | A cut WebM or MP4 whose container gives no length can decode as a shorter valid file | "files whose container records their length, each cut to half"; state that a WebM without a duration may become `READY` |
| SI-4 | AC-49, spec 4.6 | A repeat after the file became `FAILED`, or after its owner was erased, would get 409 or 404, against DF-07 | Add AC-49: "and repeated after one became `FAILED` and after the owner deleted the account: 200, unchanged" |
| SI-5 | AC-15 | "plays in a current browser", "natural colours" are not measurable | "MP4 with `yuv420p`, BT.709 primaries, transfer and matrix, index before the data; colour patches of MOV-HDR and HEIC-TILED are within 25 of 255 of the expected values at their places" (tune the tolerance); playback stays a manual check |
| SI-6 | AC-NFR-03 | "with only its allowed picture" allows either result for every input | Bomb: `FAILED TOO_LARGE`; 10,000 frames: `READY` still or `FAILED`; 100 streams: `READY` with one video stream or `FAILED`; 8K midway: `FAILED TOO_LARGE`; playlist: `FAILED UNSUPPORTED_FORMAT`; MP4 with references: `FAILED`, or `READY` without referred content |
| SI-7 | AC-22 | Odd sizes are undefined for H.264 (4096×2160 scales to 1920×1012.5) | "video width and height are even, rounded down"; add an odd-sized source |
| SI-8 | AC-36, AC-37, AC-46, AC-35 | Fixed 5, 3 and 1 minutes and a 300 s 4K source add only time | "for at least three retry intervals"; AC-35 "a video long enough to be inspected" |
| SI-9 | missing | No criterion for replacing the object during processing (spec 4.2, H5) | New: "When the object is replaced after processing has started, the result and checksum are those of the first object" |
| SI-10 | missing | Release of a deleted account's file and the cap after release (spec 4.6) have no criterion | Add to AC-53: "released files count towards the 30; releasing a file of a deleted account removes it" |
| SI-11 | missing | Result content type (spec 5.6) has no criterion | Add to AC-55: "file links answer `video/mp4` or `image/jpeg`, previews `image/jpeg`" |
| SI-12 | AC-40, AC-42 | No time bound for the final state | AC-40: "within 5 minutes of the third restart"; AC-42: "within 2 minutes after the resumed instance ends its work" |
| SI-13 | AC-64 | "the environment check" is not named; one check cannot cover both suites | "`pnpm test:api` and `pnpm test:integration` each stop with an error before touching storage" |
| SI-14 | AC-65 | "a video of each" may mean container or codec | "a video in each accepted container: MP4, MOV, WebM" |
| SI-15 | AC-01, AC-11, AC-28, AC-NFR-05 | Missing tolerances and formats | AC-01 "24 hours after the request (±1 min)"; AC-11 "`Retry-After` is at least 1, also when cleanup is overdue"; AC-28 "length within 0.1 s"; AC-NFR-05 "a 100-megapixel JPEG under 10 MB" (and a HEIC if wanted) |

Criteria are otherwise testable. AC-27 and AC-33 are proved mainly below the level their wording suggests; no rewording is needed for that.

## 8. Totals

| Layer | Criteria |
|---|---|
| unit | 2 |
| integration | 57 |
| contract | 0 |
| api | 7 |
| storybook | 0 |
| e2e | 0 |
| acceptance-only | 6 |
| **Total** | **72** |

E2E budget: 0 new journeys, five in the repository.
