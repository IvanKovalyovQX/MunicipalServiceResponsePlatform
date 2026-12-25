# Acceptance criteria: stage1-media

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "DF", "D-", "OI-" and section numbers refer to `spec.md`; the tables, schemas and rules they name are part of the criterion.

## Test conditions

- A local test environment with default settings. Each service and container can be started, stopped and suspended on its own. The API is under `/api/v1`, `media-service` at `http://localhost:3006`, storage at `http://localhost:9000`. Requests outside the applications send the application's `Origin` and `x-msrp-csrf: 1`.
- City A "Test City" and city B "Second Test City" (`SEED_SECOND_CITY=true`), both with the initial limits: photo 10,485,760 bytes, video 104,857,600 bytes.
- Accounts: residents R1, R2 (confirmed email, password `Quiet-Meadow-2026`); staff with 2FA: PL (platform admin), PA-A, CO-A, EX-A and EX-A2 (executors of A), EX-B (executor of B).
- **To upload** means: request an upload, send the returned form with the file to storage, call complete. A resident uploads for city A unless stated.
- **Internal calls** use `MEDIA_COMPLAINT_TOKEN` from `.env`, with invented complaint IDs C1, C2. **To fetch the result** of a `READY` file means: attach it to a new complaint ID, call links, download.
- Records are read, and where stated changed, with SQL on the `media` database (spec 3.3). "Buckets" are `media-uploads` and `media-files`, listed with the storage root account. Events are read from a temporary queue bound to `msrp.events`. Downloaded files are inspected with `exiftool` and `ffprobe`, installed for testing.
- Test files, all with invented data: **PHOTO-GPS** a 4000×3000 JPEG (sensor) with EXIF GPS 10.5 N 20.5 E, camera "TestCam", a capture time, XMP, IPTC, a comment, an embedded thumbnail, an ICC profile and orientation 6, with a red square at the sensor's top-left, and a short MP4 with a location tag appended after the picture (as a Motion Photo); **HEIC-TILED** a tiled 3024×4032 HEIC with GPS and an orientation; **PNG**, **WEBP** 800×600; **MP4-SOUND** 10 s 1920×1080 H.264 with AAC sound, location and creation-time tags, a chapter, a subtitle track and cover art; **MOV-HDR** 10 s 4K portrait HEVC HDR with rotation flag and location; **WEBM** 10 s VP9 with sound.
- **Test signature** means the text `MSRP-TEST-SIGNATURE-7f3a` (spec 5.7). Harmful files are generated at run time.
- "Exactly N bytes" files are valid files padded to that length (a JPEG with bytes after its end; an MP4 with a padding box).
- A criterion starts from no files of the accounts used, including no unexpired upload permission.

## Upload, limits, permissions

**AC-01** (P1) ← CMP-02, CMP-03, DF-02, DF-12
- Given R1 and EX-A signed in
- When each uploads PNG as `PHOTO` and MP4-SOUND as `VIDEO` on the own routes
- Then the request answers 201 with `id`, `upload.url`, `upload.fields` and `expiresAt` 15 minutes ahead (±1 min); storage accepts the form; complete answers 200 `PROCESSING`; within 2 minutes the file's own `GET` shows `READY`, `attached: false`, `expiresAt` 24 hours after the request (±1 min), and a preview link that downloads a JPEG with a long side of at most 480 px.

**AC-02** (P1) ← CMP-03, DF-03
- Given R1
- When uploads are requested for `PHOTO` with `size` 10485760 and 10485761, and `VIDEO` with 104857600 and 104857601; and EX-A requests the same four
- Then 10485760 and 104857600 answer 201; the other two answer 422 `MEDIA_LIMIT_EXCEEDED` naming `size`, and no record exists for them.

**AC-03** (P1) ← CMP-03, DF-03, DF-12
- Given a photo and a video of exactly 10,485,760 and 104,857,600 bytes
- When they are uploaded; and, for a ticket of `size` 1000, forms with 0, 999, 1001 and 10,485,761 bytes are sent to storage, as are forms with a changed `key`, bucket or content type
- Then the two limit files become `READY`; storage refuses every other form and no object appears.

**AC-04** (P2) ← CMP-03
- Given R1
- When uploads are requested with `size` 0, -1, 1.5 and "10", without `kind`, with `kind` `AUDIO`, with `cityId` `abc`, an unknown city ID, an extra field `fileName`, and no body
- Then each answers 400 `VALIDATION_FAILED`, never 5xx, and no record is created.

**AC-05** (P2) ← DF-12
- Given a ticket for R1
- When the form is sent 16 minutes after the request; and, for another ticket, complete is called before anything is sent
- Then storage refuses the first; the second answers 409 `CONFLICT` and the file stays `UPLOADING`.

**AC-06** (P1) ← DF-03, ADM-08, invariant 9
- Given `max_photo_bytes` of city A set to 1000 by SQL on the `catalog` database, and a ticket issued before for 2000 bytes
- When R1 requests photos of 1000 and 1001 bytes for A and 1001 bytes for B, EX-A requests 1001 bytes, and the earlier ticket is uploaded and completed; then the value is set to 0 and 1 byte is requested for A; then the row is deleted
- Then 1000 and B's 1001 answer 201; A's 1001 and EX-A's answer 422; the earlier file is processed against its own limit (not `TOO_LARGE`); with 0 the answer is 422; with the row missing 502 `UPSTREAM_UNAVAILABLE`.

**AC-07** (P2) ← OI-04
- Given city B disabled in `geo` for 2 minutes
- When R1 requests an upload for B and EX-B requests one
- Then R1 gets 400 on `cityId`; EX-B gets 201.

**AC-08** (P2) ← OI-03
- Given `max_video_bytes` of city A set to 1,000,000,000 by SQL
- When R1 requests `VIDEO` of 268435456 and 268435457 bytes
- Then the first answers 201 and the second 422.

**AC-09** (P1) ← ROLE-02, DF-01
- Given each caller of spec 4.1 and a guest
- When each calls upload, complete, get and delete on `/media` and `/staff/media`; a `POST` and a `DELETE` are sent without `x-msrp-csrf` and with a foreign `Origin`; and a staff session is blocked and then used
- Then the answers are those of the table in 4.1 (401, 403 or allowed); the CSRF cases answer 403 `CSRF_REJECTED`; the blocked session answers 401; refused calls change nothing.

**AC-10** (P1) ← ROLE-02, PRV-01, DF-08
- Given a `READY` file of R1 and one of EX-A
- When R2, EX-A2, EX-B and the other owner call get, complete and delete on them through either route, and an unknown ID is used
- Then every call answers 401 or, with a session of the route's kind, 404 `NOT_FOUND` identical to the unknown ID; both files are unchanged.

**AC-11** (P1) ← DF-04, OI-07
- Given R1 with 29 unattached files of mixed statuses, including `UPLOADING` and `FAILED`
- When one upload is requested, then another; then R1 removes a file whose ticket is still valid and requests again; then that file's `upload_expires_at` is moved to the past by SQL and R1 requests again; and, from 29 again, five requests are sent at the same moment
- Then the 30th answers 201; the 31st 429 `RATE_LIMITED` with `Retry-After` of 1 to 86,400 s (at least 1 also when the cleanup is overdue); right after the removal still 429 with `Retry-After` at most 900; after the ticket expired 201; of the five exactly one answers 201. R2 can still upload, and attached files of R1 do not count.

**AC-12** (P1) ← DF-04, OI-07
- Given R1 with no files
- When "request, send to storage, remove" is repeated 40 times within 10 minutes with 1 MB files
- Then only the first 30 requests answer 201, the rest 429; 2 minutes later the buckets hold none of these objects.

**AC-13** (P2) ← CMP-09, DF-12
- Given an uploaded object
- When complete is called twice in turn and, for another file, twice at once; again after `READY` and after attachment; and on a removed file
- Then each answers 200 with the current state, the removed one 404; each file is processed once and has exactly one `media.ready.v1`.

**AC-14** (P2) ← CMP-03, D-04
- Given storage running
- When a browser preflight for `POST` to the upload address is sent with `Origin` `http://localhost:5173` and `http://localhost:5174`
- Then both are allowed.

## Formats and content

**AC-15** (P1) ← CMP-03, DF-02
- Given PHOTO-GPS, HEIC-TILED, PNG, WEBP, MP4-SOUND, MOV-HDR and WEBM
- When each is uploaded with its kind and its result fetched
- Then all become `READY`; photo results are JPEG; video results are MP4 with H.264, `yuv420p`, BT.709 primaries, transfer and matrix, and the index before the data; HEIC-TILED gives the whole upright picture (no single tile, no black or repeated parts); in the results of HEIC-TILED and MOV-HDR each known colour patch is at its place and within 25 of 255 per channel of its expected value. By hand: the videos play in a current browser and a real phone's HDR video looks natural.

**AC-16** (P1) ← CMP-03, DF-02
- Given files: a GIF, an AVIF, a PDF, a text file, a ZIP, an SVG, a 1-byte file, an audio-only MP4, a video in an unlisted codec (MPEG-2 in MP4), a PNG declared as `VIDEO`, and MP4-SOUND declared as `PHOTO`
- When each is uploaded
- Then each becomes `FAILED` with `UNSUPPORTED_FORMAT`.

**AC-17** (P2) ← DF-02, DF-17
- Given an animated WebP, an animated PNG and a transparent PNG
- When uploaded and fetched
- Then animated files give one still picture; transparent areas are white.

**AC-18** (P1) ← PRV-05, DF-02
- Given PHOTO-GPS and HEIC-TILED
- When each file link and preview link is downloaded and inspected
- Then none has GPS, camera, time, software, author, comment, XMP, IPTC, EXIF, ICC, an embedded thumbnail or auxiliary image; the bytes contain neither "TestCam" nor any other invented tag value of the source; nothing follows the end of the picture.

**AC-19** (P1) ← DF-02, D-03
- Given PHOTO-GPS (orientation 6)
- When fetched
- Then the result is 3000×4000, upright, with the red square at the top right, and needs no orientation tag.

**AC-20** (P1) ← PRV-05, D-02
- Given MP4-SOUND, MOV-HDR and WEBM
- When the results and previews are inspected
- Then each result has exactly one video stream and no audio, subtitle, data, cover-art stream or chapter; no location, creation time (absent or zero), device or title tag from the source; the preview JPEG has no metadata.

**AC-21** (P1) ← DF-02, D-03
- Given MOV-HDR with a rotation flag
- When fetched
- Then the result and preview are upright portrait, with no rotation flag left.

**AC-22** (P2) ← D-03, DF-17
- Given photos 6000×4000, 3000×6000 and 800×600, videos 3840×2160, 2160×3840, 4096×2160, 641×361 and 640×360, and a 120 fps video
- When fetched
- Then photo results are 4096×2731 (±1), 2048×4096 and 800×600; video results 1920×1080, 1080×1920, 1920×1012, 640×360 and 640×360 (width and height even, rounded down), at most 60 fps; previews keep the proportions with a long side of at most 480 px.

**AC-23** (P1) ← D-01, PRV-05
- Given PHOTO-GPS and a text file uploaded by R1
- When each has its final status and 1 minute has passed
- Then `media-uploads` holds no object for either; `media-files` holds exactly the file and preview of the first and nothing of the second; `original_key` is empty in both records.

**AC-24** (P1) ← D-01, DF-12, PRV-05
- Given four tickets still within 15 minutes, whose files are `READY`, `FAILED`, removed, and expired by SQL and cleaned up
- When a picture with GPS is sent with each form again; and, for the `READY` one, the object is also put back after `upload_expires_at` has passed (with the storage root account)
- Then within 2 minutes of each sending no object of these files is in `media-uploads`; statuses and results are unchanged, and the `READY` result is still the first picture.

**AC-25** (P1) ← spec 4.8, DF-16
- Given `media-files` and `media-uploads` holding files of the development database, and in each an object `00000000-0000-4000-8000-000000000000` that no record knows
- When a second `media-service` with an empty, migrated database, the same buckets and a RabbitMQ virtual host of its own runs beside the first, both with `MEDIA_SWEEP_SECONDS=1` and `MEDIA_CLEANUP_SECONDS=1`, until each has made at least 30 sweeps and 30 cleanups
- Then every object that a record of the first one still needs, and both unknown ones, are still there.

**AC-67** (P1) ← spec 4.2, PRV-05, DF-06
- Given picture 1, clean and accepted, being processed, and its upload permission still valid
- When, after the service has taken its copy, the same form is sent again with picture 2 of the same length, which carries the test signature
- Then the file becomes `READY` with picture 1, its checksum is that of picture 1, and picture 2 is gone from `media-uploads` within 2 minutes.

## Limits of content

**AC-26** (P1) ← CMP-03, D-03, DF-05
- Given PNG photos of 10000×10000 and 10001×10000 pixels (both under 10 MB), and a small PNG whose header declares 60000×60000
- When uploaded
- Then the first becomes `READY` with a long side of 4096; the second and third `FAILED` with `TOO_LARGE`, the third within 10 s and with the service still answering.

**AC-27** (P1) ← CMP-03, D-03, OI-01
- Given videos of 3840×2160, 4096×2160, 2160×4096, 4098×2160 and 3840×2162
- When uploaded
- Then the first three become `READY`; the last two `FAILED` with `TOO_LARGE`.

**AC-28** (P1) ← CMP-03, D-03, OI-02
- Given videos of 300.0 s, 300.5 s and 301.0 s, and a 600 s video whose header claims 100 s
- When uploaded
- Then the first two become `READY` with their whole length (±0.1 s); the third `FAILED` with `TOO_LONG`; the fourth `FAILED` (`TOO_LONG` or `DAMAGED`).

**AC-29** (P1) ← DF-05, CMP-04
- Given a JPEG, a HEIC, an MP4 and a WebM whose container records its length, each cut to half its size, and a JPEG header followed by random bytes; also one good PNG
- When all are uploaded together
- Then each broken one becomes `FAILED` with `DAMAGED` or, where the type cannot be told, `UNSUPPORTED_FORMAT`; none is `READY`; the PNG is `READY`.

## Scanning and isolation

**AC-30** (P1) ← DF-05, DF-06, DF-18
- Given the standard EICAR test string built at run time
- When uploaded as `PHOTO`
- Then `FAILED` with `UNSAFE`; the answer and the media log name no virus; no object of the file remains; R1 can sign in and upload again, and no email is sent.

**AC-31** (P1) ← DF-06
- Given a valid video of exactly 104,857,600 bytes and a valid photo of 10,485,760 bytes, each with the test signature in its **last** 100 bytes, and the same two without it
- When uploaded
- Then the marked files are `FAILED` with `UNSAFE`; the unmarked ones `READY`.

**AC-32** (P2) ← DF-06, OI-03
- Given a video of 268,435,456 bytes with the test signature at its end, with city A's video limit raised to that value by SQL
- When uploaded
- Then `FAILED` with `UNSAFE`.

**AC-33** (P2) ← DF-06, D-04
- Given a scanner with its alert for exceeded limits on and, in turn, only its stream limit and only its file-size limit set to 1 MB
- When a clean 2 MB photo is uploaded each time
- Then it is never `READY`; it becomes `FAILED` with `PROCESSING_FAILED` and the media log has an error line with `SCAN_LIMIT_EXCEEDED`.

**AC-34** (P1) ← DF-06, spec 5.7
- Given the running scanner with its shipped configuration
- When its effective configuration is read
- Then the stream, file-size and scan-size limits are each above 268,435,456 bytes and the alert for exceeded limits is on.

**AC-35** (P1) ← D-04, spec 5.8
- Given a video long enough to be inspected while it is being processed
- When the container with the label `msrp.media.job` is inspected, and again after the file is `READY`
- Then there is one such container with no network, read-only root, all capabilities dropped, no new privileges, a non-root user, limits of memory, CPU and processes, mounts of only its own job's directory, and no storage, database or token value in its environment; afterwards neither the container nor its work files exist.

## Idempotence, crashes, outages

**AC-36** (P1) ← DF-06, DF-14, NFR-06
- Given the scanner stopped, and in a second run suspended (`docker pause`)
- When R1 uploads a photo and attaches it while `PROCESSING`; after at least three retry intervals the scanner is restored
- Then meanwhile it stays `PROCESSING`, is never `READY`, and uploads, reads and the attach call succeed; readiness is 200; within 2 minutes of the restore it is `READY` with one `media.ready.v1`.

**AC-37** (P1) ← DF-06, DF-14
- Given the tools image removed (conversion cannot start) for at least three retry intervals, then built again
- When a photo is uploaded meanwhile
- Then it stays `PROCESSING` with its attempts not used up, and becomes `READY` afterwards.

**AC-38** (P1) ← DF-06, DF-10
- Given the scanner stopped, an attached and an unattached file in `PROCESSING`, and `MEDIA_CLEANUP_SECONDS=5`
- When `completed_at` of the attached one is moved 24 hours and 1 minute back, and `expires_at` of the other to the past, by SQL
- Then within 2 minutes the attached one is `FAILED` with `PROCESSING_FAILED`, still attached, its original gone and one `media.failed.v1` published; the unattached one is removed.

**AC-39** (P1) ← DF-14
- Given a video being processed
- When `media-service` is killed (`kill -9`) and started again
- Then within 5 minutes the file is `READY`; there is exactly one `media.ready.v1`, one file and one preview in `media-files`, no original, no leftover job container and no work file.

**AC-40** (P1) ← DF-14, DF-05
- Given a video being processed
- When the service is killed during processing three times in a row
- Then within 5 minutes of the third restart the file is `FAILED` with `PROCESSING_FAILED`, with no object left, and later uploads are processed normally.

**AC-41** (P2) ← DF-14
- Given `MEDIA_VIDEO_TIMEOUT_SECONDS=1`
- When a 60 s video is uploaded, then a photo
- Then the video is `FAILED` with `PROCESSING_FAILED` within 3 minutes with no container left; the photo is `READY`.

**AC-42** (P2) ← DF-14
- Given two instances of `media-service` (the second on port 3016)
- When 10 photos are uploaded; and the instance processing a video is suspended (`kill -STOP`) for 3 minutes and resumed
- Then every file is processed to `READY` once, with exactly one event, one file and one preview each, also 2 minutes after the resumed instance has ended its old work.

**AC-43** (P1) ← invariant 6, NFR-06
- Given a durable test queue bound to `msrp.events`, then RabbitMQ stopped
- When a good photo and a text file are uploaded; then RabbitMQ is started
- Then meanwhile they become `READY` and `FAILED`; within 1 minute after the start one `media.ready.v1` with data `{mediaId}` and one `media.failed.v1` with data `{mediaId, reason: "UNSUPPORTED_FORMAT"}` arrive, with nothing else in `data`.

**AC-44** (P1) ← DF-06, DF-14
- Given a file uploaded but not completed, a `READY` unattached file, and a file `PROCESSING` while the scanner is paused; then storage stopped and the scanner resumed
- When R1 requests an upload, completes the first file and removes the `READY` one; then storage is started
- Then meanwhile the request answers 201, complete 503 and removal 204; after the start the waiting file becomes `READY`, the removed file's objects disappear within 2 minutes, and complete succeeds.

**AC-45** (P2) ← DF-13, DF-14
- Given `catalog-service` first stopped, then in a second run suspended
- When R1 and EX-A request uploads, and earlier tickets are completed, read, removed and attached
- Then the requests answer 502 `UPSTREAM_UNAVAILABLE` within 5 s and store nothing; everything else succeeds.

**AC-46** (P2) ← NFR-06
- Given a `media` database that refuses connections for at least three retry intervals
- When public and internal calls are made, then the database is restored
- Then meanwhile `/health/live` is 200, `/health/ready` and the calls 503; afterwards they succeed without a restart and pending files become `READY`.

**AC-47** (P2) ← DF-15
- Given R1 with 5 videos of 60 s waiting, one of them being processed
- When R2 uploads one video
- Then R2's video is `READY` before the third of R1's videos.

## Attaching, links, visibility

**AC-48** (P1) ← DF-08, PRV-02, ROLE-02
- Given `media-service` running
- When each internal route is called with no credential, the gateway's credential and a resident's session; through the gateway as `/api/v1/internal/media/...` and with `%2e%2e` variants; public routes are called directly on port 3006 without a credential or with the complaint's; the catalog's `/internal/cities/{A}/file-limits` is called with no, the gateway's and identity's credential; and the catalog's other routes are called with media's
- Then every such call answers 401 (through the gateway 4xx) and reveals and changes nothing; only the intended credential works.

**AC-49** (P1) ← DF-07, DF-11
- Given a `READY` and a `PROCESSING` photo of R1 for city A
- When both are attached to C1 as `REPORT`, the same call is repeated, repeated with one of the two, repeated after `created_at` of both is moved 30 hours back by SQL, repeated after one of them became `FAILED`, and repeated after R1 deleted the account
- Then each answers 200 with `attachment.complaintId` C1; records are unchanged by the repeats; before the account is deleted, own `GET` shows `attached: true`, no `expiresAt`, no preview.

**AC-50** (P1) ← DF-07, DF-10, DF-11, LIF-06
- Given a good file of R1 together with, in turn: an unknown ID, a removed file, a file with `expires_at` 1 s in the past, R2's file, an `UPLOADING` file, a `FAILED` file, a file of city B, a file already attached to C2
- When each pair is attached to C1
- Then the first four answer 404 and the rest 409, naming the position; the good file stays unattached in every case.

**AC-51** (P1) ← DF-07, LIF-05, LIF-06
- Given EX-A's evidence attached to C1 with `resolutionNo` 1, and a resident's file
- When the evidence is attached to C1 with `resolutionNo` 2, to C2, and as `REPORT`; the resident's file is attached as `EVIDENCE`; a `REPORT` with `resolutionNo` and an `EVIDENCE` without it are sent
- Then the first two answer 409, the rest 400; nothing changes.

**AC-52** (P2) ← DF-07
- Given one unattached file of R1
- When two calls for C1 and C2 are sent at the same moment, 20 times with new files
- Then each time exactly one answers 200 and the record names that complaint.

**AC-53** (P1) ← DF-19, OI-08, CMP-04
- Given two files of R1 attached to C1 and EX-A's evidence attached to C1 with `resolutionNo` 1
- When R1's files are released as `REPORT` from C2, then from C1, and that release is repeated; the evidence is released with `resolutionNo` 2; one released file is attached to C2; and a file of R2 attached to C1 is released after R2 deleted the account
- Then the release from C2 and the wrong `resolutionNo` answer 204 and change nothing; after the release from C1 the files are unattached with `expiresAt` 24 hours ahead (±1 min), their objects kept and own preview available; the repeat changes nothing; released files count towards the 30 places; attaching to C2 answers 200; R2's file is removed with its objects.

**AC-54** (P1) ← DF-08, PRV-06, invariant 3
- Given files attached to C1: one `READY`, one `PROCESSING` and one `FAILED` (attached while `PROCESSING`)
- When links are called for C1 and them; for C2 and the `READY` one; for C1 with one unattached ID added; and facts for all plus an unknown ID
- Then C1 gives file and preview links only for the `READY` one; the other two link calls answer 404; facts match spec 5.4 and omit the unknown ID.

**AC-55** (P1) ← DF-08, spec 5.6
- Given a file link, a preview link and an owner's preview link
- When used at once, after 9 minutes and after 11 minutes; the bucket addresses and object addresses are requested (read, list, write) without a signature; and a link is changed to another key
- Then they work at first, with content type `video/mp4` or `image/jpeg` for files and `image/jpeg` for previews, and are refused after 11 minutes; `expiresAt` is 600 s ahead (±30); every unsigned or altered request is refused.

## Removal, cleanup, account deletion

**AC-56** (P1) ← CMP-04, DF-11
- Given R1's files in `UPLOADING`, `PROCESSING`, `READY` and `FAILED`, and one attached
- When R1 deletes each, and one of them again; EX-A does the same with own evidence
- Then the unattached answer 204, then 404, and their objects are gone within 1 minute (also for the one being processed, whose container stops and which publishes no event); the attached answers 409 and stays.

**AC-57** (P1) ← DF-10, LIF-09
- Given `MEDIA_CLEANUP_SECONDS=5`, unattached files in all four statuses with `expires_at` 1 s in the past, one unattached with 1 minute left, and attached files (`READY`, `FAILED`) whose `created_at` is moved 30 days back
- When 30 s pass
- Then the expired ones answer 404 and have no object; the others remain with their records and, where `READY`, objects. With default settings `MEDIA_CLEANUP_SECONDS` is 3600.

**AC-58** (P1) ← DF-10, DF-07
- Given `MEDIA_CLEANUP_SECONDS=1` and, 20 times, a `READY` file whose `expires_at` is 1 s ahead
- When it is attached at moments around the expiry
- Then each time either the call answers 200 and the file keeps both objects and is never removed, or it answers 404 and the file is removed; never anything in between.

**AC-59** (P1) ← PRV-07, DF-09, D-05
- Given R1 with unattached files (`UPLOADING`, `PROCESSING`, `READY`, `FAILED`), one `READY` and one `PROCESSING` file attached to C1, and R2 with files
- When R1 deletes the account in `citizen-web`
- Then within 1 minute the unattached ones are removed with their objects; the attached ones remain, the processing one becomes `READY`, links work, facts show no `ownerId`, and R1's ID is in no `media` row; attaching a removed file answers 404; R2's files are unchanged.

**AC-60** (P1) ← PRV-07, D-05, invariant 6
- Given R1 with an unattached file, `media-service` stopped (in a second run RabbitMQ stopped)
- When R1 deletes the account, then the service (RabbitMQ) is started
- Then deletion succeeds at once; within 2 minutes of the start the file is removed. On a broker where media never ran, the event waits in `media.events`.

**AC-61** (P2) ← D-05, spec 5.5
- Given a processed `citizen.deleted.v1`
- When the same message is published again, one for an account without files, and a malformed one to `media.events`
- Then the first two change nothing; the malformed one goes to `media.events.dlq` and later events are processed.

**AC-62** (P1) ← D-05
- Given the new release
- When RabbitMQ is stopped, a resident registers, a staff request is decided and an account is deleted, then RabbitMQ is started
- Then all actions succeed meanwhile, and afterwards each email arrives once and the deletion reaches `media.events`.

## Installation, tests, documentation

**AC-63** (P1) ← DF-16, D-05, spec 5.10
- Given an installation of the previous release with Kyiv published, a resident, an executor with units, a signed-in session, and a registration made while RabbitMQ was stopped (its email not yet sent)
- When the new release is installed and `pnpm env:start` run, with no volume deleted
- Then all applications start; no service logs a queue declaration error; the pending email arrives once; accounts, unit IDs, catalog data and the session are unchanged; a photo can be uploaded to `READY`; neither media bucket is publicly readable and map tiles still load. A second `pnpm env:start` succeeds and keeps the uploaded file.

**AC-64** (P1) ← DF-16, spec 5.10
- Given `pnpm dev` stopped, and recorded: rows of the development `media` database, the object lists of `media-uploads` and `media-files`, and a stopped container labelled as a job of port 3006
- When `pnpm test:api` and `pnpm test:integration` are run
- Then they pass, and rows, objects and the container are exactly the same; with a test bucket name set equal to a development one, `pnpm test:api` and `pnpm test:integration` each stop with an error before they touch storage.

**AC-65** (P2) ← PRV-05, TESTING API-18
- Given the API test suite
- When `pnpm test:api` is run
- Then its report shows a passing API-18 test (PRV-05) covering a photo of each accepted format, a video in each accepted container (MP4, MOV, WebM), and the previews, and an end-to-end upload of a photo and a video.

**AC-66** (P2) ← D-06, spec 3.3
- Given the released documents
- When `ARCHITECTURE.md` sections 1, 5, 7, 8 and 9 and `TESTING.md` section 3 are read
- Then they hold the wording of spec 3.3.

## Non-functional

**AC-NFR-01** (P2) ← NFR-04
- Given 1,000 media records, 30 of them R1's unattached and 20 attached to C1
- When own `GET`, facts (20 IDs) and links (20 IDs) are each made 100 times, 10 at a time, and the upload request 100 times, 10 at a time, spread over enough accounts to stay under the cap
- Then every answer is successful and the 95th percentile of each group is under 500 ms.

**AC-NFR-02** (P2) ← DF-06, OI-06, DF-15
- Given an otherwise idle local stack with at least 4 CPUs for Docker, a 3024×4032 HEIC or JPEG under 10 MB and a 60 s 1920×1080 30 fps video under 60 MB
- When each is uploaded five times; and a photo is uploaded while a 300 s video is processing
- Then each photo is `READY` within 10 s of complete and each video within 2 minutes; the photo behind the long video also within 10 s.

**AC-NFR-03** (P1) ← ROLE-02, spec 4.4
- Given hostile inputs: a 10 MB body to a media route, a decompression bomb PNG, a WebP with 10,000 frames, a video with 100 streams, a video that changes resolution to 8K midway, an MP4 and a playlist file referring to `http://` and `file://` addresses
- When sent or uploaded
- Then the body is refused with 4xx; the bomb and the video that changes to 8K are `FAILED` with `TOO_LARGE`; the playlist is `FAILED` with `UNSUPPORTED_FORMAT`; the WebP is `READY` as one still picture or `FAILED`; the video with 100 streams is `READY` with one video stream or `FAILED`; the MP4 with references is `FAILED`, or `READY` without any referred content; nothing is fetched from any address, no other file's content appears in a result, and the service and other uploads keep working.

**AC-NFR-04** (P1) ← invariant 8, spec 5.11
- Given the logs of gateway, media, catalog, identity and the scanner after AC-09, AC-18, AC-30, AC-48, AC-55 and AC-59
- When searched
- Then they contain no signed link or `X-Amz-` signature, policy field, `*_TOKEN` value, storage or database password, email address, file name, GPS value or camera name of the test files, and no virus signature name in the media log; each `FAILED` file has a line with its ID and reason.

**AC-NFR-05** (P2) ← CMP-03, D-03, OI-06
- Given an idle local stack with 4 CPUs and 8 GB for Docker
- When a 300 s 4K HDR video of at most 104,857,600 bytes and, at the same time, a 100-megapixel JPEG under 10 MB are uploaded
- Then both become `READY`, the video within 10 minutes; no service or container is killed for lack of memory.
