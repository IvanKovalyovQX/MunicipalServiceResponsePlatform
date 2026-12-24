# Acceptance: stage1-map-objects (2026-12-24)

## Verdicts

| Pass | Rounds | Verdict | Report |
|---|---|---|---|
| Tester A, criteria | 1 | ACCEPTED: 47 pass, 0 fail, 14 by others, 1 SPEC-ISSUE | `test-a.stage1-map-objects.md` |
| Tester B, journeys | 2 | ACCEPTED: D-01, D-02 fixed | `test-b.stage1-map-objects.md` |
| Security | 1 | ACCEPTED, no findings | `nfr-security.stage1-map-objects.md` |
| Accessibility | 3 | ACCEPTED: A11Y-1 to 4, 6 and 7 fixed; A11Y-5 is a remark | `nfr-accessibility.stage1-map-objects.md` |
| Performance | 1 | ACCEPTED: slowest search p95 83 ms, slowest district 2.20 s, 2 small findings | `nfr-performance.stage1-map-objects.md` |
| Code review | 3 | PASS | `code-review.stage1-map-objects.md` |

Tester A tested the first build and was not repeated. The later changes concern scrolling, focus, status texts, page titles and the retry button; their automated tests and the full gate ran on the final code.

## Fixed after the last tester round, checked only by automated tests

Each test was seen to fail on the old behaviour.

- D-03, D-04, D-05 (Tester B): the map left the screen after closing a section, after choosing the same result twice, and after closing an object opened by its link.
- CR-10, CR-11 (code review): on a wide screen the panel stayed scrolled after a change of district; on a low phone screen a street moved the map away.
- Searches run without query compilation in PostgreSQL: the largest one went from about 80 to 65 ms (median).

## Criteria checked by the orchestrator, not by an independent tester

| Criterion | Result |
|---|---|
| AC-42 | `pnpm env:start` on a copy of the installation before this feature: 75 s, the same 132,602 object and 10 district IDs, no row deleted |
| AC-43 | Next start 6 s without an import; repeated import 0 / 0 / 0 |
| AC-44 | With storage closed: warning with the command, applications start. Old titles and search 503 were checked separately (integration test, and real Kyiv earlier) |
| AC-45, AC-46, AC-47 | On a copy of Kyiv: failed publish exits 1 and changes nothing; a renamed district and two exchanged names keep IDs, boundaries and objects |
| AC-48 | Integration test only (`districts.spec.ts`) |
| AC-50 | All 132,602 Kyiv objects are in the zoom 15 tiles under their own ID |

## SPEC-ISSUEs for the human

- **AC-NFR-06:** the language cannot be changed while the object window is open, because the window is modal. Recommended: accept. With results open it works, and a component story proves that an open window changes its texts.
- **AC-21, AC-29:** they name no phone width. The tests now cover 360 px as well.
- **Browser tests (CR-12):** one more phone journey, and E2E-5 at three screen sizes, beyond the approved plan.

## Open, not blocking

- Search: "м. Київ, вул. Хрещатик 22", a flat number, "хрещатик22" and "зупинка Арсенальна" find nothing (U-01, U-02).
- Many entries "Будівля без адреси ... (n з 8)" in results and nearby lists (U-03).
- An old street name leads to the current one without an explanation (U-05).
- "Показати ще" can be below the screen after loading on a phone (A11Y-5).
- Bidirectional control characters in OSM names are not removed.
- "в в в" counts as three characters and searches for one letter: slow (up to 340 ms) but within the limit (PERF-1). To be decided together with OI-01.
- `map-reads.mjs` measures the street with most sections only when `STREET_ID` is given (PERF-2). The tester gave it: passed.
- OI-01: limit on public searches, to be decided before launch.
