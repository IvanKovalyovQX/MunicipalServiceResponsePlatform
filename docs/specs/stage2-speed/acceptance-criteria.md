# Acceptance criteria: stage2-speed

Locked once the human approves. Section numbers refer to [spec.md](spec.md).

**AC-01** (P1) ← NFR-04
- Given a generated complaint in each state, with and without a passed deadline
- When its events are made
- Then each has the form of the contract, and the facts that `analytics-service` works out from them have the state, unit, district, times and closing of that complaint.
- Observed by: unit.

**AC-02** (P1) ← NFR-04
- Given facts that lack a complaint or a closing, or a history that is incomplete or not read in time
- When the run comes to its check
- Then nothing is measured, and the run ends with `SPEED: FAILED` and this reason.
- Observed by: unit.

**AC-03** (P1) ← NFR-04, ANL-01
- Given the six forms of the statistics read of spec 3
- When an answer has another period, no figures, no districts or departments, no unit above its threshold, or is marked incomplete
- Then it counts as an error, and the run fails.
- Observed by: unit.

**AC-04** (P1) ← NFR-04, NFR-05
- Given a computer on mains power that does nothing else
- When `pnpm test:speed` runs once in full with 100,000 complaints and their facts
- Then every read, the six forms included, answers 95% of its requests in under 500 ms, on its own and in the mix, without an error; the ten district maps keep their limit; the last line is `SPEED: PASSED`.
- Observed by: the one full run; its record.

**AC-05** (P2) ← NFR-04
- Given the finished run
- When a person who prepares a release reads SPEED.md
- Then it has the record of this run with the six forms and the time of the history reading, lists the earlier run, and no longer says that the statistics are not covered.
- Observed by: document; code review.

**AC-NFR-01** (P2)
- Given a run that ended, failed or was interrupted
- When the containers and volumes of the computer are listed
- Then nothing of the run is left, and the development system and its data are as before.
- Observed by: present unit tests of the removal; the list after the full run.
