# Risk triage: stage1-media

**Tier:** critical. Written while the spec was being written, without reading it or any acceptance criteria. Based on the request, the reconciliation (D1-D6, accepted 2026-12-25), both BA reviews, `docs/app-core/` and the code. Code reading only: nothing was run, and no scanner, converter or upload was tried.

References: "tech" = `reviews/ba-technical.stage1-media.md`; "DF" = business defaults; `identity/` = `services/identity-service/src/`.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New resident and staff upload routes, owner-only reads, internal claim and link calls, new service credentials (tech C-2, 3.5). The gateway picks the cookie by route (`api-gateway/src/identity-routes.ts`) |
| `pii` | yes | Photos and video hold location, faces and voices; PRV-05, PRV-07; `media.owner_id` |
| `money` | no | Nothing billed. The 30-file cap is a resource guard (section 2.6) |
| `data-integrity` | yes | New database and buckets; irreversible deletion (D1); cleanup against attaching; job leases; consumer of `citizen.deleted.v1` |
| `external-input` | yes | Untrusted files go into ClamAV, FFmpeg, libheif and possibly libvips (D4) |
| `perf` | yes | Conversion of 100 MB videos, ClamAV needing about 3 GiB of 7.75 GiB (tech 3.3), a shared queue of jobs |
| `ui` | no | No screen or help article in this step |
| `public-contract` | yes | New upload, status and removal operations; internal claim and links; `media.ready.v1`, `media.failed.v1`; `citizen.deleted.v1` gains a consumer (D5) |

## 2. Failure scenarios

### 2.1 Hostile files

| # | Scenario | Check that should catch it |
|---|---|---|
| H1 | A playlist, concat list, SVG or similar named `.mp4` or `.jpg` makes the decoder read local files or open URLs | Integration: each is `FAILED`; demuxer and decoder allow-list; container with no network and no credentials, asserted from the real run arguments |
| H2 | Decompression bomb: tiny file with huge dimensions; many-frame animated WebP; video whose header understates duration, size or frame rate, or changes resolution midway | Limits checked before decoding and enforced during it (output duration, frames, memory, time). Generated fixtures for each |
| H3 | A crafted file exploits or crashes a decoder | Non-root, read-only, no capabilities, memory/CPU/process/disk limits; a killed job counts an attempt and ends `FAILED` |
| H4 | Unscanned passes as clean: above `MaxFileSize`, `MaxScanSize` or `StreamMaxLength`, scan timeout, `ERROR` reply, ClamAV starting or down | Only an explicit clean verdict continues. Signature near the end of a file of limit size; one fake scanner per failure; limits above a fixed ceiling |
| H5 | The object is replaced after `/complete`, so one copy is scanned and another converted | Read once, checksum, scan and convert that copy; integration test replaces during processing |
| H6 | The upload, or anything with its type, is served to a browser | No link for the uploads bucket; results get a type set by the service; links requested for every status |
| H7 | A file name, type or ID reaches a command line, object key or log | Keys and arguments built by the service only; names not kept |

### 2.2 Loss of files that belong to complaints

| # | Scenario | Check that should catch it |
|---|---|---|
| L1 | Cleanup and claim run together at 24 hours: claim succeeds, file is deleted | One conditional row change decides, objects deleted after it commits; concurrent integration test with `Clock` |
| L2 | Cleanup removes attached `PROCESSING` or `FAILED` rows, or "objects without rows" includes attached ones | Table test over every status, attached or not; sweep compares against all keys |
| L3 | Orphan sweep deletes a result just written and not yet committed, or a fresh upload | Minimum age; sweep run paused between write and commit |
| L4 | Original deleted before result and preview are stored and `READY` is committed, or a temporary storage, converter or database failure treated as a failed file | Crash injected at each step; outages use no attempt and delete nothing |
| L5 | Lease expires on a long video; the old worker overwrites or deletes the new one's output | Per-attempt keys and token; two-worker test |
| L6 | Repeated claim is refused (after `READY`, expiry time, or owner erasure), or a removal or second complaint takes an attached file | Claim is repeatable by complaint ID; removal of an attached file refused; one file, one complaint |

### 2.3 Personal data left behind

| # | Scenario | Check that should catch it |
|---|---|---|
| P1 | Metadata survives in: MP4 `moov` tags, data, subtitle, chapter and cover-art streams; XMP, IPTC, PNG text; HEIC auxiliary images; the video and sound appended to a Motion Photo | Fixtures with invented location and marker strings; byte search of result and preview, not only an EXIF reader |
| P2 | Sound survives (D2), or a stream is copied without re-encoding | Probe: exactly one video stream and nothing else |
| P3 | **The upload permission recreates a deleted original.** Valid 15 minutes, while D1 deletes within seconds | Upload again after `READY`, `FAILED` and removal; the object must be removed once the permission has expired |
| P4 | Originals stay in host temporary folders, leftover containers, or a versioned bucket after a crash | Kill during processing, restart, inspect temp, containers and buckets |
| P5 | Deletion event lost: the identity relay starts before media and does not declare its queue; or an event is dead-lettered during a database outage | Test with media never started; consumer keeps retrying; repeat delivery harmless |
| P6 | Owner erased in `media` but kept in keys, job or outbox rows or logs; a running job or an in-flight upload brings it back; resident matching hits staff rows | Keys hold no account ID; delete during processing; search all tables and buckets for the citizen ID |

### 2.4 Access to foreign or hidden files

| # | Scenario | Check that should catch it |
|---|---|---|
| A1 | Another account completes, reads, removes or previews a file by ID | Matrix per operation: other resident, other executor, controller, admin, guest, unconfirmed email; same answer as for an unknown ID |
| A2 | Claim accepts a foreign owner, wrong city or account type (a resident's file as evidence changes visibility under PRV-02/06) | Table test of claim; type and city stored at upload |
| A3 | Executor uploads with a city from the request; resident picks the city with the loosest limits | City from the assertion for staff; claim checks the city |
| A4 | Internal claim or links reachable through the gateway, or with another caller's credential | Extend `gateway-bypass.spec.ts`; encoded paths |
| A5 | Buckets readable or listable without a signature; link valid for other keys, methods or longer than 10 minutes | Anonymous GET, LIST and PUT; altered signature and expired link |
| A6 | Signed links, policies or connection strings in logs or problem bodies | Log scan with these values remembered, outages included |

### 2.5 Reuse of upload permission

The policy cannot be revoked. It outlives completion, removal, sign-out, blocking and account deletion. It must fix bucket, one exact key, content type and `content-length-range`: test another key, prefix and bucket, limit + 1 byte, empty file, and expiry. Also P3, H5 and E2.

### 2.6 Resource exhaustion

| # | Scenario | Check that should catch it |
|---|---|---|
| E1 | The 30-file cap is passed by parallel requests | Concurrent test: exactly 30 |
| E2 | Request, remove, request again: each old policy still accepts 100 MB, so storage is unbounded | Count removed files until their permission expires, or waive and rate-limit; test the loop |
| E3 | One account fills the queue with long videos; photos and other users wait, and cleanup deletes files still queued | Separate photo and video work; per-account fairness; load test. Removal cancels the job |
| E4 | Disk, memory or temporary space runs out; ClamAV reload plus conversion kills PostgreSQL or the scanner | Bounded concurrency and input download; measured peak |
| E5 | Restart leaves containers running (killing the CLI does not stop them) | Kill by name on timeout; remove labelled leftovers at start |

### 2.7 Regressions, upgrade and test isolation

| # | Scenario | Check that should catch it |
|---|---|---|
| R1 | Shared relay changes queue arguments, order or bindings: `PRECONDITION_FAILED`, and confirmation and reset emails stop | Upgrade on the existing RabbitMQ volume; identity and notification integration, contract and API suites unchanged and green |
| R2 | Relay loses rows or behaviour: marks before publish confirm, error log changes, stop hangs | Broker-down test; pending outbox rows published after upgrade |
| R3 | Media queue or a schema change affects account deletion: deletion fails or slows with media or ClamAV down; strict consumers reject the event | Delete an account with media stopped; event shape unchanged |
| U1 | Existing installation does not start: database list (`scripts/ensure-databases.mjs`), new `.env` values, buckets, images, migration filter, ClamAV signatures, MinIO not ready (no health check) | `pnpm env:start` on the current volumes, and on a clean clone; CI jobs stay inside 15 minutes; arm64 and amd64 |
| T1 | **Test cleanup deletes development files.** A test database with a development bucket makes the orphan sweep delete everything it does not know | Own buckets per development, integration and API stack; `env.spec.ts` must cover bucket names (its pattern does not today); development buckets unchanged after all suites |
| T2 | A test stack's start-up removes development conversion containers, or takes development jobs or events | Container labels per instance; `media_api` in `prepare.ts`; own vhost, ports and tokens |

## 3. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, pii, external-input | 3.1 |
| performance | yes | perf | 3.2 |
| accessibility | no | ui is absent | 3.3 |

### 3.1 Security

Local or test stack only; generated files, invented coordinates, EICAR built at run time.

1. H1-H7 against the real tools image and ClamAV; confirm the container's restrictions from inside.
2. A1-A6 and section 2.5 against real MinIO.
3. P1-P6: metadata and residue inspection.
4. New components: pinned versions or digests, known vulnerabilities, no root storage account beyond local use.
5. Shared relay only for leaks in logs. No session, password or 2FA testing: unchanged.

### 3.2 Performance

One machine, test stack; record its size. Not a production capacity claim.

1. Time for a photo (100 MP, HEIC) and a video (5 minutes, 4K, HDR, 100 MB) against DF-06 (10 s, 2 min); the worst case sets the processing time limit and lease.
2. Peak memory and disk with one video, one photo and a ClamAV reload, on Docker's current 7.75 GiB.
3. A photo's waiting time behind a queue of 30 videos (E3).
4. NFR-04 for status and link reads while conversion runs.
5. ClamAV and tools start time and CI job duration.

### 3.3 Not needed

Accessibility: no screen, text or story. Failure reasons are codes; steps 5 and 6 must present them accessibly. Load testing of upload traffic: files go directly to storage. Video quality review belongs to the human check.

## 4. Missing NFR criteria

No criteria existed; each of these needs one or an explicit waiver.

1. Never `READY` without an explicit clean scan of the whole file.
2. No metadata, sound or extra stream in any stored result.
3. No original in storage, temporary space or containers after `READY` or `FAILED`, also after the permission expires (P3).
4. An attached file is never deleted by cleanup, sweep, removal or account deletion.
5. Decoder isolation: no network, no credentials, resource and time limits.
6. Processing time, waiting time and memory bounds, and the machine they are measured on.
7. A storage bound per account that holds under removal and reuse (E2).
8. Account deletion reaches media also when media is down or not yet started.
9. No file names, signed links or policies in logs and events.
10. NFR-04 for status and links.
11. Upgrade keeps data, queues and sign-in emails.
12. Test suites leave development buckets, databases and containers unchanged.

SPEC-ISSUE candidates, to settle in the spec:

- What happens to the original recreated through a live permission (P3), and whether removed files count towards the cap (E2).
- What `complete`, claim and status answer for a removed, expired or already attached file.
- A claimed `PROCESSING` file that later fails or passes 24 hours: it stays as a row and is not swept.
- A claim made for a complaint that was never saved keeps the file for ever; step 5 must release or confirm.
- Claim after the owner was erased; deletion while a claim is in flight.
- A scanned file found unsafe after signature updates: results are not rescanned (accept explicitly).
- Catalog limits above the fixed scan ceiling: refused how.

## 5. Regression scope

| Existing behaviour | How it can break | Guard |
|---|---|---|
| Registration, password reset, access decision emails | Shared relay (R1, R2) | Identity and notification suites, outage cases |
| Account deletion | New consumer and topology (R3) | API test with media stopped |
| Staff and resident sessions, CSRF | New gateway upstream and routes | Gateway tests, permission matrix, bypass test |
| Log scan | Exact file list and secrets (`log-scan.spec.ts`) | Add the media log, its tokens, database and storage keys |
| Catalog access | Third caller token on an internal route | Each token opens only its own routes |
| Map tiles | Shared MinIO, bucket setup | `map.spec.ts`; `map-tiles` policy unchanged |
| CI and `infra:up` | Heavier stack | All jobs and the nightly run |

Run the full gate, `integration`, `api` and `e2e` included, plus one manual upgrade.

## 6. Exploratory charters

1. Explore uploading real iPhone and Android files (tiled HEIC, Motion or Live Photo, HDR and portrait video, panorama), then open the results and dump them, to discover rotation, colour or cut-off defects and metadata or sound that survived.
2. Explore stopping and killing `media-service`, ClamAV, MinIO, Docker and PostgreSQL during processing and cleanup, to discover stuck files, lost files and originals left on disk or in storage.
3. Explore one saved upload permission and link with a plain HTTP client after removal, sign-out, blocking and account deletion, to discover what still works and what comes back to storage.
4. Explore an upgrade of the current installation with unsent sign-in events, then a full test run beside a running `pnpm dev`, to discover stopped emails and development files or containers that disappeared.
5. Explore a laptop under load, with 30 videos from one account while another uploads one photo and ClamAV reloads signatures, to discover starvation, out-of-memory kills and files failing for reasons that are not their own.
