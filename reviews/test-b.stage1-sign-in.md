# Tester B: stage1-sign-in, user journeys and impact regression

**Verdict: ACCEPTED.** 0 blockers and 0 functional defects in the journeys walked. Usability concerns are in section 6, gaps in section 7.

## 1. Build and environment

- Uncommitted working tree on `main`. Acceptance copy `b`: citizen web `localhost:4673`, service portal `localhost:4674`, Google stand-in, Mailpit, test clock. Per-IP limit raised (expected).
- Driven through the UI with headless Chromium from Node scripts, at 1280 px and partly at 360 px. About 8 minutes of walking.
- App codes came from the test clock, not from a real phone.

## 2. Validation

| Workflow, role | Completed | Observations |
|---|---|---|
| Resident: register, resend, confirm, sign in, account (UK) | Yes | Field errors are clear. The old link is refused after "Send again". A refreshed confirm page asks to open the link again. A wrong password keeps the link usable |
| Resident: forgot and reset password (EN) | Yes | Common password refused. Old password refused afterwards. A used link is refused on submit |
| Resident: language switch | Yes | Typed email and the shown error are kept and translated |
| Resident: Google (cancel, unverified, link to a confirmed account, new account, over an unconfirmed account) | Yes | Clear messages. The password still works after linking to a confirmed account. The unconfirmed account's old password stops working |
| Resident: delete account with sign-in again | Yes | 20-minute-old session asked to sign in again; Google sign-in returned to `/account`; deletion then succeeded. Password sign-in is refused afterwards. A fresh Google account was deleted at once |
| Resident: expired link, new link, confirm | Yes | Unconfirmed resident can sign in and sees the reminder, which is gone after confirmation |
| Employee: request, approval, email, password, 2FA setup, recovery codes (UK) | Yes | Wrong code gives a clear message. Ten codes. Cannot continue without ticking "saved" |
| Employee: later sign-in by app code; lost phone, recovery code | Yes | Code accepted in lower case with spaces; reuse refused |
| Employee: refresh on the codes page before confirming | Yes | "Setup was not finished" message, new key, no dead end |
| Staff: forgot password (EN, 360 px) | Yes | New password saved; second factor still required |
| Two approvers: approve against reject of one request | Yes | Second approver is told it was already decided and that theirs was not applied |
| Approver: reject with a reason | Yes | Reason appears in the applicant's email |
| Approver: session expiry with a half-filled rejection | Yes | "Unfinished decision is kept"; after sign-in the dialog and reason are restored and the rejection goes through |
| Approver: change role and units, block, unblock, reset 2FA, with the employee's browser open | Yes | Each takes effect on the employee's next page load. A blocked employee cannot sign in. After unblock the same password and app code work. A second approver's stale "Block" is refused with a message |
| Tabs in one browser | Yes | Signing out in one tab sends the other to sign-in |

Screenshots checked by eye: citizen sign-in, registration errors, approval card, reject dialog, 2FA setup and district map at 360 px. All read sensibly.

### Exploratory charters (`risk.md` section 5)

- **1 (two tabs, both apps, one address as resident and staff):** no cookie mix-up. With `co-a` registered also as a resident, both sessions coexist and resident sign-out leaves the staff session. Staff sign-out with a live resident session was not tried. Back after sign-out showed no protected data.
- **2 (staff lifecycle, two approvers):** no lost decision or leftover privilege seen. A portal admin's list showed only executors and controllers of city A.
- **3 (email links):** old message, repeated send, expired link and opening in another browser work. Stopping Mailpit was not run.

## 3. Impact regression

| Workflow | Result |
|---|---|
| Public city and district maps, guest and signed-in resident, UK and EN, 360 and 1280 px (8 combinations) | PASS. Map, legend and district list render; no horizontal overflow, page errors or failed API responses (`/me` excluded from the check) |
| Header additions ("Sign in" / "Account", language) on map pages | PASS. At 360 px the language switch wraps to a second row without overlap |
| Return to the city page after password sign-in from it | PASS |

## 4. AC cross-check (exercised only)

"Part" means only the named portion was observed, not the whole criterion.

| AC | Result | Evidence |
|---|---|---|
| AC-01, AC-05, AC-06 | PASS | UK email; old link refused after resend; unconfirmed reminder |
| AC-18, AC-37, AC-55, AC-57, AC-58 | PASS | Sections 2 and 3 |
| AC-44, AC-45, AC-46, AC-48 | PASS | Test-clock codes; AC-45 by page reload, not by closing the browser |
| AC-03 | Part PASS | Confirm with password, wrong password; 24 h boundary not measured |
| AC-13, AC-14, AC-15 | Part PASS | Old password refused; used link refused; common password refused |
| AC-19, AC-20, AC-21 | Part PASS | Old password refused; unverified refused; cancel message |
| AC-24, AC-27, AC-29 | Part PASS | City return path; deletion; 20-minute session, not the 9 and 11 minute boundaries |
| AC-34, AC-36 | Part PASS | One card for a repeated request; rejection reason email (UK only) |
| AC-54, AC-65, AC-71 | Part PASS | One employee browser; one sign-out direction; unknown address limited on the 6th try |
| AC-NFR-01, AC-NFR-03 | Part PASS | Screens walked only |

All other criteria: NOT RUN by this tester.

## 5. Defects

None found.

## 6. Usability concerns (not defects)

| ID | Concern | Severity |
|---|---|---|
| U-1 | Portal: a signed-in employee who presses Back from "My profile", or opens `/sign-in`, sees an empty sign-in form with no menu and no hint that they are still signed in. The session is alive. The citizen app redirects in the same case | Low |
| U-2 | A blocked employee sees "Your session has ended", then "Wrong email or password". Nothing suggests contacting an administrator. Probably intended (no account disclosure), but a blocked person may keep resetting the password | Low |
| U-3 | The stale-action message joins two causes ("data has already changed, or this is the last active platform administrator"). The second is irrelevant to a portal admin | Low |
| U-4 | A used reset link still shows the "New password" form and is refused only after a password is typed | Low |
| U-5 | A password recovery email requested from an English screen arrives in Ukrainian when the account is Ukrainian. This follows DF-25; users may not expect it | Info |

**SPEC-ISSUEs:** none.

## 7. NOT RUN

- Stopping Mailpit, RabbitMQ, Redis, identity or the database (charters 3 part and 4, AC-74, 75, 83, 87, NFR-10 to 12): separate passes, stops not allowed here.
- Load, accessibility and keyboard, cookie and CSRF inspection, logs: separate passes.
- Admin command line (AC-66 to 68, 80, 81): not a UI journey, time.
- Platform admin journeys, including approving portal and platform admins (AC-39, 60, 61): time.
- Controller `/requests` and `/staff` access, city B approver, audit log, Diia button, cancel of the delete dialog, Google switched off, exact time boundaries (24 h, 30 days, 30 min, 12 h), 500-character reason: time.
- Real authenticator app and skewed phone clock (charter 5): no device.

## 8. Notes for the orchestrator

- **Write guard.** I first created my throwaway scripts in the scratchpad `work/tester-b/` folder, as instructed, with shell heredocs and one Python rewrite. The guard later blocked a `sed -i`, then a Write to that folder, stating that this agent may write only under `reviews/test-b.*` and `reviews/acceptance-state`. The earlier shell writes were therefore outside that rule although not blocked. After the block, the one new script went to `reviews/acceptance-state/stage1-sign-in/tester-b-s8.mjs`. The scripts and data they produced remain in the scratchpad, including `emp.json` with the 2FA key and recovery codes of a disposable account.
- **State left in copy `b`.** The test clock is about 34 hours ahead and was not reset. Some recovery codes of `pa-a` and `pa-a2` are used up. `co-a` now also has a resident account. Accounts with the `tb-` prefix remain.
