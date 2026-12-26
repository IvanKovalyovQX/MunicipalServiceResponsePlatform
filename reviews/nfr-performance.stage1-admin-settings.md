# NFR performance pass: stage1-admin-settings, round 1

**Verdict: ACCEPTED. Blockers: 0, majors: 0, minors: 0.**

## Scope
Narrow pass, AC-NFR-02 only (test-plan 7.3, risk R-2). One run on a disposable local copy (admin `localhost:8775`, residents `localhost:8773`, control page `localhost:8790`), headless browser, 2026-12-26 about 20:08-20:13 UTC, Docker on the developer machine, nothing else running (as stated by the orchestrator). No load test, no page timing, no test suites, no code changes.

## AC-NFR-02: PASS

### Files (checked in this pass)
| File | Bytes | Content | Required |
|---|---|---|---|
| `photo-50mb.jpg` | 51,605,071 | 11500 x 8600 = 98.9 MP, ends with the JPEG end marker | 50,000,000 to 52,428,800 B; 90 to 100 MP |
| `video-256mb.mp4` | 253,435,133 | H.264 3840 x 2160, 299.07 s, 8972 frames (30 fps), 6.78 Mbit/s | 250,000,000 to 268,435,456 B; 290 to 300 s, 4K |
| `short.mp4` | 262,290 | 3 s | short |

Folder: `/private/tmp/claude-501/s/779546237886/scratchpad/acc8d/files`; `gen.sh` there has the commands (ffmpeg `testsrc2` plus noise; the video is a 10 s encode repeated by stream copy). Neither large file is padded with added bytes: the size is encoded picture data.

### 1. Settings through the page
PL set 20 photos, 50 MB, 5 videos, 256 MB for City A and saved: status "Settings saved: Test City."; after about 5 s and a reload the fields showed 20 / 50 / 5 / 256.

### 2. Large files, uploaded by r1
| | Result | Time | Limit | Peak memory | Work folder |
|---|---|---|---|---|---|
| Photo `e960fb3f-a665-4668-b0cd-f74e50153e58` | READY, attempt 1 | processing 4.774 s | 60 s; 1 GiB | not captured | not captured |
| Video `c0d532ed-fb74-4415-8c23-62e4a051f45d` | READY, attempt 1 | processing 136.028 s (about 137 s after completion of the upload) | conversion 1,200 s; 2 GiB | 1,066,885,120 B (1,017 MiB, 50% of 2 GiB) | 345,864 KiB (338 MiB), largest sample |

- Durations are `durationMs` of "file processed" in `media-service.log`; they cover the whole job, not the conversion alone.
- Scan: not logged separately. The conversion container was already running 12 s after completion of the upload, so download and scan together took at most about 12 s against the 120 s scan limit (derived). `clamd.conf` has `StreamMaxLength` and `MaxFileSize` 300M, above 256 MB.
- Video memory and work folder: 59 samples every 2 s of `/sys/fs/cgroup/memory.peak` in the container labelled `msrp.media.job` and `du` of its job folder; the last sample was about 2 s before the container ended.
- Photo memory: the job was shorter than the sampling could catch. It became READY, so it stayed inside the 1 GiB limit of its container.

### 3. Complaint with 25 files
- 20 small photos and 5 short videos of r1, all READY; the control page submitted them in one complaint: `b9eaf4d5-1f42-4cab-bdf9-5285936fe72f` (No. 100003).
- `POST /api/v1/complaints` at the gateway: **201 in 59 ms**, limit 5 s (complaint-service: 51 ms).
- r1's page `/my-complaints/b9eaf4d5-...` showed "Photo 1 of 20" to "Photo 20 of 20", all 20 previews loaded, and 5 video players with controls; each poster loaded (480 x 270) and each video loaded its data (3 s, width 640, no media error). Screenshot: `/Users/ivn/Documents/github/mspr/.playwright-mcp/nfr02-complaint.png`.
- The two large files stayed unattached; the limit of 30 unattached files did not get in the way.

### 4. Reset
RESET done at 20:12:54 UTC; both cities are back to 5 photos, 10 MB, 1 video, 100 MB. The complaint and the two unattached large files remain in the disposable copy.

## Findings
None.

## Not covered
- **4K HDR video.** The risk.md performance focus and test-plan 7.3 name HDR; AC-NFR-02 says "4K video". The file used is SDR, so the tone-mapping path was not run at this size. The time margin seen (136 s of 1,200 s) is large, but HDR time and memory were not measured.
- Video content is a synthetic pattern with noise; a real phone recording (HEVC, audio track) may convert at a different speed. The file has no audio stream.
- HEIC photo.
- Scan time alone, photo peak memory, several large jobs at once, queue waiting and daily conversion capacity (R-5, R-6).
- The public page of the complaint (files are not shown there before moderation).
- One run only; figures are from the developer machine, not a target environment.
