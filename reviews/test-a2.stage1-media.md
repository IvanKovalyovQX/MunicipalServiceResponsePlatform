# Acceptance test A, part 2: stage1-media

Date: 2026-12-25. Tester A (black box), acceptance copy `d` (media-service on port 4806, own databases, buckets, broker space and scanner). Scope: AC-30 to AC-62, AC-66, AC-NFR-04.

Method: scripts against the public API, internal calls, storage, the media and catalog databases of the copy, the copy's broker space, Docker and the service logs. Account deletion for AC-59 was done in citizen-web. No source code, tests or diffs were read.

## Result

35 criteria: 35 PASS, 0 FAIL, 0 SPEC-ISSUE, 0 NOT RUN, 0 PARTLY. No defects found.

Some conditions were simulated or replaced; see "Substitutions".

| AC | Verdict | Evidence (measured) |
|---|---|---|
| 30 | PASS | EICAR: `FAILED`/`UNSAFE`, no object left, answer and media log name no virus; the resident signed in (200), the next upload became `READY`, email count unchanged (1 before, 1 after). |
| 31 | PASS | 104,857,600-byte MP4 and 10,485,760-byte JPEG with the signature in the last 100 bytes: `FAILED`/`UNSAFE`; the unmarked twins: `READY`. |
| 32 | PASS | 268,435,456-byte video with the signature at its end, city A limit raised: `FAILED`/`UNSAFE`, no object. Limit restored. |
| 33 | PASS | Stream limit 1 MB, then file-size limit 1 MB, 2.19 MB photo: `PROCESSING` then `FAILED`/`PROCESSING_FAILED`, one `SCAN_LIMIT_EXCEEDED` error line each. Same photo with the normal scanner: `READY`. |
| 34 | PASS | `msrp-clamav-1`: StreamMaxLength 314,572,800, MaxFileSize 314,572,800, MaxScanSize 1,258,291,200, AlertExceedsMax yes. |
| 35 | PASS | One job container: network none, read-only root, all capabilities dropped, no-new-privileges, user 501:501, 2 GiB, 4 CPUs, 256 processes, only its job's `in` (read-only) and `out`, no secret values in environment or command; afterwards no container and no work directory. |
| 36 | PASS | Scanner stopped, then paused, 100 s each: stays `PROCESSING`, readiness 200, upload 201, read 200, attach 200; `READY` 22 s and 6 s after restore, one `media.ready.v1` each. |
| 37 | PASS | Conversion unavailable for 100 s: `PROCESSING`, attempts 0; `READY` 19 s after restore. |
| 38 | PASS | Cleanup 5 s: after 51 s the attached file was `FAILED`/`PROCESSING_FAILED`, still attached, original gone, one `media.failed.v1`; the unattached one removed (404, no objects, no event). |
| 39 | PASS | `kill -9` with a job container running: `READY` 68 s after restart, one `media.ready.v1`, one file and one preview, no original, container or work file. |
| 40 | PASS | Killed three times during processing: `FAILED`/`PROCESSING_FAILED` 61 s after the third restart, one `media.failed.v1`, no object; a later photo and video became `READY`. |
| 41 | PASS | Timeout 1 s: 60 s video `FAILED`/`PROCESSING_FAILED` after 66 s, no container or object; photo `READY`. |
| 42 | PASS | Two instances; the one processing a 240 s 4K video was suspended for 180 s; the other finished it (attempt 2). 2 minutes after resume all 11 files were `READY` with exactly one event, one file and one preview. |
| 43 | PASS | Broker away: photo `READY`, text `FAILED`, no events; 3 s after restore one `media.ready.v1` (`mediaId`) and one `media.failed.v1` (`mediaId`, `reason: UNSUPPORTED_FORMAT`), nothing else in `data`. |
| 44 | PASS | Storage away: upload request 201, complete 503, removal 204; after restore the waiting file was `READY` in 6 s, the removed file's objects were gone in 6 s, complete 200. |
| 45 | PASS | Catalog stopped and then suspended: R1 and EX-A requests 502 `UPSTREAM_UNAVAILABLE` in 0.01 s and 3.0 s, no record; complete, get, delete, attach succeeded. |
| 46 | PASS | Database refusing for 97 s: live 200, ready 503, all public and internal calls 503; after restore ready 200 without restart, pending video and photo `READY` in 18 s. |
| 47 | PASS | R1 five 60 s videos, then R2 one: finish order R1-1, R2, R1-2, R1-3, R1-4, R1-5. |
| 48 | PASS | Internal routes with no, gateway, identity credential and resident session: all 401, record unchanged; through the gateway with all path variants: all 404; public routes on the service port without or with the complaint credential: 401; file-limits: 401 for none, gateway, identity, 200 for media; catalog unit and category routes with media's credential: 401. |
| 49 | PASS | All repeats 200 with unchanged records, also after 30 h shift, after the second file became `FAILED`, and after account deletion; own `GET`: `attached: true`, no `expiresAt`, no preview. |
| 50 | PASS | Unknown, removed, expired, other owner: 404; uploading, failed, city B, attached to C2: 409; each names `mediaIds[1]`; the good file stayed unattached. |
| 51 | PASS | `resolutionNo` 2 and C2: 409; as `REPORT`, resident file as `EVIDENCE`, `REPORT` with number, `EVIDENCE` without: 400; records unchanged. |
| 52 | PASS | 20 of 20 races: one 200 and one 409, the record names the winner. |
| 53 | PASS | Wrong complaint and number: 204, no change; release: unattached, expiry 24.000 h, objects and preview present; repeat: no change; 28 more requests then 429; attach to C2: 200; deleted owner's file: removed with objects. |
| 54 | PASS | C1 links only for `READY`; other complaint and added unattached ID: 404; facts list 4 files with the spec fields, unknown ID omitted. |
| 55 | PASS | `expiresAt` 600 s; all five links 200 with `video/mp4` or `image/jpeg` at 0 and 9 min, 403 at 11 min; unsigned list, read, write, delete on both buckets and altered key, bucket, expiry, method: 403. |
| 56 | PASS | R1 and EX-A: `UPLOADING`, `PROCESSING`, `READY`, `FAILED` delete 204 then 404, objects gone within 16 s, no event; attached delete 409 and file stays. With a 240 s video the job container stopped 14.6 s after the delete. |
| 57 | PASS | Cleanup 5 s: expired files in four statuses 404 with no objects after 30 s; the one with time left and the attached ones (created 30 days back) remain. Default settings: an expired file survived 20 s; `.env.example` has `MEDIA_CLEANUP_SECONDS=3600`. |
| 58 | PASS | 20 files attached 0.5 to 1.6 s after setting a 1 s expiry: 9 answered 200 and kept both objects, 11 answered 404 and were removed; nothing in between. |
| 59 | PASS | Deleted in citizen-web: unattached removed in 1.7 s; attached kept, processing video became `READY`, links 200, facts without `ownerId`; the account ID occurs in no table of the media database; attaching a removed file 404; R2 unchanged. |
| 60 | PASS | Service stopped, `media.events` deleted first: deletion 204, one message waiting with no consumer; removed 1.1 s after start. Broker away: deletion 204, file removed after restore. |
| 61 | PASS | Redelivered and no-files events change nothing; two malformed messages (not JSON, wrong shape) are in `media.events.dlq`; a later deletion was processed. |
| 62 | PASS | Broker away: register 202, access request 202, decision 200, delete 204, no email; after restore one email each to resident and applicant (waited 25 s more) and the deletion was applied by media. |
| 66 | PASS | ARCHITECTURE.md sections 1, 5, 7, 8 (including the error row), 9 and TESTING.md section 3 hold the wording of spec 3.3. |
| NFR-04 | PASS | Gateway, media, catalog, identity and scanner logs of copy `d`: no `X-Amz-`, policy field, object path, secret value (23 entries of `.env` searched), email address, test file name, GPS value or camera name; no signature name in the media log (the same pattern matched 5 lines in the scanner log); all 17 `FAILED` records have a media log line with ID and reason. |

## Defects

None.

## Substitutions and limits

- Outages were simulated for the copy only, by restarting a service with other settings: conversion (AC-37, missing image name, the image was not removed), broker (AC-43, AC-60 second run, AC-62, unreachable `RABBITMQ_URL`), storage (AC-44, unreachable `S3_ENDPOINT`). Shared containers were not touched.
- AC-42: the second instance ran on port 4815 (copy port + 9), not 3016.
- AC-33: two temporary scanner containers with one limit at 1 MB each; removed afterwards.
- Times were moved by SQL where the criteria say so, and also: `completed_at` and `expires_at` for AC-38; `created_at` for AC-49 and AC-57. AC-55 used real waiting.
- AC-57: the attached `FAILED` file got its attachment by SQL, because a file that has already failed cannot be attached.
- AC-43 and AC-60: the test queues are on the broker space of copy `d`.
- AC-NFR-04: AC-09 and AC-18 were repeated here only as a sample (guest, controller, missing CSRF header, foreign origin, blocked session, GPS JPEG and HEIC downloads) to put their log lines in this copy. Logs of other testers' copies were not searched.

## State left behind

Media, identity and notification services restarted with their normal settings and ready; city A video limit back to 104,857,600; temporary scanners, second instance and test queues removed. Test residents, files and records remain in the data of copy `d`, with two messages in its `media.events.dlq` (AC-61). Scripts and outputs: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/media-a2`.
