# NFR security pass: stage1-media

**Verdict: ACCEPTED, 0 blockers.** 3 Low findings and 3 notes.

Environment: acceptance copy `c` (local), real tools image and ClamAV 1.5.5 (signatures of 2026-12-21), shared MinIO with the copy's own buckets. Invented data only.

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-03 | PASS | 10 MB body: 413 at the gateway and directly. PNG with a 60000x60000 header: `FAILED TOO_LARGE`. Change to 8K midway (H.264 early and last 0.1 s, HEVC, VP9) and to 3000x3000: `TOO_LARGE`. WebP with 10,000 frames: `READY`, one still 64x64. 100 video streams: `READY`, one stream. M3U8 and concat lists with `http://` and `file://`, SVG: `UNSUPPORTED_FORMAT`; JPEG magic plus SVG: `DAMAGED`. MP4 with an external `dref` (http, file): `READY` with its own local picture only. A listener, first shown reachable from a container with a network, got no request. A later photo became `READY`. |
| AC-NFR-04 | PASS | Logs of copy c (gateway, media, catalog, identity, geo, notification, scanner): no `X-Amz-`, policy, bucket link, `.env` token/secret/password/key value, test email, `TestCam`, test file name or GPS value. No virus name in the media log (the scanner log names EICAR, which is allowed). All 14 `FAILED` rows have a line with ID and reason. Storage, broker and scanner outage (simulated by restart with wrong addresses): no secrets or connection strings. |
| AC-30 | PASS | EICAR built at run time: `FAILED UNSAFE`, no virus name in the media log. Email and later sign-in not checked. |
| AC-18, AC-20 (security view) | PASS | Results and previews of PHOTO-GPS, HEIC-TILED, MP4-SOUND, MOV-HDR, WEBM: no GPS, camera, comment or similar tags (exiftool, source shown to have them), one video stream. |
| AC-35 | PASS | Seen from inside a job container: uid 501, no effective or bounding capabilities, NoNewPrivs 1, seccomp filter, only `lo` and down tunnel devices, no route or name resolution, root and `/in` read-only, `/tmp` noexec, memory 2 GiB, 256 pids, 4 CPUs, no secret in the environment, no Docker socket. Container and work folder gone afterwards. |
| AC-48 (media parts) | PASS | Internal routes with none, gateway, catalog credential or cookie: 401. Gateway paths including `%2e%2e`: 404. Public routes direct with none or complaint credential: 401. Catalog routes not tried. |
| AC-09, AC-10 | PASS for what was run | Other resident, guest, two executors of A, executor of B, controller, PA, PL on get/complete/delete of both routes: 401/403/404, same body as for an unknown ID; owner file unchanged. CSRF, blocked session, unconfirmed email not run. |
| AC-55, spec 4.4 | PASS except expiry wait | Anonymous list/get/put/delete on both buckets: 403. Altered key, signature, method, lifetime, list: 403. `X-Amz-Expires=600`. |
| Upload policy (risk 2.5) | PASS | 15 minute policy. Other key, prefix, bucket address, content type, extra ACL/disposition/redirect/meta/tagging fields: 403; size+1 and empty: 400. |
| P3 | PASS | Form reused after `READY`, removal and logout: accepted by storage; objects gone after `upload_expires_at` was moved back and cleanup ran; `original_key` empty. |
| P6, late request | PASS | 12 upload requests raced with account deletion: 6 answered 201, 6 401. A signed assertion for the erased ID sent afterwards: 401 (control with a fresh ID: 201). The ID is in no row of any `media` table and in no object key. |
| Hostile converter output | PASS | Stand-in tools image on copy c: link to a host file and named pipe as results: `FAILED PROCESSING_FAILED` after 3 attempts, nothing stored; 5,000 files and a directory link: cleaned up, work folder empty. |

## Findings

### SEC-1 (Low): an unremovable folder in the output would leave work files and could stop the service from starting

From code reading, **not reproduced** (the residue could not have been removed under this agent's write restrictions).

- A taken-over decoder runs as the same uid as the service and can leave a non-empty directory with mode 000 in `/out`.
- `jobs.ts` removes the job folder with `rm(recursive, force)` in `finally`; this cannot empty such a directory, so work files (possibly the original with its metadata) would stay on the host.
- `start.ts` runs the same `rm` for every left-over folder without a `catch`, so every later start would fail until someone removes it by hand.
- Fix: restore owner permissions on the tree before removing it, or catch and log per folder at start. Add an integration test.

### SEC-2 (Low): ffprobe has no decoder allow-list

- `container-media-processor.ts`: `DECODE_ONLY_THESE` is given to ffmpeg only; `probe()` lets ffprobe open a decoder for every stream of an untrusted file. Spec 5.8 asks for only the needed decoders.
- Impact is limited by the container restrictions above.
- Fix: list the accepted audio and other codecs that phones produce and pass `-codec_whitelist` to ffprobe too, or record the exception in the spec.

### SEC-3 (Low): no total size or file-count limit on the output folder

- `/out` is a bind mount of the host temporary folder. `fsize` caps one file at 1 GiB; nothing caps the number of files, so a taken-over converter could fill the disk within the 1,200 s video time limit.
- Observed: 5,000 files were accepted (and removed afterwards).
- Fix: a size-limited volume for `/out`, or note it for the production adapter.

## Notes

- `infra/media-tools/Dockerfile` pins the base image by digest but not the apt packages (today: FFmpeg 7.1.6, libvips 8.16.1, libheif 1.23.7, libde265 1.1.3), so a rebuild can change decoder versions. ClamAV and MinIO are pinned by digest. CVE status of the Debian packages was not checked.
- `media-service` uses the MinIO root credentials (`S3_ACCESS_KEY`), and their access key ID is visible in forms and links. Acceptable for local use only.
- A changed `bucket` form field gets 204: storage takes the bucket from the address, and nothing reached `media-files`.

`pnpm audit --prod`: no known vulnerabilities.

## Not run

Real-time expiry of a form (16 min) and a link (11 min); CSRF, blocked session, unconfirmed email; scanner limit and failure cases (AC-33, AC-34 by scanner behaviour) and signature near the end of large files (AC-31, AC-32; effective limits were read and are 300M/300M/1200M with alert on); kill during processing (P4); lost deletion event with media stopped (P5); replacement during processing (AC-67); H3 with a real decoder exploit or forced decoder crash.

## Left behind

- Image `msrp-sec-evil-c` (the stand-in converter). The guard blocked its removal: run `docker image rm msrp-sec-evil-c`.
- Invented accounts and media records in copy c. `media-service` of copy c was restarted several times and left with default settings; its clock may have moved by 30 s for a staff code.
