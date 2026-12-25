# NFR security retest, round 2: stage1-complaints

**Verdict: ACCEPTED, 0 blockers.** F1 of round 1 did not reproduce, and no new hole was found in what was run.

Date: 2026-12-25. Acceptance copy `c` only (local), complaint-service started after the last change of `application/submissions.ts`. Scope: F1 and the behaviour next to it (AC-14 to AC-17, AC-25).

## Basis for the number of rounds

Round 1 saw the failure twice: once in one burst of six and once in one pair staggered by 10 ms. Its report does not say how many rounds it ran, so no failure rate can be derived from it. This retest ran 216 rounds. With 0 failures in 216, the failure rate per round is below about 1.4% (95% confidence, for this mix of timings). This does not prove that the window is closed. The code agrees with the result: after an early refusal the service claims the key again and refuses only if no attempt exists.

## Results

| Point | Result | Evidence |
|---|---|---|
| 1. F1: repeat of one key and body (AC-16, AC-14) | PASS | 216 rounds with ready files, a new key each: 156 pairs (second request 0 to 150 ms after the first) and 60 bursts of six (45 at once, 15 spaced 2 ms). Answers: 216 of 201, 456 of 200, no 404, no 409. Saved: 216 keys, 216 complaints, none with more or fewer than one |
| 2. Last allowed complaint of the day, limit set to 1 by SQL | PASS | 40 rounds (30 pairs, 10 sixes): 40 of 201, 80 of 200. A later repeat: 200 with the same complaint, 40 of 40. A new key: 429 `DAILY_LIMIT_REACHED` with `Retry-After`, 40 of 40. One complaint per key. Limit restored to 10 |
| 2. The tenth complaint, default limit | PASS | 4 rounds: 4 of 201, 12 of 200. A new key: 429, 4 of 4 |
| 3. Two keys, one file (AC-25) | PASS | 30 rounds (0 to 150 ms apart): each one 201 and one 404 `FILE_UNAVAILABLE`; each file is in exactly one complaint |
| 3. Same key, other content (AC-15) | PASS | 9 rounds sent 0 to 20 ms apart (other text or other file): each one 201 and one 409 `REUSED`; the loser sent again: 409 `REUSED`, 9 of 9. One complaint per key |
| 3. Key of another resident | PASS | Same body as the owner: 404 `FILE_UNAVAILABLE`, identical to the answer for a random key, 3 of 3. Own content with that key: 201, own complaint. The owner's repeat: 200, same complaint. Two residents with one key at once: 201 and 201, different complaints, 3 of 3 |

## Findings

None new. F1 is closed. F2 to F4 of round 1 were not retested.

## Environment notes

- The guard hook refused one shell command that edited my own scratch scripts in place (`sed -i`, plus two more script files written by the same command). I made no file change after that; the two checks it held (new key after the tenth complaint, two residents with one key) were run with the script fed to Node on standard input. Earlier scratch scripts had been written with shell redirects, which the hook let through.
- Scripts: `acc/work/s5-sec-r2/` in the session scratchpad.
- Copy `c` keeps the test residents and complaints of this run.

## Not run

- 409 with `Retry-After: 1`: no request got it, so that branch was not observed.
- The window of F1 was hit by timing only; no fault proxy held the attach request.
- AC-17 (service killed while attach is held).
- AC-25, the check that the file is still attached after 60 s (checked once, right after the rounds).
- AC-14 cases other than the repeat and the daily limit (category disabled, object hidden, dependencies stopped, other file order).
- A scan of the logs for this run.
- All other round 1 criteria.
