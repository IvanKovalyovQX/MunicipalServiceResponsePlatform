# Acceptance criteria: stage1-close (slice 9f)

Details: `spec.md`. Everything is checked by commands and by reading; there is no tester.

**AC-01** (P1) Pictures are compared ← NFR-02, `TESTING.md` 5

- Given the 40 stories of `spec.md` 4 and their committed pictures, on this Mac
- When `pnpm test:look` runs twice in a row on unchanged code
- Then both runs compare all 160 pictures (360 and 1280 px, `uk` and `en`) and pass, and no picture is written

**AC-02** (P1) A visible change is caught ← NFR-02

- Given one change at a time in a copy: the main button colour, the distance between cards, a text, a hidden badge
- When `pnpm test:look` runs
- Then it fails each time, names the story, width and language, and leaves the present, expected and difference pictures

**AC-03** (P2) No false success ← `TESTING.md` 5

- Given a story of the list renamed, a picture missing, a picture without a story, or a system other than macOS
- When `pnpm test:look` runs
- Then it does not end with success and says why; only `--update` writes pictures

**AC-04** (P1) Clean clone ← `TESTING.md` 9, D-12

- Given a new clone of the final commit in an empty folder
- When install, lint, types, build, unit, contract, API, Storybook and `test:look` run there
- Then each ends with exit status 0, and the release page has the date, commit and numbers

**AC-05** (P1) The release page ← `TESTING.md` 8, 9

- Given `release.md`
- When it is read against `TESTING.md` 9, `REQUIREMENTS.md` and the traceability files
- Then each release rule is met with evidence or has an exception with a reason, a latest date and the decision of the human; every stage 1 requirement has a slice and a test or an exception; 6b has a traceability file; no skipped check is shown as passed; no known defect of level Critical or High is open

**AC-06** (P2) The documents agree ← D-13

- Given the closed stage
- When `SLICES.md`, `README.md`, `TESTING.md`, `CLAUDE.md` and `PROJECT-SPECIFICATION.md` are read
- Then they say the same about what is done, what is excepted and what comes before the first real resident; the wording of a testing rule changes only where the human has decided it
