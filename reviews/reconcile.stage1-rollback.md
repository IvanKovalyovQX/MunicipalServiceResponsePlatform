# Reconciliation: stage1-rollback (slice 9b-2)

Date: 2026-12-27. Sources: `ba-business.stage1-rollback.md` (B), `ba-technical.stage1-rollback.md` (T). Both by reading only; nothing was run. Both were checked against Q-6 of `reconcile.stage1-restore.md`: no conflict.

## Agreed

- The databases differ by one migration, catalog `0004` (rejection reasons). By reading, the older version works on it, and what it writes is valid for the current version.
- The data must hold an added, a renamed and a disabled reason and a complaint rejected with the added one. Otherwise the trial proves nothing.
- The older version has no backup commands and no `BACKUP.md`; the reasons page and Help disappear.
- No document says how to go back, or when to go back instead of restoring.
- Three criteria: back, forward, recorded. No product code.

## Found by one side only, accepted

- T: `test:stack start` needs an optional folder of the code (test support). One system is enough: the versions run one after the other.
- T: the older `db:migrate` does nothing and does not say that the database is ahead. `infra:up`, `infra:down` and `env:start` in a copy would reach the shared containers: never run them there.
- T: an email in flight at the switch belongs to the trial.
- B: the reasons journeys are tried on the current version first, because 8b-2 had no acceptance testing by hand.
- B: going back does not repair data that the current version wrote wrongly.
- Both: after a restore with `--lost-2fa-key`, do not go back until staff have set 2FA up again.

## Contradictions

| Topic | B | T | Resolution |
|---|---|---|---|
| `PROJECT-SPECIFICATION.md` on older versions | Section 10 states it as fact without a run | Section 11 lists it as not verified | Both true. Section 10 is corrected at S9 |
| 8b-2 spec: "stop serving the panel" | Wrong for `176750b`, which has a panel | Not mentioned | The older panel is served |

## Decisions (Gate 1)

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | Backups while the older version runs | the current version in a second folder makes them, proven once in the trial; only a backup before, stay at most 24 hours; accept the gap | first | as recommended |
| Q-2 | Form of the trial | recorded trial, repeated by hand before each release with a migration; automated test that installs the old commit | recorded trial | as recommended |
| Q-3 | How the journeys are tried | API for all, plus a short look at the old portal and panel in a browser; API only; all in the browser | first | as recommended |
| Q-4 | What 9f may tick | rule met for this version, steps back over 8a and 8b-1 named as not tried; every migration of stage 1 tried (at least three more trials) | first | as recommended |

Defaults unless the human objects: the instruction and the record are a new `docs/app-core/ROLLBACK.md`, linked from `BACKUP.md`; the platform is stopped during each switch, the time is recorded without a limit; the database is never migrated back; people stay signed in and get no email about the switch; no help article; a defect becomes its own small fix and the affected part is tried again.

Answered by the human on 2026-12-27: "agree with all four recommendations and the defaults".
