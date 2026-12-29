# Acceptance criteria: stage1-human-check (slice 9e-2)

A result counts when the person gave it and, where the test system keeps a trace of the step, the trace agrees. Steps: `tests/human/checklist.md`. Results of 9e-1 (A1, A2, B2, B7, C2) are taken over and not repeated.

**AC-01** (P1) (person) ← NFR-01, AUTH-01, STF-05, CMP-04, D-01

- Given a system made for this, real Safari and the certificate trusted
- When the person does the steps left of parts A and B: a recovery code once and once more (A3, A4); registration with an email (B1); filter by date and unit, take and resolve with a photo (B3); the evidence as a guest (B4); a page of the admin panel (B5); zoom to 200% (B6)
- Then each step has a result, and none is `different` in a way that stops the step or shows something untrue

**AC-02** (P1) (person) ← NFR-01

- Given the same system and real Firefox
- When the person filters the list, takes a complaint and resolves it with a photo (C3), and opens evidence as a guest (C4)
- Then as AC-01

**AC-03** (P1) (person) ← NFR-01, NFR-03, `TESTING.md` 7

- Given VoiceOver, Safari, the pages in Ukrainian and a Ukrainian voice
- When the person does D1 to D4
- Then in each step the names of the fields, the errors, the results and the statuses in words are heard, and the person can go on without looking at the page

**AC-04** (P2) (person) ← CMP-03, PRV-05

- Given a photo made with a turned phone, and an HDR video if the person has one
- When they are sent in a complaint and opened again
- Then they are the right way up, whole and in natural colours, the video plays, and what `files` prints is in the record

**AC-05** (P2) (person) ← NFR-03

- Given the screens passed in AC-01 to AC-03 and the emails in the test mailbox, in Ukrainian
- When the person reads them
- Then every remark is in one list with the text now and a proposal; no text is changed before the person has approved the list

**AC-06** (P1) ← D-08

- Given the findings
- When they are judged
- Then the person decides the severity; what stops a person or gives a wrong result is repaired with a test where one can show it, at most five, and the person repeats only the failed step; the rest is in the backlog; shared packages, sign-in and approved texts are not changed without asking

**AC-NFR-01** (P1) ← NFR-07

- Given the record
- When it is searched and the system is removed
- Then it holds no name, password, key, code, email link, place or photo; every step has `as expected`, `different` or `not done`; what was not done has a reason and a latest date; `remove` ends `REMOVED` and no certificate of the tool is trusted

**Written exception:** a real iPhone (camera, map with fingers, Safari on iOS), agreed by the human on 2026-12-28, latest before the first real resident.
