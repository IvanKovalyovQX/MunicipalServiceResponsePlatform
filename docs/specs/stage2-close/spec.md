# Specification: stage2-close (slice 11h-5)

Tier: fast. Only documents change. The model is [stage1-close](../stage1-close/spec.md).

## 1. Why

`TESTING.md` 9 has five release rules. Stage 2 is closed when each is met with evidence or has an exception that the human has approved. An exception is not a pass.

## 2. The release page

`docs/specs/stage2-close/release.md`: the five rules, the runs, the exceptions, every requirement of stage 2 with its slices and tests, the notes for an upgrade, and what is left before the first real resident and before launch.

Requirements of stage 2: ANL-01 to ANL-08, NOT-04, LIF-11, the overdue threshold of ADM-08, and the parts that stage 2 added to ADM-10, NOT-07, NFR-04, NFR-06, NFR-07 and DOC-01 to DOC-05. "Done when" of the stage: the figures of the page and of the exports match on the reference dataset (11h-1).

## 3. The run from a clean clone

A new clone of the final commit, in the scratch folder: install, lint, types, build, unit, contract, API, Storybook in `uk` and `en`, and `pnpm test:look` once, as allowed for the release. Parts that do not depend on each other run at the same time; API, Storybook and pictures do not run beside each other, because they share services or files or are sensitive to load. It uses the local `.env` and the running development containers, with the databases of the API tests.

Not run again: `pnpm test:speed` (passed on 2026-12-31 on `fcbbc0c`; after it only documents changed) and the trials of 11h-4. Never run: integration suites and browser journeys (owner's rule).

A failure is looked into and reported. It is repeated only after its cause is known; a fault of the product goes to the human.

## 4. Exceptions to be decided by the human

| ID | Not met or not done | Why | Proposed latest date |
|---|---|---|---|
| F-1 | Integration suites on the final code of stage 2. Last run in 11a, before two fixes; since then never, and those of backup could not have started from 11e-3 to 11h-3 | Owner's rule | Launch |
| F-2 | Browser journeys with the real servers for the statistics, thresholds and downloads, and WebKit, Safari and Firefox on these pages | Owner's rule. The pages are tested as stories in Chromium | First real resident |
| F-3 | The new pages with a screen reader, and the Ukrainian texts, help articles and emails of stage 2 read by a person. The owner has looked at one Ukrainian PDF | Nobody has done it | First real resident |
| F-4 | After the recovery only two accounts were tried, the others not compared (accepted with 11h-4) | Gap of the trial | Next recovery trial |
| F-5 | The older staff portal and admin panel were not looked at in a browser while going back | Owner's rule | Launch |

The exceptions E-1 to E-7 and E-9 of stage 1 stay as they are, with their dates.

## 5. Documents that change at the end

`SLICES.md` (11h-5 and the stage), `README.md` (stage 2), the stage line of `CLAUDE.md`, `PROJECT-SPECIFICATION.md` (state, history). Stage 3 is not started by this slice.

## 6. Open point

| ID | Choice made | Reason |
|---|---|---|
| O-1 | No version tag and no push: the release is a commit on `main`, as in stage 1 | Both are for the human to ask for |

## 7. As built

- The run of section 3 was made on `d4d4397` on 2026-12-31. Every check passed the first time, in about 13 minutes.
- `docs/app-core/README.md` describes the stages without a state, so it did not change; the state is in the root `README.md`, `CLAUDE.md` and `SLICES.md`.
- The review found that an update of an installation with data had never been tried. The human allowed one trial by hand; it passed on 2026-12-31 and is recorded in section 5 of `release.md`. No new exception was needed.
