# Acceptance: stage1-admin-settings (slice 8b-1)

**Round 1 of 3: ACCEPTED.** All 12 criteria passed. 0 blockers, 0 majors, minors in the backlog (B-04 to B-13). One SPEC-ISSUE for the human: B-05.

| Checker | Verdict | Report |
|---|---|---|
| `tester-a` | ACCEPTED, 1 minor, 1 SPEC-ISSUE | `test-a.stage1-admin-settings.md` |
| `tester-b` | ACCEPTED, no defects | `test-b.stage1-admin-settings.md` |
| Accessibility | ACCEPTED, 2 minors | `nfr-accessibility.stage1-admin-settings.md` |
| Performance | ACCEPTED, no defects | `nfr-performance.stage1-admin-settings.md` |

## Criteria

| AC | Priority | Checked by | Result |
|---|---|---|---|
| AC-01 | P1 | `tester-a`; a city that is not published: `admin-settings-change.spec.ts` | PASS |
| AC-02 | P2 | `tester-a` | PASS |
| AC-03 | P1 | `tester-a` | PASS |
| AC-04 | P1 | `tester-a` | PASS |
| AC-05 | P1 | `tester-b` | PASS |
| AC-06 | P2 | `tester-b` | PASS |
| AC-07 | P2 | `tester-b` | PASS |
| AC-08 | P2 | `tester-b` | PASS |
| AC-09 | P2 | `tester-a`; simultaneous calls: `admin-settings-races.spec.ts` | PASS |
| AC-10 | P2 | automated: `admin-settings-change.spec.ts`, two tests | PASS |
| AC-NFR-01 | P2 | `tester-a` and the accessibility pass; axe on the stories: Storybook run; help files: `scripts/help.spec.mjs` and a comparison with spec 5.7 by the orchestrator | PASS |
| AC-NFR-02 | P2 | performance pass | PASS |

`admin-settings-*.spec.ts` are in `services/catalog-service/test/integration/`. All automated tests passed on this code: contract 296, integration 989, API 1077, E2E 18, Storybook 514, and unit, build, lint and type check. The first regression run was not green, for reasons outside the product: see the pipeline log.

## AC-NFR-02 in numbers

| What | Result | Limit |
|---|---|---|
| Photo, 51.6 MB, 98.9 megapixels | ready after 4.8 s | 60 s |
| Video, 4K, 299 s, 253 MB | ready after 136 s, 1,017 MiB of memory at most | 1,200 s, 2 GiB |
| Complaint with 20 photos and 5 videos | accepted in 59 ms, all 25 files on the author's page | 5 s |

## Limits of the checks
- The orchestrator compared the help files with the specification, and wrote them too: no independent person read them.
- The large video was not HDR. An HDR video of 256 MB (HEVC, 60 frames, 6 % added bytes) took 362 s in the measurement before the approval, not in this pass.
- One run on the developer's computer. Not tried: several large files at once, HEIC at 50 MB, a slow connection with large files.
- Some failures (a lost answer, a reading that fails after a save, a city found unknown by a save) were arranged in the browser.
- Headless Chromium only; no real screen reader or phone.
