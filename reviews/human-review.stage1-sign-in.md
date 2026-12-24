# Your final check: sign-in (Stage 1, step 1)

## What was built
- **Residents** (`http://localhost:5173`): register with email and password, confirm the address, sign in, recover the password, sign in with Google (a local stand-in), delete the account. The map stays public.
- **Staff** (`http://localhost:5174`): request access, approval by an administrator, first password by email, two-step verification with recovery codes, a list of staff with block, role change and 2FA reset, a warning before the session ends.
- **Behind them:** `identity-service`, `notification-service`, emails through the outbox and RabbitMQ, the audit log, attempt limits.

## Results
- 103 criteria. Code review and acceptance pass (`acceptance.stage1-sign-in.md`).
- All automated suites pass on the final code.

## How to run it
1. `pnpm env:start`
2. In a second terminal: `pnpm staff:create-admin -- --email you@example.test --name "Your Name" --locale uk` and enter a password.
3. Emails arrive at `http://localhost:8025`.

## Worth trying (about 20 minutes)
1. Register, try to sign in before confirming, then get a new email and confirm.
2. Request access as an employee, approve it as the administrator, and set up two-step verification **with a real app on your phone**. No tester could do this.
3. Leave the portal open for 25 minutes with a half-filled decision, and answer the warning.
4. Use both applications at once with the same email address, with several tabs, Back and sign-out.
5. Read the Ukrainian texts and emails: no native reader has checked them.

## Known and accepted unless you object
- Returning to a portal tab that was in the background extends the session, and the warning closes by itself.
- After too many attempts, the message shows only how long to wait, not the hint about confirming the address.
- `/check-email` is headed "Check your email" also when nothing has been sent yet.
- The other open points are in `acceptance.stage1-sign-in.md`, "Open, not blocking".

## Not verified by anyone
A real authenticator app, a real screen reader, Safari and Firefox, real Google sign-in, the CI jobs (nothing is pushed).
