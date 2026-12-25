# Acceptance, tester A, part 1: stage1-media (AC-01 to AC-29, AC-67)

Black-box run on copy `a`: public and internal API, storage, media/catalog/geo databases of the copy, a temporary queue on `msrp.events`, result files checked with `exiftool`, `ffprobe`, `vips` and by eye. No source code or tests were read.

**Result: 29 PASS, 1 PARTLY (AC-15, manual part not run), 0 FAIL, 0 SPEC-ISSUE. No defects found.**

| AC | Verdict | Evidence (measured) |
|---|---|---|
| AC-01 | PASS | R1 and EX-A, PHOTO and VIDEO: 201, permission 15.000 min, storage 204, complete 200 `PROCESSING`, `READY` in 1.3 to 2.1 s, `attached: false`, expiry 24.000 h, preview JPEG 480x360 / 480x270. |
| AC-02 | PASS | 10485760 and 104857600 answer 201; +1 byte answers 422 `MEDIA_LIMIT_EXCEEDED` on `size`, for R1 and EX-A; no record with the refused sizes. |
| AC-03 | PASS | Files of exactly the two limits `READY`. Ticket of 1000: 0, 999, 1001, 10485761 bytes give 400; changed key, bucket or content type give 403; no object appeared. Control: the correct form then gave 204 and an object. |
| AC-04 | PASS | All ten cases 400 `VALIDATION_FAILED`, no new record; a valid control request gave 201. |
| AC-05 | PASS | Form sent after 16.2 real minutes: 403, no object. Complete before send: 409 `CONFLICT`, record stays `UPLOADING`. |
| AC-06 | PASS | Limit 1000: A 1000 gives 201, A 1001 and EX-A 1001 give 422, B 1001 gives 201; earlier 2000-byte ticket `READY` against its own limit; limit 0 gives 422; row missing gives 502 `UPSTREAM_UNAVAILABLE`, no record. Settings restored. In the first run B 1001 gave 400 because city B was still cached as disabled from AC-07; the rerun gave 201. |
| AC-07 | PASS | City B disabled for 120 s: R1 400 on `cityId`, EX-B 201; city restored. |
| AC-08 | PASS | With `max_video_bytes` 1000000000: 268435456 gives 201, 268435457 gives 422. |
| AC-09 | PASS | Guest, resident, executor, controller, portal admin and platform admin match the table of 4.1 on all four operations of both routes; missing CSRF header and foreign Origin give 403 `CSRF_REJECTED`; blocked staff session gives 401; records and objects unchanged. Staff member unblocked. |
| AC-10 | PASS | R2, EX-A2, EX-B and the other owner get 404 `NOT_FOUND` with a body identical to an unknown ID (ignoring correlation ID), or 401 on the route of the other session kind; both files unchanged and readable by their owners. |
| AC-11 | PASS | With 29 files (3 `READY`, 3 `FAILED`, 23 `UPLOADING`): 30th 201, 31st 429 `Retry-After` 86390; cleanup overdue 1; after removal 900; after ticket expiry 201; of five at once exactly one 201; R2 201; after attaching one file one more 201, then 429. Expiry times moved by SQL. |
| AC-12 | PASS | 40 rounds with 1 MB in about 1 s: 30 x 201, then 429 from the 31st; an object was present before removal, none of the 30 was left after 2 minutes. |
| AC-13 | PASS | Complete twice in turn, twice at once, after `READY`, after attachment: 200 with current state; removed file 404; one processing attempt and exactly one `media.ready.v1` for each file, none for the removed one. |
| AC-14 | PASS | Preflight from 5173 and 5174: 204, `Access-Control-Allow-Origin` equal to the origin, `POST` allowed. |
| AC-15 | PARTLY | All seven formats `READY`; photos JPEG; videos MP4 H.264 `yuv420p` BT.709 x3, `moov` before `mdat`; HEIC 3024x4032 whole and upright; patches differ from expected by at most 1 (HEIC) and 13 (MOV-HDR) of 255, positions correct. NOT RUN: playing in a browser and a real phone HDR video. `files/webm.webm` is 2 s without sound, so a generated 10 s VP9 with sound was used. |
| AC-16 | PASS | All eleven inputs `FAILED` `UNSUPPORTED_FORMAT`. |
| AC-17 | PASS | Animated WebP and PNG give one still JPEG (frame 0); transparent half is 255,255,255, opaque half stays red. |
| AC-18 | PASS | File and preview of PHOTO-GPS and HEIC-TILED (sources carry GPS, TestCam and the other tags): no EXIF, XMP, IPTC, ICC, comment, thumbnail or extra group; none of the invented values in the bytes; 0 bytes after the end of the picture. |
| AC-19 | PASS | 3000x4000, red patch top right, no orientation tag (source sensor 4000x3000, red top left). |
| AC-20 | PASS | Results of MP4-SOUND, MOV-HDR, WebM: one video stream only, no chapter, no location, creation time, device or title tag; preview JPEGs without metadata. Source MP4-SOUND had audio, subtitle, data, cover art and a chapter. |
| AC-21 | PASS | MOV-HDR result 1080x1920, preview 270x480, upright, no rotation side data or tag. |
| AC-22 | PASS | Photos 4096x2731, 2048x4096, 800x600; videos 1920x1080, 1080x1920, 1920x1012, 640x360 (from 641x361), 640x360; 120 fps becomes 60; previews keep proportions, long side at most 480. |
| AC-23 | PASS | After 62 s: no upload object for either; photo has exactly file and preview, text file nothing; `original_key` null in both. |
| AC-24 | PASS | All four forms resent (204, object present), gone after 46 s; object put back with the root account gone after 58 s; records unchanged, `READY` result byte-identical. Substitutions: `MEDIA_CLEANUP_SECONDS=5` for the expired case (restart of the copy's service) and `upload_expires_at` moved by SQL instead of waiting. |
| AC-25 | PASS | Second instance on 4515 with an empty migrated database, same buckets, own virtual host; both with 1 s sweep and cleanup for 75 s; objects of `READY`, attached, `UPLOADING`, `PROCESSING` (scanner paused) records and both unknown objects all present. The number of sweeps is not logged, so it is inferred from the time. Temporary database, virtual host and objects removed, service restored. |
| AC-26 | PASS | 10000x10000 `READY` 4096x4096; 10001x10000 `FAILED` `TOO_LARGE`; 60000x60000 header `TOO_LARGE` in 0.9 s, health 200. |
| AC-27 | PASS | 3840x2160, 4096x2160, 2160x4096 `READY`; 4098x2160, 3840x2162 `TOO_LARGE`. |
| AC-28 | PASS | 300.0 s and 300.5 s `READY` with full length; 301.0 s `TOO_LONG`; 600 s with all header durations saying 100 s (and a variant with only `mvhd`) `TOO_LONG`. See observation 1. |
| AC-29 | PASS | Cut JPEG, HEIC, MP4, WebM and JPEG header plus random bytes all `FAILED` `DAMAGED`; the PNG uploaded with them `READY`. |
| AC-67 | PASS | Picture 2 (same length, with signature, `UNSAFE` when sent alone) resent while the job container ran: 204, object present; file `READY`, checksum equals SHA-256 of picture 1, pixel is picture 1's red; no upload object left. |

## Defects

None.

## Observations (not failures)

1. A 600 s video whose headers **and edit list** both say 100 s becomes `READY` with 100 s (1000 frames). The edit list is a real trim: players show 100 s too, and the hidden frames are not in the result. This is read as outside AC-28 ("header claims"); the variants without the edit-list change are refused.

## Not run

- AC-15 manual part: playback in a current browser and a look at a real phone's HDR video (needs a person and a real device).
- AC-30 to AC-66 and AC-NFR: outside this part.
