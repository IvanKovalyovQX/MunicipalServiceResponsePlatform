# Test plan: stage1-close (slice 9f)

| Criterion | Priority | How it is proven |
|---|---|---|
| AC-01 | P1 | Two runs of `pnpm test:look`; the number of compared pictures; `git status` clean after them |
| AC-02 | P1 | Four seeded faults in a copy, each run on the affected stories; a run without a fault passes |
| AC-03 | P2 | Unit test of the list and the verdict: renamed story, missing picture, extra picture, other system |
| AC-04 | P1 | The commands in a new clone, independent ones side by side; exit status and numbers recorded |
| AC-05 | P1 | Reading; a script compares the requirement IDs of `REQUIREMENTS.md` with the page |
| AC-06 | P2 | Reading; one code review of the whole change |

**Kinds of tests:** unit, contract, API and Storybook only. WebKit journeys only if the human says yes to Q-1.

**Risk:** low. No personal data, permission, contract or migration is touched, so there is no specialist pass. Main risks: pictures that differ from run to run (AC-01 asks for two runs), a tolerance so wide that it hides faults (AC-02), an exception that reads like a pass (AC-05).
