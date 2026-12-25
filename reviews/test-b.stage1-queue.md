# Tester B: validation and impact regression, stage1-queue (6a)

**Verdict: ACCEPTED. Blockers: 0. Confirmed defects: 0.**
The staff workflows walked below can be completed end to end. This covers the journeys listed, not every criterion.

## 1. Environment

- Local acceptance copy `c` (portal, citizen web, services, own databases and clock), uncommitted working tree. 2026-12-25, about 19:14 to 19:29.
- Headless Chromium driven by scripts (the MCP browser tools were not available). Phone width 390 px and desktop 1280 px, `uk` and `en`.
- Outages were simulated: aborted or delayed requests in the browser, and `pause` / `resume` of `complaint-service` of copy `c`.
- Screenshots: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/s6-b/`.

## 2. Validation

| # | Workflow (role) | Result | Evidence |
|---|---|---|---|
| 1 | Executor on a phone: list, card, map, double-tap Take | Completed. One take, "Ваше", history names the executor | `list.png`, `map.png`, `back.png` |
| 2 | Upload with the network down, then "Try again" on a slow one | Completed. The file is named in the failure; send stays unavailable with the reason | `fail.png`, `uploading.png` |
| 3 | Leave for the list during the upload, then Back | Completed. The form is open and the file is "Готово" | `back.png` |
| 4 | Return after 25 hours with the form open | Completed. Sign-in notice says the decision is kept; comment and file restored; closed | `restored.png`, `result.png` |
| 5 | Close with the answer lost, confirm double-clicked, send again | Completed. Unknown-outcome message, then "Complaint resolved."; one `close` log entry | `lost-close.png`, `resend-close.png` |
| 6 | Transfer out of own unit with the answer lost, send again | Completed. Text kept on a card that is no longer available; resend says "Complaint transferred." | `lost-transfer.png` |
| 7 | Two executors press Take | Completed. The second reads "A colleague has already taken this complaint.", focus on the message | console |
| 8 | Admin returns the complaint while the executor writes a transfer comment | No loss. "This complaint has changed", text kept | `stale.png` |
| 9 | Second admin rejects while the executor has the closing form with a file and comment | No loss. Present state shown, comment and file kept, send unavailable | `reject-race.png` |
| 10 | Portal admin: unrouted, send with no route, then with it | Completed. "No active unit handles this category in this district. Nothing was changed.", then moved | `unrouted.png` |
| 11 | Portal admin blocks a signed-in executor while `complaint-service` is paused | Completed. After resume the complaint is `OPEN`, history "Returned automatically: the person was blocked". The executor's next send leads to sign-in. Unblock and take again work | `blocked-pa.png` |
| 12 | Portal admin changes a signed-in executor to controller | Completed. Complaint back to `OPEN`; the executor's send says "You can no longer do this with this complaint." | console |
| 13 | Controller and platform admin look | Lists, filters and cards open; no action buttons; platform admin gets the "Choose a city" hint | `co-a.png`, `pl.png` |
| 14 | Resident and guest after rejection, transfer, closing | Author sees the rejection reason and comment and the closing comment with evidence. Transfer shows the new category; the transfer comment appears nowhere. Guest gets "not available" for the rejected one | `own-cl.png`, `guest-cl.png` |

Leak scan: public and resident JSON answers for the rejected, transferred and closed complaints (guest, author, a second resident) held no staff name, unit, assignee or staff comment. The same patterns do appear in the staff card, so the scan can see them; resident notes were found only in the author's own answers.

## 3. Impact regression

| Workflow | Result |
|---|---|
| Resident submits through the form (phone, with a photo) | Pass, number shown |
| "My complaints" and own complaint pages | Pass, four statuses shown correctly |
| Subscription | Pass on an open complaint (204); refused on a closed one (409). Guest view of the subscribed pages unchanged |
| History on the map object | Pass: resolved with "Показати докази", active ones listed, description and files hidden until moderation |
| Delete an account with open, closed and rejected complaints | Pass: account deleted, all four rows kept with the author erased, closed one still public |
| Staff management: block, unblock, change role and units | Pass |
| Session warning, then expiry, then sign-in | Pass: warning with "Stay signed in"; return to `/complaints?status=CLOSED&mine=true` with the filters |

## 4. AC cross-check (only what was exercised)

| AC | Result | Note |
|---|---|---|
| AC-24, AC-57 | PASS | Screen path for unrouted and no route |
| AC-25 | PASS (partial) | Own page, public 404; events not read |
| AC-28 | PASS (partial) | Own, public and object history; events and file removal not checked |
| AC-38 | PASS (partial) | One complaint, with the consumer delayed |
| AC-39 | PASS (partial) | Role change only |
| AC-50, AC-52 | NOT RUN | Only the return path with filters and the highlighted object were seen |
| AC-53 | PASS (partial) | Observed for executor on waiting and own complaint; controller and platform admin have none |
| AC-54, AC-55 | PASS | |
| AC-56 | PASS (partial) | Confirmation window text and result; empty-field errors not checked |
| AC-58 | PASS (partial) | Video (webm) and photo at 390 px; headless, not a touch device |
| AC-60 | PASS (partial) | Lost answer for close and transfer; Take double-clicked |
| AC-61 | PASS (partial) | Back and expired session; a second person on the same tab not run |

## 5. Defects

None confirmed. One suspected case (empty-field errors on the sign-in page after expiry) was my script clicking the sign-in button; it did not recur with a session that expired on send from the release form.

## 6. UX remarks and spec notes (not defects; all match the spec as written)

1. **Wrong unit risk.** The transfer form does not name the unit that will receive the complaint, neither before sending nor in the result. A sender who loses access never learns where it went.
2. **Block and role change windows** do not say that the person's complaints in progress return to the queue, or how many there are.
3. **"Cancel" discards the typed comment** without a question (switching between forms keeps it).
4. **After a resent transfer** the page shows "Complaint transferred." together with "This complaint does not exist or is not available to you." and the title loses the number.
5. **"Your earlier files" grows long on a phone.** After a few attempts the closing form lists many entries named only "Фото 1 з 4" / "Відео", including failed uploads, above the comment and send button.
6. **Closing form** repeats the "Позначити вирішеним" button: the opener above the form and the send button inside it.

No SPEC-ISSUE raised.

## 7. NOT RUN

- Keyboard only, screen reader, automated accessibility, 200% zoom, 360 px overflow with long text (other passes).
- Fault-proxy, kill and outage cases of catalog, media and identity; events and service logs; performance; upgrade (AC-46, AC-47).
- 60-entry "Show more", priority marking, most list filters, switched-off city, disabled category, PA-B and EXB scope.
- 10-minute processing wait (DF-04), help articles, full comparison of texts with spec 4.10.
- Not confirmed: in two full-page screenshots the highlighted object was at the left edge of the map (`card.png`, `result.png`); it was centred in the others. This may come from the screenshot itself and is worth a look by hand on a real phone.

## 8. Test data and housekeeping

- Copy `c` now holds the complaints and residents created by these runs, and `ex-r1` has few or no unused recovery codes. The routing rule removed for the unrouted case was put back (70 rules); `complaint-service` was resumed; `ex-r2` was unblocked and restored as executor of the road unit, West District. The copy's clock was moved and then reset.
- Throwaway scripts are in `reviews/acceptance-state/stage1-queue/` (untracked). The first few were written into the scratchpad folder by shell before the pipeline guard refused a shell file edit; after that all scripts were written with the Write tool to the allowed folder.
