# Acceptance criteria: stage2-close

Locked once the human approves. Section numbers refer to [spec.md](spec.md).

**AC-01** (P1) ← `TESTING.md` 9
- Given a new clone of the final commit in an empty folder
- When install, lint, types, build, unit, contract, API, Storybook in both languages and `pnpm test:look` run there
- Then each ends with exit status 0, no picture is written, and the release page has the date, the commit and the numbers.
- Observed by: the runs.

**AC-02** (P1) ← `TESTING.md` 9
- Given `release.md`
- When it is read against `TESTING.md` 9, `REQUIREMENTS.md`, the traceability files and the backlogs of stage 2
- Then each release rule is met with evidence, or has an exception with a reason, a latest date and the decision of the human
- And every requirement of spec 2 has a slice and a test or an exception; no check that was not run is shown as passed; no known defect of level Critical or High is open.
- Observed by: document; code review.

**AC-03** (P2) ← `TESTING.md` 9
- Given the closed stage
- When `SLICES.md`, `README.md`, `CLAUDE.md`, `PROJECT-SPECIFICATION.md` and `release.md` are read
- Then they say the same about what is done, what is excepted, and what comes before the first real resident and before launch.
- Observed by: document; code review.
