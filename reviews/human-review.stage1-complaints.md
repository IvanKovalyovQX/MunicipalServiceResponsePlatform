# Final check: stage1-complaints

## What was built

- **Complaint service.** A signed-in resident submits a complaint about an object: category, text, 1 or more photos and videos. A repeated send never creates a second complaint. There is a daily limit, and the complaint goes to the responsible unit by itself.
- **Resident screens.** The form in the object window, similar complaints with "I have the same problem", the history of an object, "My complaints", the own page and the public page. In Ukrainian and English, from 360 px, by keyboard.
- **Privacy.** Public answers have no author and no number. The text is public only after moderation. Deleting an account removes the link to its complaints.

Not in this step: staff actions, moderation and reopening (step 6), emails about complaints and priority (step 7).

## Verdicts

| Check | Result |
|---|---|
| Code review, part A (service) | PASS |
| Code review, part B (screens) | PASS in round 3; 3 major and 8 of 10 minor findings fixed, 2 listed below |
| Tester A, service rules | ACCEPTED: 56 of 57 criteria pass, 1 question (Q-2) |
| Tester A, screens | ACCEPTED: 14 of 18 pass, 2 partly, 1 question (Q-1), 1 is the story suite (253 pass) |
| Tester B, whole stories and regression | ACCEPTED, no defect |
| Security | Rejected in round 1 (a repeated send could be refused although it was saved), ACCEPTED in round 2 |
| Accessibility | Rejected in round 1 (keyboard focus lost in two places), ACCEPTED in round 2 |
| Performance, 100,000 complaints | ACCEPTED: reads 52 ms (limit 500 ms), sending 65 ms (limit 2 s), both at p95 in the slower of two rounds |
| Upgrade and `pnpm env:start` twice | Data, session and a waiting email kept |
| Development data after the API and complaint suites (AC-57) | Unchanged |

The upgrade check found that `pnpm dev` and `pnpm env:start` did not start at all with the new service. Fixed, with a test.

## Decisions of the human, 2026-12-25

Both recommendations are agreed, and the local commit without a push is approved. The locked criteria stay as they are: AC-66 is read without the header link, and the table in spec 4.8 is corrected.

| ID | Question | Recommendation |
|---|---|---|
| Q-1 (AC-66) | The criterion expects that a header link, clicked while the form is open, asks "Discard this complaint?". The form covers the page, so the header cannot be clicked. Close, Escape, Back and reload do ask | Keep the application, and read the criterion without the header link |
| Q-2 (AC-30) | The table in spec 4.8 calls evidence "Public" before moderation. The criterion says that a hidden file is never shown. The application follows the criterion | Keep the application, and correct the table: "Public unless hidden" |

## Known limits

- Similar complaints show only status and date until the text is moderated, so a resident can hardly tell whether it is the same problem. Moderation comes in step 6.
- The success message promises an email that is sent only from step 7. Do not open this to residents before that.
- There is no limit on refused submissions or on joining and leaving. Already on the list for launch.
- A resident signed out elsewhere still sees the draft in the open tab until it is reloaded (allowed by DF-25).
- In identity-service a sent internal message keeps the ID of a deleted account (from step 1).
- A video whose link has expired needs a second press of Play.
- Not announced to screen readers: removing a file and unsubscribing. "Try again" on a page puts the focus on its content, not its heading.
- "Too many files" can stay on the screen until the next Send, when the city lowered its limit meanwhile.
- In history a resident's own complaint is not marked, and the own page has no link to the object.

## Not verified

A real screen reader, a real phone, Safari and Firefox, a slow or interrupted real network; two rare messages (text too long, processing failed) in the running application; compression of large files under load. The last two one-line fixes (`refused = null` after a replaced attempt, `noteDeleted`) follow the reviewer's suggestions but were not reviewed again.

Several testers' shell commands in their scratch folders were refused by the guard hook. They ran the same scripts another way. No locked file was involved, and the criteria are intact.

## Try it yourself

1. `pnpm env:start`, then open http://localhost:5173. Emails arrive at http://localhost:8025.
2. As a guest, find a building and press "Submit a complaint". Register, confirm the email, and see whether you come back to the form.
3. Add photos and a video, remove one, press Back and keep editing, then send.
4. Open the complaint under "My complaints", and its public page in a private window: no name, number or text there.
5. The same on a phone-sized window, and by keyboard only.

A complaint that was sent cannot be deleted, so use invented text: it stays in your development data.
