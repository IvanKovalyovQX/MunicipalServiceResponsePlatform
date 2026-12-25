# Final check: stage1-media

## What was built

- The new `media-service` takes photos and videos of residents and of executors. A file goes straight to private storage, is scanned for viruses, and is converted in an isolated container without network access.
- What is kept is a clean copy (JPEG or MP4) and a small preview. Location, camera data and sound are removed, and the original is deleted.
- Files that nobody attaches to a complaint disappear after 24 hours. When an account is deleted, its unattached files go, and attached ones lose their owner.
- There is no screen yet: the upload form is step 5. Until then the service can only be used through the API.

## Phone check (AC-15), 2026-12-25: partly done

The human supplied one photo (860x573) and one video (12 s, 2560x1440, SDR, with sound). Both became `READY`: same picture, all 307 frames, no sound. Neither looks like a phone original (no location, no camera data, no HDR). The human was told so and chose to commit.

**Open, before launch at the latest:** HEIC photos, HDR video and turned shots of a real phone, looked at by a person. They were only tested with generated files. The human has not said whether the video played well in the browser.

## Verdicts

| Check | Result |
|---|---|
| Code review | PASS in round 3; 1 blocker, 3 major and 11 minor findings fixed |
| Tester A (criteria) | 64 of 65 pass; AC-15 waits for a person to look at videos |
| Tester B (whole stories, regression) | ACCEPTED, no defect |
| Security | ACCEPTED: 3 low findings, 2 fixed, 1 known deviation |
| Performance | ACCEPTED: photo at most 3 s (limit 10 s), one minute of video 19 s (limit 2 min), 5 minutes of 4K HDR about 3 min (limit 10 min) |
| Upgrade and `pnpm env:start` twice | Data, session and a waiting email kept; photo kept |
| Automated suites | API 581, integration 399: pass, development data unchanged. After them only the stop of a job container was changed; the affected suites were repeated and pass |

## Decisions of the human, 2026-12-25

All five recommendations below are agreed. The locked criteria stay as they are; for Q-1 to Q-3 this record says how they are read. Q-4 and Q-5 are scope of step 5. The local commit (no push) was approved after the phone check above.


| ID | Question | Recommendation |
|---|---|---|
| Q-1 (AC-03) | The criterion says storage refuses a form with a changed bucket. Storage ignores that field and puts the file where it belongs; nothing can land elsewhere | Accept, and correct the wording |
| Q-2 (AC-64) | "A test bucket equal to a development one" cannot be set up for the integration suite, because it invents new bucket names for each run. The API suite does stop | Accept, and limit the wording to the API suite |
| Q-3 (AC-28) | A 10-minute video that says it is 100 s long is refused. If it also carries a trim mark for 100 s, as trimming on a phone can leave, it is accepted and only those 100 s are kept | Accept |
| Q-4 | An app that loses the IDs of uploaded files cannot list or remove them, and they count towards the 30 files for up to 24 hours | Add "my unattached files" in step 5 |
| Q-5 | No public answer names the size limits of a city, so the form cannot show them | Add them to the public city data in step 5 |

## Known limits

- A converter that was taken over by a hostile file can exceed the output limit for a moment. A hard limit needs the production set-up, which is still open.
- Conversion uses the local Docker. Production needs another solution (approved for this stage).
- `ffprobe` looks at a video without a list of allowed codecs, because with one it refuses every video with sound.

## Not verified

Files of a real phone; videos watched by a person; a machine with only 4 CPUs; CI jobs; the scanner's update of its signatures during an upload. The last three small fixes (N-09 to N-11) were not reviewed by anybody but their author.

## Try it yourself

1. Take a photo and a short HDR video with a phone, with location switched on.
2. Put them in a folder and tell me its path. I upload them on a test copy and give you the cleaned files.
3. Look at them: colours natural, right way up, nothing cut off. The video plays in your browser and has no sound.
