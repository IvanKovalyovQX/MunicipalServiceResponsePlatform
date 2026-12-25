# Final check: stage1-queue (delivery 6a)

## What was built

- **Lists.** "Complaints" for all staff, with filters that stay in the address, and "Unrouted" for administrators and controllers. Everybody sees only their own units or city.
- **One complaint.** Facts, description, photos, map, and the whole history with names of staff.
- **Everyday work.** Take, return to the queue, transfer to another category or district, reject with a reason, and close with photos or videos as evidence. Without a ready file a complaint cannot be closed.
- **Several people at once.** Who comes second is told so, and nothing is overwritten. If an answer is lost, sending again never does the same thing twice.
- **Staff changes.** When an executor is blocked, changes role or loses a unit, their complaints return to the queue by themselves.
- **Help** in Ukrainian and English for executors, controllers and administrators.

Not in this delivery: moderation and reopening (6b), emails, priority and overdue (step 7).

## Verdicts

| Check | Result |
|---|---|
| Code review, service | PASS in round 1 |
| Code review, screens | PASS in round 2; in round 1 two bugs could send a complaint to the wrong unit, both fixed with tests |
| Tester A, service rules | ACCEPTED: 50 of 50 criteria |
| Tester A, screens | ACCEPTED: 16 of 17 pass, 1 partly (AC-NFR-06: "Became a priority" cannot be produced before step 7; some rare messages seen only in Ukrainian) |
| Tester B, whole workflows and regression | ACCEPTED, no defect |
| Security | ACCEPTED, no finding to fix |
| Accessibility | ACCEPTED in round 3; five messages for screen readers fixed on the way |
| Performance, 100,000 complaints | ACCEPTED: the slowest required group of reads 32 ms at p95 (limit 500 ms), closing 85 ms with 10 at a time. Measured on a laptop on battery, so no promise about a server |
| Upgrade from the previous version | Old complaints kept, listed, taken and closed; no message lost |
| Last full run on the final code | All pass: API 916, stories 327, E2E 15, complaint-service 260, identity-service 118, catalog-service 71 integration tests, plus unit, contract, lint, types and build |
| `pnpm env:start` twice on the development installation | Everything healthy after 10 s and 8 s, settings file and record counts unchanged |

## Decisions of the human, 2026-12-25

Both recommendations are agreed, including the new texts, and applied.

| ID | Question | Recommendation |
|---|---|---|
| Q-1 | The test plan says that "Refresh" does not move the session warning. The server extends the session at every request of staff, so the warning follows it. A warning that ignored this would come too early | Keep the application, and correct the note in the test plan |
| Q-2 | After a session ends, the sign-in page says "Your unfinished **decision** is kept while this tab stays open." The text comes from step 2 and reads oddly for a comment on a complaint | Change it to "Your unfinished **work** is kept while this tab stays open." / «Незавершену роботу збережено, доки відкрита ця вкладка.» |

## Known limits

- "Cancel" in a form deletes what was typed without asking. The help says so. Uploaded files stay under "Your earlier files" for a day.
- Transfer does not show which unit will receive the complaint until it has been sent.
- The windows for blocking a person or changing a role do not say that complaints return to the queue. The help does.
- Links to photos on an open card work for about 10 minutes, then "Refresh" is needed.
- Files of a closing that was not finished stay attached and hidden while the complaint is active.
- Units without active executors are not marked in the lists.
- When the complaint service is down, the list shows the same error twice.
- If a complaint disappears right after an action whose result is unknown, a screen reader reads "could not confirm" twice.
- When the button that opened a form is gone, "Cancel" moves the focus to the page heading. Specification 4.8 says to the message, but the message closes together with the form.
- Lists of resolved complaints for a platform admin without a city, and searches that match almost nothing, read the whole history: 73 ms now, slower with more complaints. "Only mine" misses its index (32 ms).
- When the catalog service hangs, every list takes 1.5 s.
- The portal's first load is about 177 kB compressed, in one piece.
- Evidence cannot be hidden before delivery 6b, and it is public at once.
- No database check on the codes of rejection reasons until step 8.

## Not verified

A real screen reader, a real phone with its camera, Safari and Firefox, a clean clone, and the Ukrainian texts by a native reader. No automatic test proves that the list never refreshes by a timer; tester A watched it. In two of tester B's screenshots the building stood at the edge of the card's map; this did not happen again in 24 loads.

## Try it yourself

1. `pnpm env:start`, then the portal at http://localhost:5174 and the resident site at http://localhost:5173. Emails arrive at http://localhost:8025.
2. Submit a complaint as a resident. Sign in to the portal as an executor of the responsible unit, take it and close it with a photo. Look at it as the resident and in a private window.
3. Open one complaint as two members of staff in two browsers. Let one transfer it while the other types a comment.
4. Block an executor who has a complaint in progress, and see it return to the queue.
5. Close a complaint on a phone-sized window with a slow network, press Back in the middle, and go on.
6. **Look at the map on the card a few times**: the building should be in the middle.

Closing, rejecting and the history cannot be undone, so use invented complaints.

## Sign-off

Accepted by the human on 2026-12-25, with a local commit without a push and the start of delivery 6b.
