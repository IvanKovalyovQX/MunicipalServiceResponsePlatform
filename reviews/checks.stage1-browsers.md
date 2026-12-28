# Record: browsers and languages (slice 9d-2)

- **Date:** 2026-12-28. **Commit:** `e6ca867` with the uncommitted changes of this slice.
- **System:** macOS 27.3 (26C62). **Browser:** WebKit 27.2 of Playwright, headless, over local `https`.
- **Command:** `pnpm test:webkit`, last run on the final tree: `PASSED`, 84 s with preparation.

## Journeys in WebKit

| #   | Journey                                                    | Kind  | Result |
| --- | ---------------------------------------------------------- | ----- | ------ |
| 1   | A category from adding to deleting (admin panel)           | main  | passed |
| 2   | Own complaint, and a followed one that is rejected         | main  | passed |
| 3   | A click opens the object that is drawn on top              | main  | passed |
| 4   | Hidden, reopened and resolved again                        | main  | passed |
| 5   | From the list to the evidence on a phone (staff portal)    | main  | passed |
| 6   | Register on a district page, confirm elsewhere, land there | main  | passed |
| 7   | Password and Google both return to the district page       | main  | passed |
| 8   | From an access request to the portal                       | main  | passed |
| 9   | A guest who registers first submits a complaint            | main  | passed |
| 10  | Keyboard: search, open, look around, close, 1280 px        | other | passed |
| 11  | The same, 360 px                                           | other | passed |
| 12  | The same, 320 px                                           | other | passed |
| 13  | The link of an object, and three ways to close it          | other | passed |
| 14  | On a phone, what was chosen in a list is in sight          | other | passed |
| 15  | A guest signs in from the window and is back at the object | other | passed |
| 16  | A guest with an account submits a complaint                | other | passed |
| 17  | Discarding with Back leaves nothing behind                 | other | passed |

## Stories in both languages

| Run                       | Stories    | Time |
| ------------------------- | ---------- | ---- |
| Before the slice, one run | 613 of 613 | 47 s |
| `uk`                      | 614 of 614 | 55 s |
| `en`                      | 614 of 614 | 20 s |

The accessibility and width checks after `play` run in the `uk` run only (spec 4.4).

## Differences used

- WebKit reaches links and buttons with `Alt+Tab`, as Safari does by default: `tabTo` in `keyboard-object.spec.ts`, by browser name.
- For every browser: the windows of earlier journeys are closed. Playwright goes on recording a trace of each open window, and WebKit then got too slow (first run: 15 of 17, two ran out of time).
- For WebKit only: local `https` and a test certificate, because sign-in cookies need `Secure`; one device pixel per point.

## Repairs and exceptions

- **D-1 (major), repaired:** a date typed into the queue filters "from" and "to" was not accepted, in WebKit and Chromium. `day-field.tsx` of the staff portal; story `DateTyped` failed before and passes after; recheck by the tester passed.
- **Exceptions:** none in WebKit.

## Proof that the commands can fail

One of the eight broken: `PASSED`, 7 of 8, named. A main one broken: `FAILED`, named, exit 1. No WebKit: `NOT RUN`, exit 1. No `openssl`: `NOT RUN`, exit 1. Interrupted: no result, exit 130, nothing left behind. A story with the text of one language only: failed in the other one.

## The complete set on the final tree

| Command                                                                | Result                                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Generated types, ESLint, Prettier, typecheck, unit, build, contract    | passed                                                                                     |
| Integration: gateway, geo, catalog, notification, map import, identity | passed                                                                                     |
| Integration: complaint                                                 | **failed twice**, each time one file whose helper could not start media-service; see below |
| Integration: media 173, backup 236, backup system 20                   | passed (second start, because the first stopped at the failure)                            |
| `test:api`                                                             | 1100 passed                                                                                |
| `test:e2e` (Chromium)                                                  | 17 journeys and the setup passed                                                           |
| `test:storybook`, `test:webkit`                                        | passed, as above                                                                           |

**The failure:** `faults/close-crash.spec.ts` in the first run, `service/staff/take.spec.ts` in the second: "The service did not start", before any test of the file. Afterwards `close-crash` passed 3 of 3 alone, and the service tests (292) 3 of 3 whole. Every test of complaint-service has passed on the final tree, but never the whole command in one go. Reproduced on purpose: when another program listens on the port that the helper draws by chance (40000 to 59999, half of it also given out by the system), the same error comes after 20 s; a normal start takes 0.6 s. That this happened in the two runs is likely, not proved, because the helper throws the output of the service away. The slice changes nothing in these services or tests (W-13).

## Not proved

Firefox; real Safari; a real phone; a screen reader; the built files (the journeys use the development server); the calendar popup of a date field in WebKit; other systems than this computer; `https` of a real installation. The repair D-1 was rechecked by the tester, but not read by a code reviewer.
