# Acceptance test A, round 2 (change 1): stage1-sign-in

**Verdict: ACCEPTED**

19 criteria checked: 19 PASS, 0 FAIL, 0 NOT RUN. No defects and no SPEC-ISSUE.

Black box, local acceptance copy `a`, headless Chromium (Playwright) plus API calls, test clock for time limits. The attempt-limit wait in AC-86 was real time.

## Results

| Criterion | Result | Evidence |
|---|---|---|
| AC-01 | PASS | Registration in `uk`: "Перевірте пошту" screen, `/me` 401, exactly one Ukrainian email with a link after under 1 s. |
| AC-03 | PASS | Opening the link alone: sign-in still 401 `INVALID_CREDENTIALS`. After submitting the password: "Address confirmed", `/me` 401; then sign-in 200 and the account page shows "Address confirmed". |
| AC-04 | PASS | 23 h 59 min: confirmed. Second use and exactly 24 h 00 min: 400 `TOKEN_INVALID`, "This link is no longer valid", "Get a new link". The 24 h account stayed unconfirmed; the new link worked. |
| AC-05 | PASS | After "Send again", L1 with the correct password: 400 `TOKEN_INVALID`; L2: 200. |
| AC-06 | PASS | Unconfirmed account and Olena (`en`): 401 x5 with identical code and message, 6th 429 `RATE_LIMITED`, no cookies. The unconfirmed case repeated in `uk`. The 401 message says to confirm first; its link opens `/check-email`, which sent a second email. |
| AC-07 | PASS | Re-registration with capitals and trailing space: same screen as for a new address; "account already exists" email (Ukrainian, sign-in and recovery links only, no confirmation link); old password 200, new one 401. |
| AC-08 | PASS | L1 refused with P1 and with P2 (`TOKEN_INVALID`); L2 with P1: 401, link stays usable; L2 with P2: 200; then P1 401, P2 200. |
| AC-09 | PASS | `en` and `uk`: wrong password and unknown address give the same 401 `INVALID_CREDENTIALS`, body and on-screen message. |
| AC-16 | PASS | Unconfirmed account: recovery, sign-in 200, shown confirmed. Google-only account: recovery, password sign-in 200, same account ID. |
| AC-17 | PASS | Google sign-in, sign out, Google sign-in again: same ID, confirmed both times. |
| AC-18 | PASS | Google with Olena's address: same ID; her password still works. |
| AC-19 | PASS | Google user is in a confirmed account; earlier link 400 `TOKEN_INVALID`; the old password 401. |
| AC-25 | PASS | District page, Sign in, Create an account; confirmed in another browser; "Sign in" from the confirmation page carried `returnTo`; arrived on the district page. |
| AC-51 | PASS | Next request at 29 min: 200; another session at 30 min: 401. Sign-in page with explanation seen under AC-88. |
| AC-52 | PASS | Active every 20 min: 200 at 11 h 59 min, 401 at 12 h. |
| AC-54 | PASS | PA-A blocked EX-A on the staff screen: both sessions 401; sign-in message and code identical to a wrong password; recovery neutral, no email. EX-A unblocked afterwards. |
| AC-86 | PASS | 5 wrong: 401; 6th (correct): 429, `Retry-After` 891 s; after 896 s real time the same link confirmed and sign-in worked. Recovery path: the confirmation page leads to recovery, the address becomes confirmed, the old password gets 401. |
| AC-88 | PASS | At 25 min an `alertdialog` with a title, "ends in 5 min", focus inside. Twice: "Stay signed in" by keyboard, dialog closed, focus back on the same checkbox, checked units unchanged. The second choice was made at +29 min and the session was alive 25 min later. Without a choice: still on the page at +29.5 min, then sign-in page "Your session has ended", `/staff/me` 401. |
| AC-89 | PASS | Two tabs, activity in one: no warning in either at 25 min of the other's idleness, nor later. At 11 h 55 min both show "The session ends in 5 min and cannot be extended. After that you will need to sign in again", only "I understand". At 12 h both go to the sign-in page. |

## Exploration

- Forgot to confirm, at 360 px in `uk` and `en`: register, 401 on sign-in, resend link, wrong password on the confirmation page, confirm, sign in, 429. Page width stayed 360 and the automated overflow check found nothing clipped. Screenshots viewed: `uk` 401 and `en` 429.
- Staff warning over the open "Reject the request?" dialog at 360 px, `uk` and `en`, both inactivity and 12-hour warnings: the warning is on top with focus, is reachable by keyboard, and after closing it focus returns to the reason field with the typed text intact.

## Defects

None.

## Remarks (no criterion affected)

1. Escape on the inactivity warning closes it and extends the session, the same as "Stay signed in" (it sends `GET /staff/me`; the user was still signed in 6 minutes later). This looks reasonable as a deliberate key press.
2. The 429 sign-in message shows only the wait time; the "confirm first" hint and the resend link from the 401 message are gone. AC-06 asks for them on the 401 attempts, so it passes, but a person who forgot to confirm sees no way forward for 15 minutes unless they remember the earlier message.
3. `/check-email` opened from the sign-in message or "Get a new link" is headed "Check your email" although nothing has been sent yet; the text below asks for the address.

## Differences from the literal test data

- AC-01, AC-17: unique addresses and Google subjects instead of `olena@example.test`, `g-1`, `ivan@example.test`, because the criteria require that no such account exists.
- AC-25: the first district listed for city A (East District) was used as A1.
- AC-52, AC-51: session requests made through the API.

## Not run

- All other acceptance criteria (outside this retest scope).
- Screen reader and axe: "is announced" in AC-88 was judged from the `alertdialog` role and its title only.
- Browsers other than headless Chromium; real phones.
- AC-88 and AC-89 with real elapsed time (test clock and page clock were advanced instead).
