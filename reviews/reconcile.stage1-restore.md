# Reconciliation: stage1-restore (slice 9b)

Date: 2026-12-27. Sources: `ba-business.stage1-restore.md` (B), `ba-technical.stage1-restore.md` (T). Both by reading only; nothing was restored.

## Agreed

- Restore and going back one version together exceed 12 criteria: split into 9b-1 and 9b-2.
- Even the newest backup is not consistent by itself: the databases are copied one after another and the broker is not saved. Events of that window must take effect again, without repeating old ones.
- Deleted accounts: erase them again and unlink them in `complaint`, `media` and `notification`; the list comes from the newest readable backup (D-5).
- All sessions, second steps and one-time links end. The 2FA key in `.env` must be the kept one.
- A backup that never passed the check, or that has a closed complaint without evidence, is refused without an override.
- Complaint numbers skip ahead, because they are never reused (DF-07). An interrupted restore never looks finished and can be repeated.
- `ARCHITECTURE.md` rule 1 forbids a restore as written. Only `infra:up` may run before a restore, not `env:start`.

## Found by one side only, accepted

- T: a broker with newer messages locks staff out, so its queues must be empty. The map bucket needs its public policy and content types, which a backup does not hold. No service may run, checked by three signs.
- T: the disposable system needs RabbitMQ, Redis, a mail stub and real services: probably the largest piece of work.
- B: hidden texts and files become public again, and old passwords work again. Nobody is named to tell people what was lost. The list of losses goes into `BACKUP.md`.

## Contradictions

| Topic | B | T | Resolution |
|---|---|---|---|
| Target with data | Replace with an option, old databases kept aside | Empty only | Empty only (Q-2): it cannot destroy anything, and T needs all 12 criteria. The instruction tells how to keep the old data |
| Services touched | None | `identity-service` | T: erasing accounts belongs to that service (rule 1, invariant 5) |
| Repeating staff blocks from a newer backup | Yes | Not mentioned | Not in this slice: it matters only when an older backup is restored. The admin's check covers it |
| Version to go back to | "before the last migration (`2998e18`)" | `b8c2057` | `2998e18` contains the last migration. The version before it is `176750b` |
| Size of the number jump | Technical | A question | Technical: 10,000 |

## Proposed split

| Slice | Result | Touches | Tier | Criteria |
|---|---|---|---|---|
| 9b-1 `stage1-restore` | After a loss the system works again | `tools/backup`, `identity-service` | Critical | 12 |
| 9b-2 `stage1-rollback` | Going back one version is tried and recorded | no product code expected | Standard | about 3 |

## Decisions (Gate 1)

"Ask" marks a change of a rule or requirement.

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | Split | two slices; one | two, 9b-1 first | as recommended |
| Q-2 | What may a restore write into | only an empty system; also a used one after a typed confirmation, old databases kept aside; replace and keep nothing | only empty | as recommended |
| Q-3 | Staff blocks and hidden content from after the backup | everybody signs in again, admins check before the site opens; also lock all staff until released; only a note | first | as recommended |
| Q-4 (Ask) | Emails that were waiting in the backup | send up to 24 hours old, some may arrive twice; drop all; send all | first, an exception to NOT-07 for a restore | as recommended |
| Q-5 (Ask) | A sentence on restoring in `ARCHITECTURE.md` and `app.md` | both; only `ARCHITECTURE.md`; none | both, invariants 1 to 9 unchanged | as recommended |
| Q-6 | Which step back is tried in 9b-2 | `176750b` on the current database, then forward; only through a backup; each of the last four migrations | first | as recommended |

Defaults unless the human objects: the backup is always named (`backup:restore --set`); the target is printed and confirmed by typing that name; numbers skip 10,000; a second command after the start proves that deleted accounts are unlinked and no file hangs; 9b is never tried on the shared `msrp` containers.

Answered by the human on 2026-12-27: "agree with all six recommendations and the defaults".
