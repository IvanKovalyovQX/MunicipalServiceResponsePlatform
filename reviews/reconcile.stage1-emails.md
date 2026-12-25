# Reconcile: stage1-emails (slice 7a)

Inputs: `ba-business.stage1-emails.md` and `ba-technical.stage1-emails.md`, both MINOR QUESTIONS, 2026-12-25, commit `475f306`. Earlier `reconcile.*` files were checked by the orchestrator: they hold no email decision that the reports missed.

## Agreed by both

- NOT-05 is complete (step 1): regression only.
- `complaint.created.v1`, `closed.v1` and `rejected.v1` are published; no queue receives them for emails.
- Missing: recipients from `complaint-service`, address and language by resident ID from `identity-service`, several recipients per event, templates.
- The slice fits 12 criteria. No application work.
- State is kept per recipient, so a retry repeats nobody's email.
- A crash between sending and recording can still send a second copy (accepted earlier); the criterion must not say "never".

## Only business

Help articles (G-1); wording of NOT-06 (OP-07); unsubscribe sentence; an email within 2 minutes needs a figure; city switched off.

## Only technical

Three services, not two; locked AC-48 of step 5; dead letters if the rollout order is wrong; account emails delayed by many complaint emails; the shared template type.

## Contradictions

None. Both recommend the same answer wherever they ask the same question.

## Decisions (GATE 1)

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | Three services (`notification`, `complaint`, `identity`) and two new internal reads: recipients of a complaint, address and language of a resident | A one slice, exception to the 2-service rule · B authors first, then subscribers | A: B needs all three services too and changes the stored data twice | As recommended, 2026-12-25 |
| Q-2 | AC-48 of step 5 (locked) says that no email is sent for complaint events | A superseded by 7a, recorded; locked file untouched, its two tests adapted · B keep, then 7a is impossible | A | As recommended, 2026-12-25 |
| Q-3 | Page the link opens | A author `/my-complaints/{id}`, subscriber `/complaints/{id}` · B public page for all | A: the public page is "not found" for the author of a rejected complaint | As recommended, 2026-12-25 |
| Q-4 | Reopened before a delayed "closed" email leaves | A cancel it; each new closing sends its own · B send anyway | A | As recommended, 2026-12-25 |
| Q-5 | Content | A category, object, dates, result, reason from the list; number only for the author; a subscriber of a rejected complaint gets no object; never description, staff comment or files · B as A plus the staff comment for the author | A | As recommended, 2026-12-25 |
| Q-6 | What is stored about recipients | A only while the email waits; erased when it is finished, and never sent or kept after account deletion · B permanent history | A (PRV-07) | As recommended, 2026-12-25 |
| Q-7 | Who is a subscriber, and leaving | A subscribed when the event is processed, checked again before sending; one sentence says where to unsubscribe · B one-click link with a token | A: NOT-06 forbids tokens | As recommended, 2026-12-25 |
| Q-8 | Help articles now | A two or three sentences in existing articles, `uk` and `en` · B all in 8c (SLICES rule 6) | A (DOC-05), as in 6a and 6b | As recommended, 2026-12-25 |
| Q-9 | Correct NOT-06 | A replace its text as below · B leave it | A | As recommended, 2026-12-25 |

Proposed NOT-06: "The link in an email about a complaint leads to the complaint page: the author's own page for the author, the public page for a subscriber. No link signs anybody in or contains personal data. One-time links that confirm an address or set a password are allowed."

## Defaults (accepted by the human, 2026-12-25)

| ID | Default |
|---|---|
| DF-01 | Language is the one stored in the account when the email is sent; dates in the city's time zone |
| DF-02 | No email about taking, transfer, moderation, reopening or hidden evidence |
| DF-03 | No emails for events before the installation; an older complaint closed later does send one |
| DF-04 | City switched off: the author's email is sent, a subscriber's is not |
| DF-05 | One separate email per recipient |
| DF-06 | In normal operation an email leaves within 2 minutes (a new figure, not in REQUIREMENTS) |
| DF-07 | Complaint events get their own queue; account emails are not held up by complaint emails |
| DF-08 | The database change in `notification-service` only adds; existing deliveries stay |
| DF-09 | Tier stays Standard with a mandatory security pass, unless `risk-triage` raises it |
| DF-10 | ARCHITECTURE and TESTING are updated with the build |

Release: earlier specifications block release to residents before step 7. That is now 7a and 7b; accepting 7a alone does not lift it.
