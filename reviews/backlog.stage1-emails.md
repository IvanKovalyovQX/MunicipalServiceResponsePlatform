# Backlog: stage1-emails

Minor remarks. None delays the slice. Candidates for a later slice.

| ID | From | Where | Remark | Proposal |
|---|---|---|---|---|
| CR-M1 | review 1 | `postgres-complaint-delivery-store.ts` `forget` | The index on `resident_id` covers waiting rows only and `forget` does not say so, so each deletion reads the whole table. The result is correct | Add `status = 'PENDING'` to the condition |
| CR-M2 | review 1 | `complaint-sender.ts` `#giveUp` | When the service was down past 24 hours, the final error line has no attempts and no last code (spec 4.3) | Log both |
| CR-M3 | review 1 | `complaint-erasure.spec.ts` | No complaint-email test uses a mail server that repeats the address in its refusal; logging the message of the error would not be noticed | Reuse the refusing server of `dead-letter.spec.ts` |
| CR-M4 | review 1 | `complaint-erasure.spec.ts` | No test deletes an account while its email is being sent | Hold the contact answer, publish the deletion, answer 503, expect `CANCELLED` without an ID |
| CR-M5 | review 1 | `postgres-delivery-store.ts` `createPool` | The parameter `max` is never passed; the service can open 20 connections | Remove it or choose a value |
| RG-1 | regression | `identity-service` `rate-limiter.ts` (step 1, unchanged here) | `Retry-After` comes from Redis `TTL`, which rounds to the nearest second, so it can be up to 0.5 s too short. A client that waits exactly that long can get a second 429, and `rate-limit.spec.ts` AC-82 fails now and then | Use `PTTL` and round up |
| SEC-M1 | security, reproduced | `packages/contracts/src/events.ts` `count` | `resolutionNo` has no maximum. An event with 3000000000 passes the check, the insert fails, and it is retried forever while later complaint emails wait. Needs the right to publish to the broker | Add `maximum: 2147483647`, so that such an event goes to the dead letters |
| SEC-M2 | security, by reading | `postgres-complaint-delivery-store.ts` `forget` and `nextNotice` | A deletion cannot see recipient rows that are not committed yet. The row is then cancelled at its first successful check, at most 24 h later. Spec 4.3 accepts this race | Keep as accepted, or close the race with a lock |
| TB-U1 | tester B | resident application, page of a rejected complaint (unchanged here) | A signed-out follower who opens the link first reads that there is no such complaint, then the line about signing in | Put the line about signing in first |
| PERF-1 | performance | `tests/perf/complaint-emails.mjs` | "waiting at reset" is 201 minus sent, not the rows that really wait; in three of four runs the recipients were not listed yet. An extra run with 189 and 157 emails really waiting gave 0.6 to 0.7 s | Count `PENDING` rows |
| PERF-2 | performance | the same script | It looks at one database only and drops the service log, so it cannot show by itself that no connection was refused | Keep and search the log |
| PERF-3 | performance | the same script | One closing without followers is a weak comparison | Take the median of several |
| PERF-4 | performance | `notification-service` pools (see CR-M5) | Up to 20 connections per instance; the shared local server came to 87-91 of 100 with all test copies running | Count the second pool when sizing (slice 9) |

## Fixed after the slice, at the human's request (2026-12-26)

- **SEC-M1:** whole numbers in events have a maximum, so such an event goes to the dead letters and later emails follow. Tests: `events.spec.ts`, `complaint-isolation.spec.ts`. The check of an existing event version became stricter; no service can store or send a larger number, so no new version was needed.
- **RG-1:** `Retry-After` is rounded up from milliseconds. Test: `rate-limit.spec.ts`, "Retry-After never ends before the window does".
