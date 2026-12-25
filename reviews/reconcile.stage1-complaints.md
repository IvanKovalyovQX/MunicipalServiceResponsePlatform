# Reconciliation: stage1-complaints (2026-12-25)

Both analysts: MINOR QUESTIONS, tier **critical**. Sources: `ba-business.stage1-complaints.md` (B), `ba-technical.stage1-complaints.md` (T).

## Agreed by both

- The resident's screens belong to this step, since no later step builds them. One specification, built and reviewed in two parts: service first, screens second.
- LIF-10 against PRV-07: the domain writes the resident's ID into log entries that can never be changed (`LogEntry.actor` in `transitions.ts`, checked). It must be solved before the first row is written.
- A complaint must not stay linked to an account that is deleted at the same moment (assertions live 60 s).
- The domain accepts `UPLOADING` and `FAILED` files (`submit.ts`, checked). Only `PROCESSING` and `READY` should be accepted; a complaint whose files all fail later stays valid.
- Complaint events must not reach `notification-service` before step 7, which would treat them as broken.
- No release to residents before steps 6 and 7.

## Contradictions

| ID | B | T | Proposal |
|---|---|---|---|
| X-1 | Staff actions (take, close, reject, moderate) and reopening as an API in step 5, because closed complaints cannot be accepted otherwise | All of it in step 6, with `staff.blocked` | T. The step is already the largest. The history of closed complaints is built now and tested with data made through the domain model; the human accepts it in step 6 with real closing |
| X-2 | The complaint number is public | Only for the author and staff | T. PRV-02 names category, status and date as the only public facts before moderation |

## Only one analyst

| Point | Real? | Where |
|---|---|---|
| T: attach needs a complaint ID and file IDs saved beforehand; a release can overtake a slow attach | Yes | Specification; criteria with a crash at each point |
| T: the public complaint page cannot share one address with the author's view | Yes | Q-6 |
| T: limits cannot be served by geo-service without a cycle | Yes | Q-7 |
| T: the gateway drops `Idempotency-Key` and gives up after 5 s | Yes | Specification |
| B: unsubscribing is missing | Yes | Q-5 |
| B: complaints get stuck when an executor loses the unit or role | Yes | Step 6 |
| B: subscribers cannot open a rejected complaint | Yes | Step 6 |
| Both: transfer into a disabled category; sending an unrouted complaint on unchanged | Yes | Step 6, recorded here so that it is not lost |

## Decisions

| ID | Question | Recommended | Human answer |
|---|---|---|---|
| Q-1 | Scope | Service and resident screens; everything staff do, moderation and reopening in step 6 | Agreed, 2026-12-25 |
| Q-2 | Files not ready | Uploading or failed: refused, form content kept. Processing: accepted. All fail later: the complaint stays valid, the author sees why, no files added later | Agreed, 2026-12-25 |
| Q-3 | No department found | Accepted, waits for the portal admin (step 6). Catalog unavailable: refused with a clear message | Agreed, 2026-12-25 |
| Q-4 | Deleted account | Complaints stay with text and files, link erased, log says "author" without an ID; subscriptions deleted; new dialog text (B, D-5) | Agreed, 2026-12-25 |
| Q-5 | "I have the same problem" | Shows category, status and date, text only after approval; not for own complaints; can be undone | Agreed, 2026-12-25 |
| Q-6 | Addresses | Public page and author's page separate; changes ARCHITECTURE 8 | Agreed, 2026-12-25 |
| Q-7 | File limits | New public address in catalog-service, with the daily limit; "my unattached files" also for executors | Agreed, 2026-12-25 |
| Q-8 | Smaller defaults | DF-01 to DF-07, DF-11, DF-12 and DF-14 of B; D-11 and D-12 of T; the number is for the author and staff only | Agreed, 2026-12-25 |

Requirement wording for step 5, from B section 8: CMP-02, CMP-06, CMP-11 (new), PRV-07. The changes to LIF-02, LIF-08, STF-06, HIS-07 and the role table come with step 6.
