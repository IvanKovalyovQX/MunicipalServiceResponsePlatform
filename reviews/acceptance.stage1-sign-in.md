# Acceptance: stage1-sign-in (2026-12-24)

**Result: accepted in round 2,** and by the human on 2026-12-24.

## Round 2: Change 1

Changed: residents confirm the email before they can sign in, and the portal warns before a session ends (`docs/specs/stage1-sign-in/change-1.md`).

| Pass | Verdict | Report |
|---|---|---|
| Tester A (new, black box) | ACCEPTED: 19 of 19 criteria pass (6 changed or new, 13 neighbours) | `test-a.change-1.stage1-sign-in.md` |
| Accessibility | ACCEPTED: F2 and F4 fixed; no real screen reader | `nfr-accessibility.stage1-sign-in.md`, round 3 |
| Sign-in timing (script of the orchestrator) | Wrong password, unconfirmed account and unknown address: same answer, median 17.6 ms each, 48 attempts of each | none |

Tester B, security and performance were not repeated. The backend reviewer checked that an unconfirmed account cannot be told from a wrong password.

After both testers finished or while they ran, three small things changed: the page keeps asking when the browser clock was set back and the server does not answer; the text of the link "Get a new confirmation email"; the note about the kept decision became part of the warning's description. The orchestrator repeated the browser check of AC-88 and AC-89 and the full gate on this final build: all pass.

Remarks, not defects: the "too many attempts" message on sign-in does not repeat the hint about confirmation; `/check-email` is headed "Check your email" before anything is sent; Escape on the warning extends the session; returning to a portal tab that was in the background also extends it; five right-password attempts on an unconfirmed account also block its confirmation link for up to 15 minutes from the same address.

# Round 1

**Result of round 1: not accepted.** Every criterion that was checked passes except AC-NFR-05, which fails until the session warning (F2) exists, and the human changed two rules (`docs/specs/stage1-sign-in/change-1.md`). A second round follows after that change is approved and built.

## Verdicts

| Pass | Verdict | Report |
|---|---|---|
| Tester A, criteria | ACCEPTED: 83 pass, 0 fail, 18 not run | `test-a.stage1-sign-in.md` |
| Tester B, workflows | ACCEPTED, no defects, 5 usability remarks | `test-b.stage1-sign-in.md` |
| Security | ACCEPTED, 2 low findings, 1 note | `nfr-security.stage1-sign-in.md` |
| Performance | ACCEPTED, 1 low finding, 1 note | `nfr-performance.stage1-sign-in.md` |
| Accessibility | REJECTED: F2 open (F1 and F4 fixed) | `nfr-accessibility.stage1-sign-in.md` |

Tester A ran as a general agent with the same rules, because the browser tools named in its definition are not installed. Its black-box rule was an instruction, not enforced by the hook.

## Criteria that needed special conditions

The orchestrator checked these with scripts, not an independent tester. Copies "e" and "f" ran the build with the fix for F1.

| Criterion | Result |
|---|---|
| AC-22, AC-66, AC-68: installation without an administrator and without Google | PASS |
| AC-69, AC-86: works again after the real 15 minutes | PASS |
| AC-74, AC-83: email stub stopped for 2 minutes | PASS. The inbox forgets its content when it restarts, so "no email" means none since the restart |
| AC-75: RabbitMQ stopped for 2 minutes | PASS |
| AC-87: notification database unavailable for 2 minutes | PASS |
| AC-NFR-09: forced server error, logs searched | PASS |
| AC-NFR-10: `identity-service` stopped | PASS |
| AC-NFR-11: Redis, RabbitMQ and email stopped in turn | PASS |
| AC-NFR-13: messages, dead letters, outbox, Redis and logs searched | PASS |
| AC-NFR-14 | PASS, see the performance report |
| AC-82: default limit of 30 per address | Covered by the integration test only |
| AC-NFR-12: upgrade of an old installation | PASS: existing `.env` values unchanged, 38 variables added, map data the same, registration email received, no generated value shared by two installations |

## Defects found and fixed

| ID | Found by | Fix | Checked by |
|---|---|---|---|
| F1: a field error is not announced when the focus is already in the field | Accessibility | Live region in `packages/ui/src/app/form.tsx` | Accessibility, round 2; a story |
| F4: unit names overlap with large text on a phone (caused by the text size change made with F1) | Accessibility, round 2 | `grid-auto-rows` in `form.module.css` | The tester's script, run by the orchestrator; a story that fails without the fix |
| SEC-1, part: missing `nosniff` and `Referrer-Policy` | Security | `services/api-gateway/src/app.ts` | Unit test |

## Open, not blocking

- Accessibility F3: short status messages may not be read out. Needs a real screen reader.
- Security: CSP and HSTS belong to web hosting, which does not exist yet; 7 moderate advisories in Storybook tooling; services listen on all interfaces of the machine.
- Performance: account deletion searches the whole Redis database: 52 ms with 200,000 extra keys, an estimated failure at about 4 million.
- Tester B: a signed-in employee who opens `/sign-in` sees an empty form; a blocked employee gets no hint what to do; the message about an outdated action also mentions platform administrators; a used reset link is refused only on submit.
- The API and browser tests cannot start while `pnpm dev` runs, because Vite allows one server per application.

## Not verified by anyone

A real authenticator app, a real screen reader, Safari and Firefox, real Google sign-in, a native reader of the Ukrainian texts, the CI jobs.
