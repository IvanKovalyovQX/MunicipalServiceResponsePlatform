# Spec: stage1-media

Stage 1, step 4: `media-service`. Tier: critical (personal data in files, hostile input, irreversible deletion, new service and database, public and internal contracts, account deletion, a change to the identity outbox).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md` and the invariants in `docs/app-core/app.md`; `reviews/reconcile.stage1-media.md` with the human's answers of 2026-12-25; the defaults of `reviews/ba-business.stage1-media.md` and `reviews/ba-technical.stage1-media.md`; `risk.md`; `ARCHITECTURE.md`, `TESTING.md`, `docs/PROJECT-SPECIFICATION.md` and the code.

**Proof of 2026-12-25** (macOS arm64, containers without network): a tiled phone-style HEIC comes out whole and upright through libvips with libheif, while FFmpeg silently returns a single 512 px tile, so photos never go through FFmpeg; a rotated 4K HDR clip converts to upright 8-bit H.264 without location or sound, fastest when scaled before tone mapping; `clamav/clamav-debian` runs on arm64 and finds EICAR in a stream; a test signature in the last bytes of a 100 MB and a 256 MB video is found, so whole files are inspected; the tools convert the HEIC and the HDR clip correctly on amd64 as well (emulated, speed not measured). **Not proven**, marked "to confirm": memory and time in CI, a real phone file, and memory while signatures are reloaded. If one of these fails later, it is reported as a SPEC-ISSUE.

## 1. Goal and user value

A resident can show a problem, and an executor can prove that it is fixed, without giving away where they live, who they are or what was said near the camera, and without putting others at risk with a harmful file. A new `media-service` accepts photos and videos directly into private storage, checks and scans them, keeps only a cleaned copy and a preview, and offers later steps the file facts, attachment to a complaint and short-lived links. Residents and staff see nothing new yet.

## 2. Scope

### 2.1 In scope

- CMP-02 (files), CMP-03, CMP-04 (server side), LIF-05 and LIF-06 (the `READY` status they rely on), PRV-02, PRV-04, PRV-06 (no access without permission; the decision for attached files is made by the caller), PRV-05, PRV-07 (files), ROLE-02, NFR-04, NFR-06, ADM-08 (size limits read).
- New: `media-service`, database `media`, two private buckets, a ClamAV container, a tools image (FFmpeg, libvips, libheif, libde265).
- Changed: `api-gateway`, `catalog-service` (one internal read), `identity-service` (deletion event also reaches media; outbox relay moves to a shared package), `contracts`, `service-kit`, `test-kit`, Compose, environment scripts, API test stack, CI.

### 2.2 Out of scope

| What | Comes with |
|---|---|
| Any screen, form, retry button, interface text or help article | Steps 5 and 6 (DOC-05 applies there) |
| Calling the internal routes; count limits per complaint; refusing failed files at submission; what a resident can do when all files fail; consumer of the media events | Step 5 (`complaint-service`) |
| Closing with evidence; who sees an attached file; moderation and hiding | Steps 5 and 6 |
| Changing limits; refusing city values above the technical ceiling | Step 8 |
| Email with the evidence link | Step 7 |
| Retention of attached files, erasure of illegal content, rescanning stored results, backups, consent text, H.264 and HEVC patents, production storage and credentials, explicit storage CORS origins, a processing adapter for Kubernetes | Before launch |
| Blurring of faces or number plates | Not planned |

### 2.3 Stand-ins

| Not built | Stand-in in this step |
|---|---|
| `complaint-service` callers | Tests and testers call the internal routes with `MEDIA_COMPLAINT_TOKEN` and invented complaint IDs |
| Consumer of `media.ready.v1`, `media.failed.v1` | No queue keeps them. Tests bind a temporary queue. Step 5 must declare its queue before it relies on them |
| Upload screen | Tests send the storage form themselves; the browser preflight is checked separately |

## 3. Decisions

### 3.1 Human decisions (2026-12-25, all as recommended)

| ID | Decision |
|---|---|
| D-01 | Originals are deleted as soon as the cleaned copy is ready or the file has failed |
| D-02 | Sound is removed from videos |
| D-03 | Video at most 5 minutes and 4K; photo at most 100 megapixels. Stored: video 1080p, photo 4096 px on the long side |
| D-04 | New components: ClamAV container (GPL-2.0); tools image with FFmpeg (GPL with x264), libheif and libde265 (LGPL-3.0), libvips (LGPL-2.1) if needed; two AWS SDK packages (Apache-2.0). The proof shows that libvips is needed |
| D-05 | The account deletion event also goes to media; the outbox relay moves to a shared package without behaviour change |
| D-06 | New wording of CMP-03, PRV-02, PRV-05 (already in `REQUIREMENTS.md`) and of ARCHITECTURE 5, 7, 8, 9 (3.3) |

`D-01` to `D-06` are D1 to D6 of the reconciliation.

### 3.2 Defaults

Accepted with the reconciliation: **(B)** business defaults DF-01 to DF-10, **(T)** technical findings and its settled items, **(R)** the reconciliation itself. **(W)** was added while writing this spec, **(K)** comes from the risk triage and the proof: please review (W) and (K) at approval.

| ID | Default |
|---|---|
| DF-01 | Only signed-in residents (confirmed email) and executors upload. Guests, controllers and admins cannot (B) |
| DF-02 | Real content decides the format. HEIC and MOV with HEVC are accepted. Results: JPEG photo, MP4 video, still JPEG preview. Orientation is applied before metadata is removed. Only the still image of an animated picture or Live Photo is kept (B) |
| DF-03 | Size is checked as declared and as received; exactly the limit passes. A resident names the city; an executor's city comes from the account. A later limit change does not affect files already requested (B) |
| DF-04 | At most 30 unattached files per account, then `RATE_LIMITED` (B). A removed file keeps its place until its upload permission expires (K, OI-07) |
| DF-05 | Failure reasons: `TOO_LARGE`, `UNSUPPORTED_FORMAT`, `TOO_LONG`, `DAMAGED`, `UNSAFE`, `PROCESSING_FAILED`. `UNSAFE` names no virus; no punishment, no email. `TOO_LARGE` also covers pixel dimensions (B; names and last sentence W) |
| DF-06 | Never `READY` without a completed scan of the whole file. Scanner or converter down: stays `PROCESSING` and is retried. 24 hours after completion it fails with `PROCESSING_FAILED`. Targets on the local stack: photo 10 s, video 2 min (B; reference files OI-06) |
| DF-07 | A file is attached once, to one complaint and one closure. The same request repeated changes nothing (B) |
| DF-08 | Before attachment only the uploader sees the file. Afterwards `complaint-service` decides. Links last 10 minutes (B) |
| DF-09 | Account deleted: unattached files are deleted; attached files stay and the link to the person is erased (B) |
| DF-10 | Unattached files are deleted 24 hours after the upload request, including unfinished and failed ones; the hourly cleanup may add up to an hour. A deleted or expired file cannot be attached. Attached files are never cleaned up (B) |
| DF-11 | `PROCESSING` and `READY` files can be attached; `UPLOADING` and `FAILED` cannot. A person can remove an own unattached file (R) |
| DF-12 | Upload permission: a POST policy for one key with the exact declared length, valid 15 minutes (T; exact length W) |
| DF-13 | Catalog unavailable: new uploads are refused; no built-in limits (B, T) |
| DF-14 | Job lease 60 s, renewed while working; 3 attempts counted before work starts; outages do not use them up; 30 s between retries. Time limit per attempt: photo 60 s, video 20 min (T; numbers W, K) |
| DF-15 | Photo and video have separate workers, one of each per instance. Among waiting files, accounts take turns, so one account cannot hold back the others (T, K) |
| DF-16 | Ports 3006 (development) and 4006 (API tests); databases `media`, `media_test`, `media_api`; buckets 5.9 (W) |
| DF-17 | Preview: JPEG, long side 480 px at most. Outputs are never enlarged. Transparency becomes white. A video preview is its first frame. Video frame rate at most 60 (W) |
| DF-18 | The scan is the first check, before the type is detected, so that any harmful content is reported as `UNSAFE` (W) |
| DF-19 | An internal **release** undoes an attachment whose complaint or closure was not saved; the files become unattached with 24 hours left (K, OI-08) |

### 3.3 Proposed documentation wording

Proposals only; approved together with the criteria and edited after approval. `REQUIREMENTS.md` already holds the approved wording.

**`ARCHITECTURE.md` section 1:** add the arrow `MED -. HTTP .-> CAT`.

**Section 5, `media-service`**, replace the list with:

> - `media`: id, owner_type (`RESIDENT`, `STAFF`), owner_id?, city_id, kind (`PHOTO`, `VIDEO`), status (`UPLOADING`, `PROCESSING`, `READY`, `FAILED`), reason?, size, limit_bytes, checksum?, original_key?, file_key?, preview_key?, complaint_id?, purpose?, resolution_no?, attempts, lease_token?, lease_until?, next_attempt_at?, last_claimed_at?, created_at, upload_expires_at, expires_at?, completed_at?, finished_at?, deleted_at?
> - `outbox`, `processed_event`, `erased_owner` (hashes of accounts deleted in the last 10 minutes)
>
> `original_key` is empty once the original has been deleted, which happens as soon as the file is ready or has failed. `owner_id` is emptied when the resident deletes the account. A removed file keeps its record, without files or owner.

**Section 7**, replace the numbered list and the last two paragraphs with:

> 1. The client requests an upload; `media-service` reads the city's size limit from `catalog-service` and issues a 15-minute S3 upload policy for exactly the declared length.
> 2. The client uploads the file directly to S3 and confirms the upload.
> 3. The service scans the whole file, then checks its actual type, dimensions and length.
> 4. In an isolated container it removes metadata, creates a preview and converts the file: photos to JPEG, video to MP4 without sound.
> 5. The file gets status `READY`, and the original is deleted. A file that cannot be accepted gets `FAILED` with a reason, and nothing of it is kept.
>
> A complaint can be submitted while its files are still being processed. It can be closed only with evidence in status `READY`. If processing fails for all of a complaint's files, the author sees this in "My complaints" (what they can do then is decided with the complaint step). `complaint-service` attaches files through an internal call; a file is attached once. If the complaint or the closure is then not saved, `complaint-service` releases the files.
>
> Files are private. The uploader sees an own unattached file; for an attached file `complaint-service` checks permission and asks for a link that lasts 10 minutes. Unattached files are deleted 24 hours after the upload request or release. The number of files per complaint is checked at submission and closing.

**Section 8:** replace the resident row "`/media/uploads`, `/media/{id}/complete`" and add the portal rows:

> | POST | `/media/uploads`, `/media/{id}/complete` | File upload |
> | GET, DELETE | `/media/{id}` | Own file: status; remove while unattached |
> | POST | `/staff/media/uploads`, `/staff/media/{id}/complete` | Evidence upload |
> | GET, DELETE | `/staff/media/{id}` | Own file: status; remove while unattached |

In the error table the row `MEDIA_LIMIT_EXCEEDED` stays and now also covers a file over the size limit.

**Section 9:** "`staff.blocked.v1`, `citizen.deleted.v1` | complaint" becomes two rows: "`staff.blocked.v1` | complaint" and "`citizen.deleted.v1` | complaint, media". Add: "`media.ready.v1` holds `mediaId`; `media.failed.v1` holds `mediaId` and a fixed reason code."

**`TESTING.md` section 3:** consumer `media-service`, provider `catalog-service` is added; `api-gateway` to `media-service` falls under the existing row.

## 4. Functional behaviour

### 4.1 Roles and ownership

| Caller | `/media/...` | `/staff/media/...` |
|---|---|---|
| Guest | 401 | 401 |
| Resident with confirmed email | Own files | 401 (no staff session) |
| Executor | 401 (no resident session) | Own files |
| Controller, portal admin, platform admin | 401 | 403 |

A file belongs to one account (`RESIDENT` or `STAFF` plus ID). Another account's file, an unknown ID, a removed file and a cleaned-up file all answer 404, so existence is not revealed. There is no user route to somebody else's file, for any role.

### 4.2 Upload

1. **Request** with `kind` (`PHOTO` or `VIDEO`), `size` in bytes and, for a resident, `cityId`. No file name and no content type are sent.
2. The service asks the catalog for the city's limits. Effective limit = the smaller of the city's size limit for the kind and the technical ceiling of 268,435,456 bytes (OI-03). `size` over it: 422 `MEDIA_LIMIT_EXCEEDED`.
3. **Cap**, under a per-account lock: the places in use are the account's unattached files that are not removed (any status) plus its removed files whose upload permission has not yet expired. With 30 in use: 429 `RATE_LIMITED` with `Retry-After` = seconds until the first place becomes free.
4. The answer holds the storage address, the form fields and the permission's expiry. The policy allows one key, content type `application/octet-stream` and exactly `size` bytes, for 15 minutes.
5. **Complete**: the service checks that the object exists, then sets `PROCESSING`. Nothing uploaded: 409 `CONFLICT`. Repeated, also after `READY`, `FAILED` or attachment: 200 with the current state, no second job. On a removed file: 404.

The count limits of CMP-03 (`max_photos`, `max_videos`) are not applied at upload.

A permission cannot be revoked and can be used again until it expires. The worker reads the uploaded object **once** and works only on that copy. An object that appears again for a file that is `READY`, `FAILED` or removed is never read and is deleted by the sweep (4.8).

### 4.3 States

```mermaid
stateDiagram-v2
    [*] --> UPLOADING: upload requested
    UPLOADING --> PROCESSING: complete
    PROCESSING --> READY: scan, checks and conversion passed
    PROCESSING --> FAILED: reason
    UPLOADING --> [*]: removed, expired, account deleted
    PROCESSING --> [*]: removed, expired, account deleted (unattached only)
    READY --> [*]: the same
    FAILED --> [*]: the same
```

`READY` and `FAILED` are final. Removal is possible only while unattached; it also stops a running job.

### 4.4 Processing

In this order, on one local copy:

| Step | Refusal reason |
|---|---|
| Copy from storage; SHA-256; size not above the stored limit | `TOO_LARGE` |
| Scan of the whole copy | `UNSAFE` |
| Type from content; it must be an accepted format of the declared `kind` | `UNSUPPORTED_FORMAT` |
| Readable to the end; dimensions checked before full decoding | `DAMAGED`, `TOO_LARGE` |
| Video length | `TOO_LONG` |
| Conversion and preview | `DAMAGED`; `PROCESSING_FAILED` after 3 attempts |

- **Accepted.** Photo: JPEG, PNG, WebP, HEIC. Video: MP4, MOV, WebM with H.264, HEVC, VP8, VP9 or AV1 video. Anything else, including GIF, AVIF, audio only, or a video declared as a photo, is `UNSUPPORTED_FORMAT`.
- **Limits** (fixed rules, CMP-03). Photo: width × height at most 100,000,000. Video: long side at most 4096 and short side at most 2160 (OI-01); length in whole seconds, rounded down, at most 300 (OI-02). Length and dimensions are those of the decoded content, also when the header claims less or they change during the stream.
- **Photo result.** Through libvips with libheif. JPEG, sRGB, orientation applied, long side at most 4096; a tiled HEIC gives the whole picture.
- **Video result.** MP4, H.264, 8-bit BT.709 (HDR scaled first, then tone-mapped), one video stream and no other stream, rotation applied, long side at most 1920 and short side at most 1080, width and height even (rounded down), playable before fully downloaded.
- **Metadata.** Results and previews carry no tag copied from the source: no location, time, device, author, software, comment, XMP, IPTC, EXIF, ICC profile, embedded thumbnail, auxiliary image, chapters, subtitle, data or cover-art track, and no bytes after the end of the picture (such as the video of a Motion Photo). Always re-encoded, never copied through.
- **Damaged.** A truncated or partly unreadable file fails; it is not repaired silently. A cut WebM that never recorded its length cannot be told from a shorter one and may become `READY`.
- Results are not scanned again when virus signatures are updated (OI-09).

### 4.5 Retries and outages

- A job is taken with a lease and a token; only the current token can finish. A crash, hang, kill or time limit uses up one of 3 attempts; the job is taken again after the lease or retry delay.
- A failure while storage, scanner, database or the container runtime does not answer is an **outage**: the attempt is given back and the job retried every 30 s. A normal shutdown also gives it back. Only an explicit "clean" verdict of the scanner lets processing continue.
- 24 hours after `completed_at` a file still `PROCESSING` fails with `PROCESSING_FAILED`. For an unattached file the 24-hour cleanup of 4.8 comes first.
- Status, result keys and the event are saved in one transaction. Each attempt writes to its own keys; other attempts' objects are removed by the sweep.

| Unavailable | Effect |
|---|---|
| Catalog (down, over 3 s, or 5xx) | Upload request: 502 `UPSTREAM_UNAVAILABLE`, nothing stored. Completion, processing, reading, removal, attaching and links work |
| Storage | Upload request succeeds (the permission is signed locally); the upload itself fails; complete answers 503; processing waits; removals are recorded and objects deleted later |
| Scanner or container runtime | Files stay `PROCESSING`; everything else works; readiness stays 200 |
| RabbitMQ | Uploads and processing work; events and the deletion of accounts follow when it returns |
| Database | Public and internal routes answer 503; recovers without a restart |
| `media-service` | Gateway answers 502; other features work; account deletion succeeds and is applied later |
| `identity-service` | Media user routes answer 502 (no session check) |

### 4.6 Attaching, releasing and reading (internal)

- **Attach** takes a complaint ID, owner, city, purpose (`REPORT` for a resident's files, `EVIDENCE` with `resolutionNo` for an executor's) and 1 to 30 distinct file IDs. All or nothing. Each file must exist, belong to that owner and city, be `PROCESSING` or `READY`, not be expired (`expires_at` later than now), and be unattached or already attached with exactly the same complaint, purpose and resolution number. Attaching removes the expiry. The same request repeated answers 200 and changes nothing, also when a file has meanwhile become `FAILED` or its owner has deleted the account. A file whose owner has deleted the account cannot be attached anew.
- **Release** takes a complaint ID, purpose, `resolutionNo` and file IDs. Files attached exactly so become unattached, with `expires_at` = now + 24 h; a file of a deleted account is removed instead. Files not attached so are left as they are, so repeating is safe. Released files count towards the cap.
- **Rule for steps 5 and 6.** `complaint-service` must record that it is attaching before it calls, and release the files if the complaint or closure is not saved, also after its own crash. It never releases files of a saved complaint or closure. Without a release an attached file is kept.
- **Facts** returns kind, status, reason, size, owner, city and attachment of the listed files; unknown and removed IDs are left out.
- **Links** takes a complaint ID and file IDs. All must be attached to that complaint, otherwise 404 for the whole call. A `READY` file gets a file link and a preview link, each valid 600 s; other files get none. Who may see them is decided by the caller.
- An issued link works until it expires, also after the file is hidden or the permission lost.

### 4.7 Reading and removing as the uploader

Status, reason and, while unattached, the expiry time. A preview link (600 s) is given only for an own, `READY`, unattached file. After attachment the own route shows the status but no link. Removal of an unattached file takes effect at once; of an attached file it answers 409 `CONFLICT`. There is never a link to an upload.

### 4.8 Deletion

| What | When |
|---|---|
| Original | Right after `READY` or `FAILED` is saved; if storage fails, as soon as it answers again |
| An object that appears again in the upload bucket for a `READY`, `FAILED` or removed file | Within 2 minutes of appearing, also after the permission has expired (a slow upload) |
| Everything of a failed file | At failure: no result, no preview, no original. The record with status and reason stays |
| Removed file | Objects within 1 minute; the record stays, without owner once the permission has expired |
| Unattached file at `expires_at` | By the cleanup that runs every hour |
| Account deleted (`citizen.deleted.v1`) | Unattached files as removed; attached files: `owner_id` emptied, files kept |
| Attached file | Never in this step |

- **The database decides races.** Attach, release, removal, cleanup and account deletion each change the row under a lock or by a conditional update, and only then are objects deleted. A file is either attached and complete, or removed; never attached without its objects. Storage expiry rules are not used.
- **The sweep deletes only what its own database knows.** It never deletes an object whose media ID has no record there. Records are never deleted, so a late upload is still recognised. A service pointed at another installation's bucket therefore deletes nothing in it.

## 5. Technical design

### 5.1 Boundaries

```mermaid
flowchart LR
    C[client] --> GW[api-gateway]
    C -- upload, download by signed link --> S3[(S3)]
    GW --> MED[media-service]
    MED -. internal HTTP .-> CAT[catalog-service]
    MED --> DB[(media)]
    MED --> S3
    MED --> AV[ClamAV]
    MED -- one per job --> T[tools container]
    MED --> MQ{{RabbitMQ}}
    ID[identity-service] --> MQ
    MQ -- citizen.deleted.v1 --> MED
    CMP[complaint-service, step 5] -. internal HTTP .-> MED
```

`media-service` owns file records and objects and nothing about complaints beyond the attachment fields. It reads no other database and knows nothing of moderation (invariants 2 and 5). Layout `domain / application / infrastructure / api`; `domain/` imports no framework; time only through `Clock`. Ports: storage, scanner, `MediaProcessor`, city limits.

### 5.2 Data model (`media` database)

Tables `media`, `outbox`, `processed_event`, `erased_owner`; columns as in the section 5 wording of 3.3. Database constraints: allowed values of `owner_type`, `kind`, `status`, `reason`, `purpose`; `reason` set exactly when `FAILED`; `file_key` and `preview_key` set exactly when `READY` and not removed; `resolution_no` set exactly when `purpose` is `EVIDENCE`; `complaint_id` and `purpose` set together. Index on unattached and removed files by owner. A removed row has `deleted_at` set; `owner_id` is emptied once `upload_expires_at` has passed, or at account deletion.

### 5.3 Public API (OpenAPI first)

Under `/api/v1`. Schemas are closed; unknown fields are 400.

| Operation | Body | Success | Errors |
|---|---|---|---|
| `POST /media/uploads` (`createUpload`) | `{kind, size, cityId}` | 201 `UploadTicket` | 400, 401, 403, 422, 429, 502, 503 |
| `POST /staff/media/uploads` (`createStaffUpload`) | `{kind, size}` | 201 `UploadTicket` | the same |
| `POST /media/{id}/complete`, staff twin | none | 200 `MediaItem` | 400, 401, 403, 404, 409, 502, 503 |
| `GET /media/{id}`, staff twin | | 200 `MediaItem` | 400, 401, 403, 404, 502, 503 |
| `DELETE /media/{id}`, staff twin | | 204 | 400, 401, 403, 404, 409, 502, 503 |

- `UploadTicket` `{id, upload: {url, fields}, expiresAt}`.
- `MediaItem` `{id, kind, status, size, attached, reason?, expiresAt?, preview?: {url, expiresAt}}`. `expiresAt` only while unattached; `reason` only when `FAILED`; `preview` as in 4.7. No keys, checksum, owner or city.
- 400 `VALIDATION_FAILED` with `errors` naming the field: `size` not a whole number of at least 1; bad `kind`; malformed `cityId` or ID; unknown `cityId`; for a resident, a disabled or unpublished city (OI-04).
- 422 `MEDIA_LIMIT_EXCEEDED` names `size`. `MEDIA_LIMIT_EXCEEDED` is added to `ProblemCode`; no other new code.
- `POST` and `DELETE` need an allowed `Origin` and `x-msrp-csrf: 1`. Answers carry `Cache-Control: no-store`.
- Access: the gateway introspects the resident or staff session with audience `media-service`; the service checks the gateway credential, the assertion, account type, role and ownership. The gateway routes are listed one by one.

### 5.4 Internal API

In `internal.yaml`. Never routed by the gateway.

| Operation | Credential | Body and answer | Errors |
|---|---|---|---|
| `POST /internal/media/attachments` | complaint | `{complaintId, ownerType, ownerId, cityId, purpose, resolutionNo?, mediaIds}` to 200 `{items: [MediaFacts]}` | 400; 401; 404 unknown, removed, expired or another owner's file; 409 wrong city, `UPLOADING`, `FAILED`, attached otherwise; 503 |
| `POST /internal/media/releases` | complaint | `{complaintId, purpose, resolutionNo?, mediaIds}` to 204 | 400, 401, 503 |
| `POST /internal/media/query` | complaint | `{mediaIds}` (1 to 100) to `{items: [MediaFacts]}` | 400, 401, 503 |
| `POST /internal/media/links` | complaint | `{complaintId, mediaIds}` (1 to 100) to `{items: [{id, status, file?: {url, expiresAt}, preview?: {url, expiresAt}}]}` | 400, 401, 404, 503 |

`MediaFacts` `{id, kind, status, reason?, size, ownerType, ownerId?, cityId, attachment?: {complaintId, purpose, resolutionNo?}}`. Purpose must match the owner type (400). Errors name the position of the refused ID. `media-service` has two credentials, which must differ: the gateway's opens only public operations, the complaint's only `/internal`. `/health/live` and `/health/ready` are open; ready depends on the database only.

**Catalog:** `GET /internal/cities/{cityId}/file-limits`, credential `CATALOG_MEDIA_TOKEN`, which opens nothing else; identity's and the gateway's do not open it. 200 `{published, maxPhotos, maxPhotoBytes, maxVideos, maxVideoBytes}`, also for a disabled city; 404 unknown city; 503 never read or a setting missing (never replaced by a constant).

### 5.5 Events and the outbox

| Event | Data | Publisher | Queue |
|---|---|---|---|
| `media.ready.v1` | `{mediaId}` | media | none yet (step 5) |
| `media.failed.v1` | `{mediaId, reason}` | media | none yet (step 5) |
| `citizen.deleted.v1` (unchanged) | `{citizenId}` | identity | new `media.events` with `media.events.dlq` |

- One event per transition to `READY` or `FAILED`; none for a removed file. Through the outbox (invariant 6).
- `media.events` is declared by both the identity relay and the media consumer, so nothing is lost before media's first start. The consumer stores `eventId`; a message that can never be processed goes to the dead-letter queue, a temporary failure never does.
- The relay moves to a shared package (`service-kit` subpath) and takes the queues to declare as a parameter. `notification.events` and its dead-letter queue keep **exactly** their names, arguments and bindings (a different argument would stop all emails on an existing broker). Interval, batch, ordering, confirm-before-mark, timeout and log lines are unchanged. The identity and notification integration and contract tests, outages included, must pass unchanged.

### 5.6 Storage

Two private buckets (uploads, results), created at service start, with no anonymous access; never `map-tiles`. Keys are built by the service and hold IDs only: `<mediaId>` for the upload; `<mediaId>/<attempt>/file` and `/preview` for results. The service sets the content type of results. Signed addresses use `S3_PUBLIC_ENDPOINT` (equal to `S3_ENDPOINT` locally). Only standard S3 functions; the MinIO image is pinned by digest and gets a health check.

### 5.7 Scanner

A pinned `clamav/clamav-debian` 1.5 container (the `clamav/clamav` image has no arm64 build), streamed to by the service. `StreamMaxLength`, `MaxFileSize` and `MaxScanSize` are each above the 256 MiB ceiling (by default 100 MB + 1 byte is already refused) and `AlertExceedsMax` is **on**. Values: 300 MB per stream and per file, 1,200 MB per scan. A reply that the stream size limit was exceeded counts as an exceeded limit, not as an outage. A file with a reported exceeded limit, an error reply, a timeout or no complete verdict is never `READY`: an exceeded limit fails it with `PROCESSING_FAILED` and logs an error line with the code `SCAN_LIMIT_EXCEEDED`; the rest are retried. Signatures: a volume with daily updates locally; in CI from the pinned image. The local and CI scanner also loads one **test signature** matching the text `MSRP-TEST-SIGNATURE-7f3a` anywhere in a file, so that a scan of the end of a large file can be proved (EICAR counts only at the start of a file); production does not load it. The image changes the owner of its signature directory at start, so nothing there may be mounted read-only. Signatures are reloaded without keeping a second copy in memory (`ConcurrentDatabaseReload no`); scans wait meanwhile.

### 5.8 Processing isolation

A pinned image `infra/media-tools` (Debian 13: FFmpeg 7.1, libvips 8.16, libheif, libde265; no x265 encoder and no exiftool in the product image), one container per job, behind the `MediaProcessor` port: no network; read-only root; all capabilities dropped; no new privileges; non-root; memory limit (photo 1 GiB, video 2 GiB; to confirm for a 100-megapixel HEIC and in CI); CPUs photo 2, video 4 (or all the host has); 256 processes; bounded temporary space; the time limits of DF-14; it sees only its job's input and output; no storage, database or token values. Only the needed demuxers and decoders, local files only. A container over its time is killed **by name**. Containers carry a label `msrp.media.job` with the instance port; at start the service removes only its own leftovers and work files. At most one input copy per worker is on disk. Production must not give the service a Docker socket and needs another adapter.

### 5.9 Configuration

| Variable | Value |
|---|---|
| `MEDIA_DATABASE_URL`, `MEDIA_TEST_DATABASE_URL` | database `media`, `media_test` |
| `MEDIA_SERVICE_PORT` (3006), `MEDIA_SERVICE_URL` | gateway uses the URL |
| `MEDIA_GATEWAY_TOKEN`, `MEDIA_COMPLAINT_TOKEN`, `CATALOG_MEDIA_TOKEN` | `<generate>` |
| `MEDIA_UPLOAD_BUCKET`, `MEDIA_BUCKET` | `media-uploads`, `media-files` |
| `S3_PUBLIC_ENDPOINT` | `${S3_ENDPOINT}` |
| `CLAMAV_HOST`, `CLAMAV_PORT` | loopback, 3310 |
| `MEDIA_TOOLS_IMAGE` | `msrp-media-tools` |
| `MEDIA_RETRY_SECONDS` (30), `MEDIA_LEASE_SECONDS` (60), `MEDIA_SWEEP_SECONDS` (60), `MEDIA_CLEANUP_SECONDS` (3600) | |
| `MEDIA_PHOTO_TIMEOUT_SECONDS` (60), `MEDIA_VIDEO_TIMEOUT_SECONDS` (1200) | |

Constants (not ADM-08 settings): 15-minute permission, 600 s links, 24 h expiry and processing deadline, 30 places, 3 attempts, the ceiling, CMP-03 fixed rules.

### 5.10 Upgrade, tests and CI

- **Existing installations.** `pnpm env:start` is enough: it adds the variables, creates `media`, starts ClamAV, builds the tools image, migrates, and the service creates its buckets. No volume is deleted and no existing data changes; events still unsent are delivered. `pnpm dev` alone stops at a missing variable. The first start downloads and builds two images (about 1.5 GB on disk). Docker needs about 6 GB of memory for MSRP (ClamAV about 1.4 GB at start; memory during a signature reload to be confirmed).
- **Test isolation.** API stack: own database `media_api` (recreated), buckets `media-uploads-api` and `media-files-api` (emptied), port 4006, own tokens, broker space, container label, short sweep, cleanup and retry intervals. Integration tests use their own `-test` database and buckets. `env.spec.ts` checks that no database **or bucket** name equals the development one. `log-scan.spec.ts` lists the media log and searches for tokens and signed links.
- **CI.** Every job that runs `infra:up` now starts ClamAV; the media integration tests get a job of their own; job time limits and memory are set after one measured run (test plan 4.2). No test is skipped to fit.
- **Fixtures.** Small generated files with invented coordinates; what the product image cannot produce (tiled HEIC, HEVC HDR clip) is committed, with invented metadata. Limit-size and harmful files are made at run time; no EICAR file is committed.
- **Contracts.** Pacts: gateway to media, media to catalog, message pact identity to media. Complaint pacts come with steps 5 and 6.

### 5.11 Logs

Route patterns, correlation ID, media ID, status, reason, attempt, duration, outage and error kind. **Never**: signed links or their query, policy fields, tokens, connection strings, account emails, metadata values, scanner signature names, or raw output of the tools (it can quote metadata).

### 5.12 Permission matrix

The eight public operations of 5.3 are added with every role of 4.1 and "own / other account". The five internal operations (four of media, one of the catalog) have a separate credential test; `gateway-bypass.spec.ts` covers the media routes.

### 5.13 Build order

1. Remaining proofs: memory during a signature reload; memory and time in CI; a real phone file at the human check.
2. Documentation wording; contracts and pacts.
3. Domain: states, limits, types, attach, release and expiry rules, with unit tests.
4. Database, storage, catalog read, public routes, gateway, permission matrix.
5. Scanner, processor, jobs, sweep and cleanup; integration tests.
6. Shared outbox relay, identity queue, media consumer; identity regression.
7. Internal routes; API stack and scenarios (API-18, one photo and one video end to end); CI.
8. Full gate (`lint`, `typecheck`, unit, contract, integration, API, Storybook, e2e) and one manual upgrade.

## 6. Non-functional requirements

| Area | Target | Criteria |
|---|---|---|
| Performance NFR-04 | p95 under 500 ms: own status, facts, links; also the upload request | AC-NFR-01 |
| Processing | Ordinary files: photo within 10 s, video within 2 min. Worst case (300 s 4K HDR): within 10 min on 4 CPUs (OI-06; the proof suggests about 4 min) | AC-NFR-02, AC-NFR-05 |
| Fairness and capacity | A photo does not wait for videos; accounts take turns; 30 places per account | AC-NFR-02, AC-47, AC-11, AC-12 |
| Reliability NFR-06 | No file lost by an outage; none `READY` unscanned; one event per result | AC-36 to AC-46 |
| Security | Private storage, isolated processing, separate credentials, hostile input never 5xx | AC-09, AC-10, AC-35, AC-48, AC-NFR-03 |
| Privacy PRV-05, PRV-07 | No source metadata or sound; no original left | AC-18 to AC-24, AC-59 |
| Logs | No links, file names, personal data or secrets | AC-NFR-04 |

Security and performance specialist passes are required (`risk.md` 3). No accessibility pass (no screen). Alerts are error log lines until the observability stack exists.

## 7. Open items

Not covered by D-01 to D-06 or the accepted defaults. The criteria are written to the recommendation.

| ID | Question | Recommendation |
|---|---|---|
| OI-01 | What exactly is "4K"? | Long side at most 4096 and short side at most 2160, in either orientation: covers 3840×2160 and 4096×2160. AC-27 |
| OI-02 | How is "at most 5 minutes" measured? A phone's "5:00" is often a few hundredths longer | Whole seconds, rounded down, at most 300. AC-28 |
| OI-03 | CMP-03 makes sizes settings, but the scanner needs a fixed ceiling | 256 MiB per file. A higher city value behaves as the ceiling; step 8 refuses it on entry. AC-08 |
| OI-04 | Uploads for a disabled or unpublished city | Residents: refused. Executors: allowed, so that existing complaints can be finished, as with inactive units. AC-07 |
| OI-05 | Besides the 30 places, nothing limits the rate of upload requests, so an account can cause up to 30 uploads and conversions every 15 minutes | Accept now; decide before launch with the search rate limit (project OI-01). No criterion |
| OI-06 | DF-06 gives 10 s and 2 min without saying for which files; the worst allowed video cannot meet 2 min | Targets for ordinary files (photo up to 3024×4032 and 10 MB; video 60 s, 1920×1080, 30 fps, under 60 MB). Worst case: 10 min. AC-NFR-02, AC-NFR-05 |
| OI-07 | DF-04 counts unattached files; removing one while its permission still works would give unlimited storage | A removed file keeps its place until its permission expires (at most 15 minutes). A resident who replaces many files may briefly meet the limit. AC-11, AC-12 |
| OI-08 | A file attached for a complaint that was never saved would be kept for ever | Build the internal release now and bind steps 5 and 6 to the rule of 4.6. AC-53 |
| OI-09 | Stored results are not rescanned when virus signatures improve | Accept: every result is re-encoded from a scanned file; revisit before launch. No criterion |

## 8. As built

Accepted on 2026-12-25, commit `a08b0da`. Built as specified, with these differences:

- DF-14: the time limit for one file covers the conversion container, not the download or the scan. The scan has its own limit of 150 s.
- 5.8: `ffprobe` restricts containers only. With a list of codecs it refuses every video with sound.
- A cut-off HEIC file is refused as `DAMAGED` before conversion.
- Added after review: `last_claimed_at` (files of one account cannot hold up others) and `erased_owner` (an upload cannot overtake the deletion of its account).
- Added after the security pass: a job is stopped when its output exceeds 10 files or 1 GiB; a fast writer can exceed it for a moment.

Open: files of a real phone (AC-15). How AC-03, AC-28 and AC-64 are read: `reviews/human-review.stage1-media.md`, Q-1 to Q-3.
