# Reconciliation: stage1-check (slice 9)

Date: 2026-12-27. Sources: `ba-business.stage1-check.md` (B), `ba-technical.stage1-check.md` (T).

## Agreed

- Slice 9 is too large; backup and recovery (NFR-07) come first, tier Critical. Nothing exists for them.
- All six databases have to be saved, also `geo`: its IDs are random and complaints refer to them. Processed files yes, unprocessed uploads no (they hold location data, PRV-05). Redis and RabbitMQ no.
- The 2FA key is kept apart from the backup. Without it staff cannot sign in with their app.
- A plain restore is unsafe: deleted accounts come back (PRV-07), emails can repeat (NOT-07), events under way are lost.
- NFR-04 was met wherever it was measured. 13 reads were never measured (15 with the two redirects to Google).
- NFR-05 was met at 9 Mbit/s on 2026-12-24 and has to be measured again.
- The repository has no remote, so CI never ran. Snapshots of every story (about 2,400) are not sensible.
- 6b has no `traceability.md`.

## Found by one side only, accepted

- T: a backup of `media` older than that of `complaint` could make the cleanup delete the evidence of closed complaints (invariant 1), so the order of the dumps matters and checks come before any service starts. Read in the code, not tried.
- T: `ensure-env.mjs` makes a new 2FA key with the same key ID when `.env` is missing. A restore must check that a stored secret opens.
- T: ended sessions, blocked staff and used complaint numbers come back with an older backup.
- T: at 1.6 Mbit/s the map probably needs more than 3 s.
- T: the `play` functions of the stories run in `uk` only.
- B: planned checks of 6b and 8b-2 were never run. For 6b the human had said to start no new full passes.
- B: mixed load was never measured. Going back one version is proven for 7a and 7b only.
- B: four promises made for slice 9 in older documents: alert for a stopped deadline job, metrics, limit on followers, limit on admin changes.

## Contradictions

| Topic | B | T | Resolution |
|---|---|---|---|
| Email outage (NFR-06) | Proven | Tested in halves only | Both true. Tester A of 7a tried the whole path with mail server, `notification-service` and broker stopped (`test-a.stage1-emails.md`, AC-07); the automated tests cover it in halves. No new test; trace it |
| One or two recovery slices | One, about 10 criteria | Two | Two: making and checking a backup is useful alone, and the return to work changes `identity-service` |
| Snapshots | At most 60 stories, 240 images | About 40, 160 images | About 40 |
| Speed under load | Mix of 30 requests | 10 at a time, one kind each | Both in one command; the mix decides about connections (PERF-4) |
| Deletions after the backup | A separate record as a launch condition | `identity.citizen` holds the list; only deletions after the last backup are lost | T for now; the separate record is a launch condition |

## Proposed split

| Order | Slice | Result | Requirements | Tier |
|---|---|---|---|---|
| 9a | `stage1-backup` | One command makes an encrypted backup, another proves in a separate container that it can be restored | NFR-07 | Critical |
| 9b | `stage1-restore` | After a loss the system works again without deleted accounts, old sessions or lost evidence; going back one version is tried | NFR-07, PRV-07, release rule on rollback | Critical |
| 9c | `stage1-speed` | One command shows that all reads and the district map keep their limits | NFR-04, NFR-05; NFR-06 and PRT-04 traced | Standard |
| 9d | `stage1-missed-checks` | The checks skipped in 6b and 8b-2 are done; main journeys in Firefox and WebKit; interactions of the stories in `en` | NFR-01, NFR-02, NFR-03 | Standard |
| 9e | `stage1-human-check` | A person has tried it with screen reader, phone, Safari, Firefox and authenticator app | NFR-01 to NFR-03, CMP-03, AUTH-01, STF-04, STF-05 | Checklist |
| 9f | `stage1-close` | Snapshots of about 40 pages; one page shows each release rule as met or excepted; run from a clean clone; traceability of 6b | `TESTING.md` 5, 8, 9 | Standard |

## Decisions (Gate 1)

"Ask" marks a change of a requirement or of `TESTING.md`.

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| D-1 | Split and order | six slices as above; fewer | six, 9a first | as recommended |
| D-2 (Ask) | "Daily" without a production server | commands, a passed recovery test and instructions now, schedule at launch; also a timer on this computer; all at launch | first | as recommended |
| D-3 | What may be lost, how long recovery may take | up to 24 hours, time measured now and limited before launch; a limit now; continuous copying | first | as recommended |
| D-4 (Ask) | How long backups are kept | 7, 30, 90 days | 30 as a setting, lawyer confirms before launch | as recommended |
| D-5 | Accounts deleted before the loss | delete again from the newest list, deletions since the last backup are lost, separate record before the first real resident; build the record now; accept their return | first | as recommended |
| D-6 | Keys of the backup and of 2FA | a person, outside the backup; beside it | a person | as recommended |
| D-7 (Ask) | "4G" in NFR-05 | 9 Mbit/s with 170 ms; 1.6 Mbit/s | 9 Mbit/s, the weak one recorded without a limit | as recommended |
| D-8 | Load for NFR-04 | 100,000 complaints, 10 at a time per read and a mix of 30, on this computer; only the first; production-like hardware | first, existing scripts | as recommended |
| D-9 | Checks skipped in 6b and 8b-2 (closed steps, rule 2) | run those never run; only the two P1 of 6b; exceptions | run them | as recommended |
| D-10 | Checks by a person | all but real Google sign-in now; a smaller set; all at launch | first; phone and native reader to be named | as recommended |
| D-11 (Ask) | Snapshots | about 40 pages (160 images); all; none | about 40 | as recommended |
| D-12 | CI, Pact Broker, `can-i-deploy`, Stryker, nightly run | full local run from a clean clone and recorded exceptions; a remote; build all | first | as recommended |
| D-13 | The four older promises | list "before launch"; build the alert; build all | list | as recommended |

Answered by the human on 2026-12-27: "yep" to all 13 recommendations. The wording of NFR-05, NFR-07 and `TESTING.md` 5 follows D-2, D-4, D-7 and D-11.
