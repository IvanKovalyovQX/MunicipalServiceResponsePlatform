# Pipeline log: stage1-media

**Tier:** critical (personal data in files, hostile input, new service and database, public contract, account deletion).

| Stage | Outcome |
| --- | --- |
| S1 Analysis | Business: minor questions. Technical: blocked until decisions, feasible |
| S2 Reconcile | Two differences, six decisions. Gate 1: all six as recommended, with the new software, the change in identity-service and the wording; defaults not objected to |
| S3 Specification | 71 criteria, 9 open items with recommendations |
| S3 Risk | Security and performance passes required, accessibility not (no screen). 12 criteria demanded, 5 points passed to the spec |
| S4 Test plan | 2 unit, 57 integration, 7 API, 6 acceptance only; no new browser journey. 15 problems found in the criteria before approval, all corrected; now 72 criteria (50 P1, 22 P2). Gate 2: all approved, criteria locked on 2026-12-25 |
| S5 Build | Done. Full gate passed, numbers below |

## Proofs before the design (2026-12-25, arm64)

| Question | Result |
| --- | --- |
| Tiled HEIC from phones | libvips with libheif: complete, upright, no EXIF, 0.1 s. FFmpeg returns a single tile without an error, so it is not used for photos |
| HDR video, 4K, 6 s | 4.8 s when scaled before tone mapping (12.9 s after); no location, no sound, upright |
| Virus scanner | The Debian variant supports arm64 and amd64. Ready in 6 s, 0.97 GB, 100 MB in 3.6 s, test file found |
| Whole file inspected | Yes: a test signature in the last bytes of a 100 MB and a 256 MB video is found (2.0 s and 5.3 s); 301 MB is refused as over the limit. Limits 300M per file and stream, 1200M per scan. Peak memory 1.38 GB without signature reload |
| Intel/AMD | The product packages (no x265 plugin, no exiftool) convert the tiled HEIC completely and the HDR clip correctly, under emulation, so speed there is not measured |
| Signature file | The image changes the owner of its signature directory at start, so a read-only mount there stops it |
| Signature reload | Old signatures are freed first: 1.05 GiB before and after, 0.15 GiB in between, 4 s. No kill for lack of memory |
| Open | Memory and time in CI, files from a real phone |

## S5 gate (2026-12-25, this machine)

Lint, types, build, generated types and the lock of the criteria: passed. Unit 997, contract 106 (from an empty `pacts/`), integration 234 + 155 media, API 580, Storybook 174, browser journeys 11: all passed. The development `media` database and buckets were the same before and after the journeys (both were empty, so AC-64 is still to be shown with data).

**Upgrade from `90e55c6`** (a copy with its own databases, 2026-12-25): Kyiv and Test City units, assignments, requests and a signed-in session unchanged; an email registered while RabbitMQ was away arrived once; no queue declaration error; a photo became `READY` and was kept by a second start; both buckets refuse public reads; tiles load. The start command itself (`pnpm env:start`) was not run in this check: `infra:up` ran once on the real volumes.

## SPEC-ISSUE for the human

- **AC-03** says storage refuses a form with a changed bucket. MinIO ignores the form field `bucket` and stores the file in the permitted bucket under the permitted key (204). A form sent to the address of another bucket is refused (403). Nothing can land elsewhere, but the wording does not hold. The test asserts what is true and is not a reading of the criterion.

## Deviations from the specification and plan

- Spec 5.8, "only the needed demuxers and decoders": the conversion has both lists, `ffprobe` only the list of containers. With a list of codecs it refuses every video with sound. It runs in the same isolated container.
- `attempts.spec.ts` is in `src/application/`, where the code that it tests is.
- `provider.spec.ts` of the gateway has no media stub: no application uses those routes before step 5, so no pact names them.
- CI does not cache the tools image (test plan 4.2).

## Defects found by tests during the build

- Half of a HEIC and a JPEG with noise inside became `READY`: both are now refused.
- After a restart no container could start, because Docker Desktop does not see a folder that was deleted and made again.
- Virus names in a scanner reply could hold a NUL byte and hide a second answer.
- `catalog-service` outage test (step 3) had a total limit equal to its inner one and failed under load; the log scan could match a random ID. Both are more exact now, with the same assertions.
- Media tests left folders and buckets behind; fixed and verified.

## S6: code review, fixes after round 1 (2026-12-25)

Round 1: CHANGES REQUESTED, 1 blocker, 3 major, 7 minor (`reviews/code-review.stage1-media.md`). All 11 were fixed. "Red" means that the test was seen failing without the fix.

| Finding | Change | Test (AC in its title) |
|---|---|---|
| B-01 | `finish` recognises its own earlier success by attempt, status and result; `Jobs` asks the database before it deletes results | `lost-answer.spec.ts` (READY and FAILED), `attempts.spec.ts`; red |
| M-01 | Results are opened with `O_NOFOLLOW` and `O_NONBLOCK`, checked on the open handle (ordinary file, 1 byte to 512 MiB) and sent from it | `result-file.spec.ts` (red by a missing module only), `isolation.spec.ts` with a link made inside the real container; red |
| M-02 | `MaxScanTime` 120 s; the client waits 150 s for the verdict; silence on a whole file while `PING` is answered uses an attempt up | `clamd-reply.spec.ts`; red |
| M-03 | `last_claimed_at`, set at each claim and kept by postponing and removal, decides the turn | `fairness.spec.ts`, three endings; red |
| N-01 | A finished file deletes the results of its earlier attempts at once | `attempts.spec.ts`; red |
| N-02 | Hashes of deleted accounts are kept for 10 minutes; a late upload request answers 401 | `account-events.spec.ts`; red |
| N-03 | Object deletion holds an answer up for at most 2 s, the question about an upload for 3 s | `storage-outage.spec.ts`; red for complete, not shown separately for removal and release |
| N-04 | One log line with ID and reason for each file | `upkeep.spec.ts`; red |
| N-05 | The port is bound before anything is cleaned | `instances.spec.ts`; red |
| N-06 | Database steps of the sweep run before storage is needed; files failed meanwhile are remembered | `upkeep.spec.ts`; red |
| N-07 | The photo is now exactly 10001×10000 | `content-limits.spec.ts` |

Coverage notes closed: AC-04 through the gateway, AC-06 (earlier ticket sent after the change), AC-30 (no email), AC-55 (unsigned write to both buckets). `tests/perf/media-reads.mjs` was written and run twice on an acceptance copy: worst 95th percentile 49 ms (links), no errors, limit 500 ms (AC-NFR-01).

Schema: second migration `0001_media_review.sql` (one column, one table; additions only). `ARCHITECTURE.md` section 5 and spec 3.3 name both. Two expectations in `attempts.spec.ts` were extended because of N-01; none was weakened.

Open risk: a decoder that was taken over can still fill the disk of the host with many files, because the size limit counts per file. Belongs to the processing adapter for production.

Checks after the fixes: lint, typecheck, guard, generated types: pass. Unit and contract suites: pass. Media integration: 29 of 30 files passed in the full run; `content-limits` failed there only because the new test photo could not be made, and passed (12 tests) after that helper was changed. API: 581 pass. Storybook 174 and browser journeys 11: pass. Integration of the other services: 234 pass in the third run. The first run, beside Storybook on battery, had 7 failures (five time limits, two that followed from one of them; load is the likely reason, not proven). The second failed because the Mac went to sleep two seconds after it started (power log 02:17:44). No test was changed for this. The second migration was applied to `media` and `media_api`, which had the first (both without rows). Not run again: the upgrade from `90e55c6`.

### Round 2 (2026-12-25): PASS

All 11 findings confirmed as fixed by reading; one new minor finding, fixed afterwards and not reviewed again.

| Finding | Change | Test |
|---|---|---|
| N-08: results were deleted after the job was released, and a second instance could reuse the attempt number and its keys | `Jobs` deletes the results while the job is still its own, then releases it | `attempts.spec.ts`, outage and failure; red before the fix. The path of an ordinary stop has the same order but no order test of its own |

After it: unit 151, types, lint; integration `crash`, `lost-answer`, `instances`, `removal`, `scanner-outage`, `tools-outage`, `storage-outage`: pass.

### Round 3 (2026-12-25): PASS

Scope: N-08 and the fixes after the security pass (`acceptance.stage1-media.md`). Three minor findings, fixed afterwards and not reviewed again (the process allows three rounds):

| Finding | Change | Test |
|---|---|---|
| N-09: with two reasons to stop, a job could end while its container still ran | Only one removal at a time, and the job waits for it | `container-tools.spec.ts`; red before |
| N-10: a failed removal of a container over its limit was not repeated | Tried again at the next look | `container-tools.spec.ts`; red before |
| N-11: no order test for a shutdown | Added | `attempts.spec.ts`; red with the order swapped |

After it: unit 162, types, lint; integration `isolation`, `tools-outage`, `removal`, `crash`, `instances`, `scan`: pass.

## S8: human check (2026-12-25)

Q-1 to Q-5 of `human-review.stage1-media.md` agreed as recommended. Local commit approved by the human. AC-15 stays partly verified: files of a real phone are still to be looked at (`human-review.stage1-media.md`).
