# Reconciliation: stage1-media

Business: MINOR QUESTIONS. Technical: BLOCKED until decisions are made (feasible, all with recommendations). Tier: critical.

## Agreed by both

Originals are deleted; a file is attached once, through an internal call that repeats safely; only residents and executors upload, over separate routes; counts are checked at submission and closing, size and format at upload; status and reason can be read; deletion of an account reaches media; without a completed scan a file is never `READY`; catalog down means no new uploads; at most 30 unattached files; viewing links last 10 minutes; no screen in this step.

## Differences

| Topic | Business | Technical | Proposed |
| --- | --- | --- | --- |
| Video length | 5 minutes | 10 minutes | 5 minutes: enough at 100 MB, half the load |
| Sound | Remove (a voice identifies the author) | Keep | Remove, D2 |
| Attaching unfinished files | Later attaching allowed while processing (ARCHITECTURE 7) | Claim refuses `UPLOADING` and `FAILED` | The same: `PROCESSING` and `READY` can be attached |
| Removing an own unattached file | Yes | Not mentioned | Yes, CMP-04 needs it |

## Decisions for the human

| ID | Question | Recommended | Answer |
| --- | --- | --- | --- |
| D1 | Delete originals | Yes, as soon as the cleaned copy is ready or the file has failed | As recommended, 2026-12-25 |
| D2 | Remove sound from videos | Yes | As recommended, 2026-12-25 |
| D3 | Limits missing in CMP-03 | Video up to 5 minutes and 4K; photo up to 100 megapixels. Stored: video 1080p, photo 4096 px on the long side | As recommended, 2026-12-25 |
| D4 | New components | ClamAV container (GPL-2.0), tools image with FFmpeg (GPL with x264), libheif and libde265 (LGPL-3.0), libvips (LGPL-2.1) if needed; two AWS SDK packages (Apache-2.0) | As recommended, 2026-12-25 |
| D5 | Change in `identity-service` | Account deletion event also goes to media; the outbox relay moves to a shared package without behaviour change | As recommended, 2026-12-25 |
| D6 | Requirement wording | CMP-03, PRV-02, PRV-05 below | As recommended, 2026-12-25 |

## Proposed wording (D6)

- **CMP-03**, added: "A video lasts at most 5 minutes and is at most 4K; a photo has at most 100 megapixels. These are fixed rules."
- **PRV-02**, "The text and media are hidden (A7)" becomes: "The text and the resident's files are hidden (A7). Evidence follows PRV-06."
- **PRV-05**, added: "The original is deleted after processing. Videos are stored without sound."
- ARCHITECTURE sections 5, 7, 8, 9: staff upload routes, status and removal, attaching, private keys, no `original_key` after processing, `citizen.deleted.v1` also for media.

## Taken as defaults

Business DF-01 to DF-10; technical 3.1 to 3.5; upload permission lasts 15 minutes. Licences checked on public pages on 2026-12-25.

## For later steps

Step 5: what a resident can do when all files fail after submission; refuse failed files at submission; text of the account deletion dialog. Before launch: retention, erasure of illegal content, backups, consent text, H.264 and HEVC patents, production storage.
