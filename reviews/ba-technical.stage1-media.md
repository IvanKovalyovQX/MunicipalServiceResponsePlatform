# BA technical review: `stage1-media` (stage 1, step 4, `media-service`)

Date 2026-12-25. Lens: architecture, code, feasibility. Written without reading the `ba-business` report.

**Verdict: BLOCKED until the decisions in section 7 are made.** The step is feasible; each decision has a recommendation, so one approval round can clear it.
**Tier: critical, confirmed.** Personal data in files, hostile input, a new service and database, public and internal contracts, account deletion, and a change to the identity outbox.

## 1. Inputs reviewed

- `docs/app-core/*`; `docs/PROJECT-SPECIFICATION.md` (as built; its catalog part is being updated); catalog spec decisions DF-06, DF-08, DF-09.
- `services/{catalog,identity,notification,complaint}-service`, `services/api-gateway`, `packages/{contracts,service-kit,test-kit}`, Compose, `scripts/`, CI, `tests/api/stack` and the API guard suites, `tools/osm-import/src/tiles.ts` (the only MinIO and `docker run` use).
- Read-only checks of the running stack: a CORS preflight to MinIO, MinIO version, container memory, host tools.
- Current public pages for ClamAV, FFmpeg, MinIO, sharp, libheif, Debian packages, npm and GitHub runners.

**Not inspected or run:** no upload, scan or conversion was tried; web UI code only for error-code use; no load figures. Items marked *(spike)* need a short proof before the design is fixed.

## 2. Requirement to implementation map

| Requirement | Today | Status | Touches |
|---|---|---|---|
| CMP-03, ADM-08 sizes, counts, formats | Stored per city in `setting` (`max_photos`, `max_photo_bytes`, `max_videos`, `max_video_bytes`). No endpoint reads them | PARTIAL | catalog internal route, third caller token; new service |
| CMP-02, LIF-05 count and ownership | `complaint-service/src/domain/media-rules.ts`: count per complaint, own files only | IMPLEMENTED in the domain | Reused in steps 5 and 6. Its comment assigns size and format to `media-service` |
| CMP-04 one failed file does not affect others | Nothing. ARCHITECTURE has no route to read a file's status | NOT IMPLEMENTED | New status route |
| LIF-05, LIF-06 only `READY` counts | `close` needs one `READY` file; the status names match ARCHITECTURE | IMPLEMENTED in the domain | Internal read or claim for steps 5 and 6 |
| PRV-02, PRV-04, PRV-06 visibility | `complaint_media.is_hidden` is planned in complaint | NOT IMPLEMENTED | Link issuing in media, decision in complaint |
| PRV-05 metadata removed | Nothing | NOT IMPLEMENTED | Processing |
| PRV-07 account deletion | `citizen.deleted.v1` is published, but no queue receives it | CONFLICT (C-3) | contracts, identity relay, media consumer |
| ARCHITECTURE 7 upload, scan, convert, cleanup | MinIO runs; one public bucket for tiles; a comment reserves a private one | NOT IMPLEMENTED | New service, Compose |
| `media.ready.v1`, `media.failed.v1` | Not in `packages/contracts/src/events.ts` | NOT IMPLEMENTED | contracts, outbox |
| API-18 | No test | NOT IMPLEMENTED | Integration first, one API scenario |

## 3. Feasibility findings

### 3.1 Upload (feasible)
- Files cannot pass through the gateway: JSON limit 16 KB, responses read as text, 5 s timeout. Direct upload is required.
- **Use a POST policy, not PUT.** The policy fixes the key and enforces `content-length-range` in storage, so an oversized file is refused while uploading. A PUT link relies on a signed `Content-Length`, which is easier to get wrong.
- Neither method proves the type. Browsers may send an empty type for HEIC. Store uploads as `application/octet-stream`; the client declares only photo or video, and content decides.
- **A policy can be reused until it expires.** A client could replace the object after `/complete`. The worker must read the upload once, compute the checksum, and scan and convert that same copy. The upload itself is never delivered.
- CORS works locally: a preflight for `POST` from `http://localhost:5173` returned 204. The answer comes from a server-wide default, not from our configuration; production needs explicit origins.
- The signed host is part of the signature. Add a public storage address separate from `S3_ENDPOINT`; they are equal locally.
- Use separate private buckets for uploads and results, never `map-tiles`. Compose gives MinIO's root account to clients; production needs limited credentials.
- MinIO has no health check in Compose, so `--wait` does not prove that it is ready.

### 3.2 Processing (feasible, highest risk)
- **FFmpeg is not installed on the host**, and services run there with `tsx`. The repository already has the right pattern: `docker run --rm --network none` for tippecanoe.
- Recommended: a pinned `infra/media-tools` image and one container per job, behind an application port. No network, read-only root, no capabilities, non-root user, limits on memory, CPU, processes, temporary space and time. It gets only the input file, with no database or storage credentials.
- Two traps: stopping the Docker CLI does not stop the container, so kill it by name; after a service crash, labelled leftovers must be removed at start. Production should not expose a Docker socket to the service and needs another adapter there (Kubernetes, outside stage 1).
- **HEIC:** the prebuilt `sharp` lists AVIF but not HEIC. Phone HEIC is usually tiled; the FFmpeg command-line tool joins tiles only from 8.1, and Debian 13 ships 7.1.6. Use libheif with libde265 (both packaged for arm64 and amd64) *(spike with a tiled file)*.
- Images: identify by content, allow only the needed decoders, check dimensions before decoding, always re-encode. That removes metadata and foreign trailing data. Apply orientation and convert colours before removing EXIF and ICC, or phone photos end up rotated or with wrong colours.
- Video: force the demuxer from the detected type, allow only local files and listed codecs, keep one video and at most one audio stream, drop data, subtitle and chapter streams, and re-encode. Stream copy could keep location tracks. HDR phone video needs tone mapping *(spike)*.
- 100 MB does not limit work: a low-bitrate file can last hours. Duration, resolution and time limits are needed and are not in REQUIREMENTS (D-6).

### 3.3 ClamAV (feasible, heavy)
- Official Debian-based images exist for arm64 and amd64, about 190 MB compressed with signatures.
- The manual asks for at least 3 GiB, preferably 4: over 1.2 GiB loaded, up to 2.4 GiB during a reload. Docker here has 7.75 GiB, of which the MSRP containers use about 1.1 GiB. It fits, with little left for conversion. Disabling concurrent reload lowers the peak but pauses scans during a reload.
- Private GitHub runners have 8 GB, public ones 16 GB. `infra:up` runs in the integration, API, E2E and nightly import jobs, so all of them would start ClamAV.
- **Silent gap:** files above `MaxFileSize` (100M by default) are not scanned, and `AlertExceedsMax` is off, so they are not flagged. The video limit equals this default, and cities can raise it. Set the scan limits above a fixed technical ceiling, turn the alert on, and refuse larger city values.
- Signatures: a volume with daily updates in development; signatures from a pinned image in CI, because update servers limit shared cloud addresses.
- If ClamAV is down, files stay `PROCESSING` and are never passed unscanned. Evidence then cannot become ready, so complaints cannot be closed.
- **EICAR:** a plain EICAR file is not an image, so a type check that runs first hides the scanner. Test the scanner adapter directly, and prove the pipeline step separately. Build the string at run time: a committed file triggers antivirus on developer machines.

### 3.4 Jobs, retries, crashes
- No new queue is needed: a PostgreSQL job row, as `notification-service` does for deliveries.
- Do not copy its method of holding a row lock during the work. It suits a short email, not minutes of video. Use a lease with renewal and a token; only the current token may finish.
- Count an attempt before the work starts, so a file that kills the worker ends as `FAILED`. Outages of storage, scanner or database do not use up attempts.
- Each attempt writes to its own keys. Status, result keys and the outbox event are saved in one transaction; leftovers go to the sweep.
- Process photos and videos separately, so that a photo does not wait behind a video.

### 3.5 Boundaries
- `media-service` cannot know about moderation without breaking invariant 5. `complaint-service` decides who may see a file and asks an internal route for links; media trusts that caller's credential. ARCHITECTURE already has this HTTP arrow.
- Until step 5, only the owner can read a file.
- An issued link works until it expires, even after a file is hidden. Its lifetime is the maximum delay of hiding.
- The outbox relay exists only inside `identity-service`, with the notification queue built in. Media would be the second publisher and complaint the third. Sharing it is justified now, but touches accepted sign-in code.

## 4. Conflicts

| ID | Severity | Conflict | Evidence |
|---|---|---|---|
| C-1 | CRITICAL | "Unattached files are deleted after 24 hours", but nothing tells media that a file was attached. Cleanup would delete files of real complaints | ARCHITECTURE 7 against its event table: no complaint event goes to media |
| C-2 | HIGH | Staff must upload evidence, but upload routes exist only under "Resident". The gateway picks the session cookie by route, and one browser can hold both sessions, so a shared route is ambiguous | ARCHITECTURE 8; `api-gateway/src/session.ts`; `service-kit/src/cookies.ts` |
| C-3 | HIGH | `media.owner_id` still links a complaint to a deleted resident (PRV-07). ARCHITECTURE sends `citizen.deleted.v1` only to complaint, and events without a queue are lost | `identity-service/src/infrastructure/outbox-relay.ts`, `declareTopology` |
| C-4 | HIGH | Limits are per city, but neither the upload nor the `media` table has a city. A client could name the city with the loosest limits | ARCHITECTURE 5; catalog `setting` table |
| C-5 | HIGH | No route returns a file's status, so the form cannot show a failed or ready file | ARCHITECTURE 8; TESTING 5 "one failed file" |
| C-6 | MEDIUM | Count limits are per complaint, which does not exist at upload time. Nothing limits how much one account uploads | ARCHITECTURE 7 step 1; `media-rules.ts` |
| C-7 | MEDIUM | `media` lacks city, failure reason, limits used, attempts, lease, expiry and attachment; no outbox is listed. `public_key` suggests a public object, but files are private | ARCHITECTURE 5 and 7 |
| C-8 | MEDIUM | `MEDIA_LIMIT_EXCEEDED` is documented but missing from the API's `ProblemCode`; no code covers an unsupported format | `packages/contracts/openapi/api.yaml` |
| C-9 | MEDIUM | `submitComplaint` ignores file status, so it accepts `UPLOADING` and `FAILED` files | `complaint-service/src/domain/submit.ts`; fix in step 5 |
| C-10 | MEDIUM | "The author can upload them again" after all files fail, but no route adds files to an existing complaint | ARCHITECTURE 7 and 8; decide in step 5 |

## 5. Specification and implementation drift

- The project specification correctly says that media is not built. No drift affects this task; use the code for the catalog.
- The specification correctly records that `citizen.deleted.v1` has no receiver. That changes here if D-3 is approved.
- TESTING requires a Pact Broker; contracts are local files (known, OP-04). Follow the code.
- MinIO: the Compose comment is right that official images ended. In addition, the upstream repository was archived on 25 April 2026. The local image is an unpinned Chainguard `latest`, reporting a December 2026 build under AGPLv3.

## 6. Main risks and regressions

1. **Hostile files** reach complex native decoders. Isolation, limits and prompt image updates are the main defence.
2. **Personal data left behind:** originals with location, failed files, objects without rows, temporary files, reused upload policies, backups.
3. **Loss of valid files** through a wrong cleanup rule or a race between attaching and expiry. The database must decide this, not storage expiry rules.
4. **Resources:** memory and CPU on a laptop and in CI, longer start, and 15-minute job limits.
5. **Sign-in regression** if the outbox relay is shared. Rerun the identity and notification integration and contract tests, including outages.

Checks that must change with the service: database list, migration filter, `.env.example`, Compose, Turbo contract order, test ports and buckets, `prepare.ts`, the exact log-file list and secrets in `log-scan.spec.ts`, gateway bypass tests, permission matrix. `env.spec.ts` does not check bucket names, so a shared development bucket would go unnoticed. Signed links must never be logged.

**Test layers**
- Unit: limits, type detection, state changes, retry and expiry rules.
- Integration with real PostgreSQL, MinIO, ClamAV and tools: size limit and limit + 1 byte, replacement after completion, crash and lease, outages, cleanup races, metadata, infected, truncated, oversized-dimension and mislabelled files.
- Contract: gateway to media, media to catalog, the deletion event. Complaint pacts come with steps 5 and 6.
- API: one photo and one short video end to end, API-18, permissions.
- Fixtures: small generated files with invented coordinates; commit only what is hard to generate, such as a tiled HEIC. Create limit-size files at run time.

## 7. Decisions needed

| ID | Question | Recommendation | Consequence |
|---|---|---|---|
| D-1 | How does media learn that a file is attached? (C-1) | An internal, repeatable **claim** by complaint ID. It checks owner, city, state and expiry, and one file belongs to one complaint. It refuses `UPLOADING` and `FAILED`. Build and test it now; complaint calls it from step 5 | Step 5 must release or confirm claims if saving the complaint fails. An event alone could arrive after cleanup |
| D-2 | Separate staff routes, and who may upload evidence? (C-2) | `/staff/media/...` beside `/media/...`, each with upload, complete and status. Only executors, in their own city; only residents with a confirmed email | Three more public operations than a shared route, no ambiguity |
| D-3 | What happens to files when a resident deletes the account? (C-3) | Media also receives `citizen.deleted.v1`: delete unattached files, clear the owner of attached ones. Declare the queue in the identity relay too | Changes identity and the event table |
| D-4 | How long is the original kept? | Delete it as soon as the file is `READY` or `FAILED`; keep only the cleaned version and preview | No reprocessing later; location data does not remain |
| D-5 | Approve the new components below? | Yes, with tools in an isolated container per job | Heavier local stack and CI |
| D-6 | Technical ceilings not in REQUIREMENTS | Video up to 10 minutes and 4K input, output up to 1080p; photo up to 100 megapixels, output up to 4096 px; fixed processing time limit. Tell the user the reason | New product rules; the values are proposals, not measurements |
| D-7 | Upload quota per account (C-6) | At most 30 unattached files per account | Limits storage abuse; ten complaints with six files each in one go would exceed it |
| D-8 | Lifetime of links | Upload 15 minutes, viewing 10 minutes | A hidden file can stay reachable for up to 10 minutes; long playback may need a new link |
| D-9 | Catalog unavailable | Refuse new uploads, no built-in limits (as catalog DF-09). Save the limits with the upload, so completion and processing continue | No uploads during a catalog outage |
| D-10 | Extract the outbox relay for sharing? | Yes, without behaviour change and with the full identity regression | Otherwise a second copy now and a third in step 5 |

The spec writer can settle these from existing conventions: new error codes, the lease design, bucket names, and `media.ready.v1` / `media.failed.v1` holding the media ID, plus a fixed reason code for failure. These events have no receiver until step 5, which must declare its queue before it relies on them.

### Components for approval (D-5)

| Component | Licence | Size and notes |
|---|---|---|
| `media-service` and its database | own code | Already planned in ARCHITECTURE |
| ClamAV container, 1.5 or 1.4 line | GPL-2.0 (from memory; confirm) | About 190 MB compressed; 3 GiB memory advised; separate process |
| FFmpeg, Debian package in our tools image | LGPL-2.1+, GPL-2.0+ with x264 | Run as a separate program. H.264 and HEVC patents: ask a lawyer before launch |
| libheif and libde265, same image | LGPL-3.0 (from memory; confirm) | Packaged for both architectures. Total image size not measured |
| Image resizing in the same image (libvips tools) | LGPL-2.1+ (from memory; confirm) | Tools package is small; its libraries are larger. FFmpeg may be enough *(spike)* |
| `@aws-sdk/s3-presigned-post`, `s3-request-presigner` | Apache-2.0 (first checked; second from memory) | `client-s3` is already used by `osm-import` |

Alternative for photos: `sharp` 0.35.6 (Apache-2.0) with `libheif-js` 1.23.7 (LGPL-3.0, 9 MB). It avoids a container for photos, but decodes hostile files in the process that holds database and storage credentials. Not recommended.

MinIO: keep it for local use, pin the image by digest and use only standard S3 functions, so that it can be replaced.

## 8. Lower-priority notes

- Sound in videos can contain voices of bystanders. REQUIREMENTS is silent; the proposal is to keep it.
- NFR-07 backups keep deleted files until the backups expire. This belongs to the open retention question in README.
- DOC-05: this step has no screen, so help texts can wait for steps 5 and 6.
- Many previews mean many signed links that browsers cannot cache well. Check NFR-04 in step 5.

## 9. Readiness

**BLOCKED** on D-1 to D-10; D-1, D-2, D-3 and D-5 shape the contracts and must come first. After approval, start with two short proofs: a tiled HEIC and an HDR phone video through the tools image on arm64 and amd64, and ClamAV memory and start time in CI.
