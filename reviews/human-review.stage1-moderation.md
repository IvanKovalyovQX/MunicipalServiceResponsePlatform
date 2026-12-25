# Acceptance summary: stage1-moderation (6b)

## What was built

- **Portal admins** decide what the public sees of each complaint: text, files and evidence. There is a waiting list, oldest first. A decision can be changed; hiding evidence needs a comment.
- **Residents** can reopen a resolved complaint for a limited time and give a reason. They see what is hidden, and their own complaints are marked in the history of an object.
- **Followers** of a rejected complaint see status, category, dates and reason, and can unsubscribe. Everybody else sees "not found".
- **Executors** see reopened complaints, the reason and the earlier evidence.
- Help articles in `uk` and `en`.

## Results

| Check | Result |
|---|---|
| Code review, 3 rounds | PASS. The one fix after round 3 (R3-1) was not reviewed again |
| Gate: unit, types, lint, contracts, build, 388 stories, integration (complaint, identity, catalog), 17 end-to-end tests | passed, before the fix of R3-1 |
| API tests | In that gate 966 passed, 1 failed and 7 did not run: a mistake in the choice of test data. Fixed; the 17 affected files (35 tests) and the 4 catalog tests passed. The last complete run without failures (974) was earlier the same evening, and no service code has changed since |
| Final recheck after R3-1 | 59 stories, 119 unit tests, type check and lint of the affected parts passed |
| Upgrade from 6a (AC-41) | passed on a test copy, including interrupted work, unsent events and a second start |
| Speed (AC-NFR-01) | 95% of list requests within 41 ms with 100,000 waiting complaints; limit 500 ms |
| Help articles (AC-56) | every control name exists on a screen, contents compared with spec 5.7; the steps were not walked through on running screens |

## Not done, on the human's instruction to start no new full passes

The plan for this tier asks for these. They were **not run**:

- The two independent acceptance testers, and the separate security and accessibility passes.
- AC-NFR-03 (P1): the complete walk by keyboard. Single stories check the focus.
- AC-NFR-04 (P1): a real screen reader. The automated check of the stories passed.
- AC-NFR-05 (P2): 200% zoom. 360 px and 1280 px are checked automatically.
- AC-16, AC-35: waiting the real 10 minutes until an old link to a hidden file dies. Its signed expiry time is tested.
- AC-41: `pnpm env:start` itself. The check used the same migration and services through the test copy's own start script.
- The scan of the logs after the last test-data fix. It passed in the last complete run on the same service code.

## Open points

`reviews/backlog.stage1-moderation.md`: 6 points, none fails a P1 or P2 criterion.

## Worth trying yourself

1. As a portal admin: hide one photo, save, and open the public page in a private window.
2. As a resident: reopen a resolved complaint, then look at it as an executor.
3. Follow a complaint, have it rejected, and open its address as the follower and as a guest.
