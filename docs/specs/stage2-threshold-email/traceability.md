# Traceability: stage2-threshold-email (11e-3)

All results are of 2026-12-31. API 1156/1156, unit 24/24 tasks, contract 12/12, lint and type check clean. Integration tests were not run (owner's rule).

| Requirement | AC | Tests | Result |
|---|---|---|---|
| ANL-05, NOT-04, NOT-07, D-03, API-21 | AC-01 | `threshold-emails.spec.ts` (first crossing, again); `threshold-sender.spec.ts` | pass |
| NOT-04, D-01, D-04 | AC-02 | `threshold-emails.spec.ts` (the reads, first crossing) | pass |
| NOT-08, NOT-06, D-07, O-1 | AC-03 | `threshold-email.spec.ts`; `threshold-emails.spec.ts` | pass |
| D-01, NOT-07, NOT-08 | AC-04 | `threshold-sender.spec.ts`; `threshold-clients.spec.ts` | pass |
| NOT-07, D-08, D-12 | AC-05 | `threshold-sender.spec.ts`; `threshold-emails.spec.ts` (hidden district) | pass |
| D-02, D-05, D-11 | AC-06 | `threshold-emails.spec.ts` (a), (b); `threshold-sender.spec.ts`; `threshold-clients.spec.ts` | pass |
| D-01, D-02, ROLE rules of invariant 4 | AC-07 | `gateway-bypass.spec.ts`; `access.spec.ts` of identity and catalog | pass |
| NOT-07, NFR-06, D-09, D-10 | AC-08 | `threshold-emails.spec.ts`; `analytics-thresholds.spec.ts`; `start.spec.ts`; the event and HTTP pacts | pass |
| NOT-07, NFR-07, D-06 | AC-09 | `broker.spec.ts`, `restored-rows.spec.ts` of `tools/backup` | pass |
| D-02, D-09 | AC-10 | `env-file.spec.mjs`; `settings.spec.ts` (catalog); `config.spec.ts` (notification); `log-scan.spec.ts` | pass |
| DOC-03, DOC-05, D-06, D-11 | AC-11 | `help.spec.mjs` | pass |
| invariant 8, ANL-07 | AC-NFR-01 | `threshold-emails.spec.ts`; `threshold-sender.spec.ts`; `log-scan.spec.ts` | pass |

Code review PASS (round 2), security pass accepted (round 1).
