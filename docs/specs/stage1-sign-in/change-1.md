# Change 1 to stage1-sign-in: confirm first, session warning

Status: **approved by the human on 2026-12-24.** The texts below replaced the ones in `acceptance-criteria.md`, and the criteria were locked again.

## Decisions of the human, 2026-12-24

| Question | Answer |
|---|---|
| Warn staff before the 30-minute sign-out? | Yes |
| Reset the email limit when an account is deleted? | Yes. Only a confirmed resident can sign in and therefore delete, so the limit is now reset only for confirmed addresses |
| May residents sign in before they confirm the address? | No. They confirm the email first |

## Why the sign-in page does not say "confirm your email first"

If the page said so only for unconfirmed accounts, anyone could register an address, try to sign in and learn from the answer whether that address already had an account. AUTH-03 forbids that for recovery and DF-08 for registration. So an unconfirmed account gets the same answer as a wrong password, and the hint about confirmation is part of the message that everybody sees.

## Requirement

`REQUIREMENTS.md`, AUTH-02:

> **AUTH-02.** For password registration, the email address is confirmed by a message. Sign-in with a password, and therefore submitting complaints, is not possible before confirmation.

## Defaults (`spec.md`, section 3.2)

| ID | New text |
|---|---|
| DF-05 | Unconfirmed residents cannot sign in with a password. The answer is the same as for a wrong password, and it counts as a failed attempt. The message for everybody says that a new account must be confirmed first and links to the page that sends the email again |
| DF-09 | Registering again with an unconfirmed address replaces its password with the new one and cancels older links |
| DF-12 | Google with a verified address: links to a confirmed account; removes the password and links of an unconfirmed one first. An unverified Google address is refused |
| DF-33 (new) | The staff portal warns 5 minutes before a session ends. The idle limit (30 minutes) can be extended with "Stay signed in", any number of times. The 12-hour limit cannot be extended: it is a deliberate security limit, the exception to WCAG 2.2.1. The warning time is a setting |

## Changed criteria

**AC-03** (P1) ← AUTH-02, DF-06
- Given the confirmation email of AC-01
- When the link is opened within 24 hours, and then `Sunny-Harbor-2026` is entered and submitted
- Then opening alone confirms nothing (sign-in with this password still fails as in AC-06); after submitting, the address is shown as confirmed, the visitor is not signed in by this, and signing in works and the account page shows the email as confirmed.

**AC-06** (P1) ← AUTH-02, AUTH-03, DF-05
- Given an unconfirmed account registered with password P, and Olena's confirmed account
- When sign-in is tried 6 times with P for the first address, and 6 times with P for Olena's address
- Then for both addresses the first 5 attempts give the same 401 `INVALID_CREDENTIALS` with the same message, the sixth gives 429 `RATE_LIMITED`, and no session is created; the message says that a new account must be confirmed first and leads to the page that sends the email again.

**AC-08** (P1) ← AUTH-02, DF-09
- Given an unconfirmed account registered with password P1, with link L1
- When the same address is registered again with password P2, which sends link L2
- Then L1 is refused, L2 with P1 is refused, L2 with P2 confirms, and after that only P2 signs in.

**AC-19** (P1) ← AUTH-06, DF-12
- Given an unconfirmed account for `victim@example.test` with password `Attacker-Pass-2026` and its confirmation link
- When Google sign-in returns that address, verified
- Then the Google user is signed in to a confirmed account, the earlier link is refused and `Attacker-Pass-2026` does not work.

AC-06 was P2 and becomes P1, because it now protects access. All other criteria stay as they are.

## New criteria

**AC-88** (P1) ← STF-04, NFR-03, DF-03, DF-33
- Given PA-A in the portal with a half-filled decision, and no action for 25 minutes
- When the warning appears, "Stay signed in" is chosen, and the same happens a second time
- Then the warning says when the session ends, is announced, takes the focus and can be used with the keyboard; after each choice it closes, the focus returns, the half-filled decision is unchanged, and the session lasts another 30 minutes. Without a choice the session ends at 30 minutes as in AC-51, with the explanation on the sign-in page.

**AC-89** (P2) ← STF-04, DF-03, DF-33
- Given PA-A signed in and active in one of two open tabs
- When 25 minutes pass since the last action in the other tab, and later 11 h 55 min have passed since sign-in
- Then the unused tab shows no warning while the first one is in use; at 11 h 55 min a warning says that the session ends in 5 minutes and that signing in again will be needed, without an offer to extend it.

## Effect on the build

- `identity-service`: password sign-in refuses unconfirmed accounts exactly like a wrong password. `GET /staff/me` additionally returns how long the session still lasts and the warning time. This is an addition, so existing clients keep working.
- `citizen-web`: the message on the sign-in page changes; the "confirm your email" reminder in the header is removed, because no signed-in resident can be unconfirmed.
- `service-portal`: the warning dialog, shared between tabs, in both languages.
- Tests: registration, sign-in, Google and recovery tests that sign in before confirming are changed to the new criteria. New tests for AC-06, AC-88 and AC-89.
- After the build: code review of the changes, then a retest of the changed criteria and of accessibility finding F2.
