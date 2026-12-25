# Human review: stage1-emails (slice 7a)

**ACCEPTED by the human on 2026-12-26.** Committed locally, not pushed.

## What was built
Residents get emails about their complaints, in `uk` or `en`: received (author), resolved and rejected (author and followers). Followers see no number, and for a rejection no object. Emails follow the state at the time of sending: no email after unsubscribing, account deletion, a reopening or, for followers, in a city that is switched off. They wait out failures for up to 24 hours and do not hold up account emails.

## Verdicts
| Check | Result |
|---|---|
| Code review, round 1 | PASS, 5 minors |
| Tester A, tester B, security, performance, round 1 | all ACCEPTED |
| Lint, types, unit, contract, build, API 978, E2E 17 | pass |
| Integration, 809 | pass in the third run; see below |
| Upgrade from `475f306`, rollback | pass |
| Nine deliberate breaks | all caught |

## Known issues (none blocks; all in `backlog.stage1-emails.md`)
- RG-1, from step 1: `Retry-After` can be up to 0.5 s too short, so `rate-limit.spec.ts` AC-82 fails now and then. It failed once in this run. The first integration run failed on a `geo-service` timeout under load.
- SEC-M1: an event with an impossibly large number would hold up all complaint emails. Only somebody who can publish to the broker can send one. A one-line fix.
- SEC-M2: a deletion at the very moment recipients are written can leave an ID for up to 24 h. The approved spec accepts this.
- Two missing tests: a mail server that repeats the address in its refusal, and a deletion during sending.

## Not verified
Real mail programs, a native reader's view of the Ukrainian texts, more than 200 followers, two instances of the service under load, long or URL-like object names seen in a mail program.

## Try it yourself
`pnpm infra:up`, `pnpm db:migrate`, `pnpm dev`; emails at http://localhost:8025.
1. Submit as one resident, follow as another in English, close as staff: compare the two emails and open both links signed in and signed out.
2. Reject a followed complaint: does the follower's email say enough?
3. Stop the mail container, close a complaint, delete the follower's account, start mail again: only the author gets an email.
4. Read the Ukrainian texts (spec 4.5) as a resident would.
