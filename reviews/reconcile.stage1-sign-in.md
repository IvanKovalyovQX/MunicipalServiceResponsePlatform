# Reconciliation: stage1-sign-in

Both analysts: MINOR QUESTIONS, tier critical. No requirement has to change.

## Agreed
- Staff need a UI in this step, units have no owner yet, and nobody is named for blocking staff or resetting 2FA.
- Staff set their password through a one-time link; NOT-06 covers notices, and one-time links never create a session.
- A verified Google sign-in discards an unconfirmed password account for the same email. An unverified Google email is refused.
- Unconfirmed residents can sign in but cannot submit complaints. Responses never reveal whether an email exists.
- Sessions: residents 30 days, staff 12 hours or 30 minutes idle. Links: confirmation 24 h, recovery 1 h.
- Partly testable only, to be recorded as deferred: AUTH-02 and AUTH-05 (submission), STF-06 and PRV-07 (complaints), complaint rows of the role table.

## Contradictions
| Topic | Business | Technical | Resolution |
|---|---|---|---|
| Screen for blocking staff and resetting 2FA | API only | In the portal | Part of decision D1 |
| Roles per staff member | One role | Several, permissions add up | One role, several units (ROLE-03). No requirement needs more |
| Failed sign-ins before a delay | 10 per account in 15 min | 5 per account and IP, 20 per IP | 5 per account and IP, 20 per IP, configurable; no permanent lock |

## Found by one analyst
| Finding | By | Assessment |
|---|---|---|
| A failed query logs its parameters, including emails and password hashes | Technical | Real, in committed code; harmless until identity data exists. Fix first |
| The gateway supports GET only and turns 501 into 502 | Technical | Real. Rewrite with existing map tests unchanged |
| Existing `.env` and volumes do not get new variables and databases | Technical | Real |
| Rejected applicants have no staff account for the decision email | Both | Event carries the request ID |
| `.claude/CLAUDE.md` describes another layout | Both | False positive: already corrected on 2026-12-24 |

## Decisions
| ID | Question | Recommended | Human answer |
|---|---|---|---|
| D1 | Staff screens in this step | Small service-portal, including blocking and 2FA reset | As recommended |
| D2 | Units before the catalog exists | Five departments in every district, permanent IDs | As recommended |
| D3 | How staff get a password | One-time link in the approval email | As recommended, valid 72 h |
| D4 | Who blocks staff, changes roles, resets 2FA | Whoever can approve that role | As recommended; nobody acts on themselves |

Answered by the product owner on 2026-12-24 (Gate 1).
