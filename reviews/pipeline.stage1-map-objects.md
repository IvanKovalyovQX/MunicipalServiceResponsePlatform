# Pipeline log: stage1-map-objects

**Tier:** critical (new public API operations, change of stored map data).

| Stage         | Outcome                                                                                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1 Analysis   | Both MINOR QUESTIONS                                                                                                                                                                                       |
| S2 Reconcile  | 7 decisions, 1 contradiction. Gate 1: all resolved as recommended on 2026-12-24                                                                                                                            |
| S3 Spec, risk | 62 criteria (37 P1, 24 P2, 1 P3). Security, performance and accessibility passes required                                                                                                                  |
| S4 Plan       | 9 contradictions or untestable points found and settled before approval. Approved by the human on 2026-12-24 with both recommendations: rate limit decided before launch (OI-01), two new browser journeys |
| S5 Build | Done. Unit, contract, integration, Storybook (156), API (460), E2E (8), lint, types, build: all exit 0. The first integration run failed 2 sign-in time-window tests while Storybook ran beside it; alone it passed (87 of 87). Kyiv updated locally in 57 s: 132,602 object IDs and 10 district IDs unchanged |

## Measured on Kyiv during the build (local installation)

| Criterion | Result |
| --- | --- |
| AC-04 | Shapes in all ten districts at 360 × 740, 360 × 640 and 1280 × 800, also fully zoomed out |
| AC-06, AC-NFR-12 | Drag and pinch select nothing, a tap does; a failed tile request leaves the map |
| AC-42, AC-43 (map part) | Same IDs; a repeated import reports 0 / 0 / 0. `env:start` as a whole was not run |
| AC-44 (import and API part) | Storage closed: warning, exit 0, old tiles served, title from the address, search 503 |
| AC-50 | 132,602 of 132,602 objects in zoom 15 |
| AC-NFR-01 | Highest p95: 98 ms |
| AC-NFR-02 | Slowest median: 2.16 s, with the processor of the development computer |

**Found on real data:** the Debian package of tippecanoe (2.53) gave one street the ID of an unrelated building (hash collision, fixed upstream in #239). The image is now built from release 2.79.0, and the import compares every ID before it publishes.

## S6 Code review

**Round 1: CHANGES REQUESTED** (1 blocker, 7 minor). All eight were fixed.

| ID | Change | Proof |
| --- | --- | --- |
| CR-01 | Highlighting moved to `packages/map/src/highlight.ts` | `highlight.spec.ts`; E2E-4 reads the pixels of the map. With the highlight removed on purpose, E2E-4 fails |
| CR-02 | A search is one statement, and objects have their own connections | Two new cases in `search-outage.spec.ts`. On the old code 9 of 96 searches took over 5 s, and an object did not open |
| CR-03 | A click is remembered for the map it was made in, not for the page load | E2E-4, "Back" from sign-in; fails with the old behaviour |
| CR-04 | IDs in an address are read in small letters | `map-location.spec.ts` |
| CR-05 | `5/1;5` is two house numbers | `search-text.spec.ts`; 5 buildings of the local Kyiv map updated |
| CR-06 | The order of equal numbers is compared exactly | `search.spec.ts` |
| CR-07 | The command itself is run with storage closed. New optional `OSM_CITIES_DIR`, for tests | `upgrade.spec.ts` |
| CR-08 | Two stories change the language with a window and results open | `LanguageSwitched` |

Repeated on Kyiv after the fixes: import 52 s, highest p95 163 ms ("про").

**Round 2: PASS** (1 new minor). CR-09 fixed: E2E-4 now requires the outline of the whole street; with one section highlighted on purpose it fails. The same test closed a window before the map had loaded, so it now waits until the object is drawn. The browser suite then passed three times in a row.

## S7 Acceptance

Orchestrator, on a scratch copy of Kyiv: AC-45 (exit 1, nothing changed), AC-46 (renamed district: same ID, boundary and objects), AC-47 (two exchanged names: same IDs, boundaries and objects).

Orchestrator, `pnpm env:start` on a copy of the installation as it was before this feature:

- AC-44: with storage closed, a warning names the city and the command, and the applications start (67 s). In this run the services read the regular local database, because Turborepo does not pass the changed address on. That old data gives addresses as titles and search answers 503 is proven by `old-data.spec.ts` and by an earlier run on the real Kyiv data.
- AC-42: 75 s; all 132,602 object IDs and 10 district IDs are the same, no row deleted.
- AC-43: the next start takes 6 s and imports nothing.

**Round 1:** Tester A ACCEPTED (47 pass, 0 fail, 14 by others, 1 SPEC-ISSUE). Security ACCEPTED, no findings. Tester B REJECTED: D-01, D-02 (on a phone the chosen object or district was above the screen). Accessibility REJECTED: A11Y-1 (focus lost in the window), A11Y-2 to A11Y-4 lower.

| ID | Change | Proof |
| --- | --- | --- |
| D-01, D-02 | The page scrolls to the map after a choice; a new page starts at the top | E2E-4 "on a phone"; fails with either part removed |
| A11Y-1 | The window takes the focus back whenever the focused control disappears | Story `FocusAfterChoice`; fails on the old window |
| A11Y-2 | "Show more" and retry are one button that stays | Stories `NextPageFailed`, `RetrySucceeds`, `Failed` |
| A11Y-3 | Permanent status regions in the window | Story `NothingNearby` |
| A11Y-4 | The page title names what is shown | E2E-4 "on a phone" |

**SPEC-ISSUE for the human:** AC-NFR-06 asks to change the language while the object window is open, but the window is modal, so the header cannot be reached.

**Round 2:** Tester B ACCEPTED (D-03 to D-05 new, minor and medium, fixed). Accessibility REJECTED: A11Y-6, caused by the fix of D-01. **Round 3:** accessibility ACCEPTED. Code review round 3 of all these fixes: PASS, CR-10 to CR-12 minor; the first two fixed.

Full gate on the final code: lint, types, unit, contract, integration, Storybook (160), API (460), E2E (11), build and `check:generated`, all exit 0.

Performance: ACCEPTED, two P3 findings (PERF-1, PERF-2), left open. S8: waiting for the human.

S8: accepted by the human on 2026-12-24, with AC-NFR-06 as built and the additional browser tests.
