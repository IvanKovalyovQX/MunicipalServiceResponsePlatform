# Reconciliation: stage1-admin-reasons (slice 8b-2)

Inputs: `ba-business.stage1-admin-reasons.md`, `ba-technical.stage1-admin-reasons.md`. No contradictions. The slice fits (10 to 11 criteria), tier Standard.

## Agreed

- One page for each published city, platform admin only: add, rename, disable, enable. `catalog-service`, two gateway paths, `admin-panel`.
- Already built and only to be proved: a complaint keeps its own copy of the reason, so pages and emails show the old name; the synchronisation never overwrites reasons or brings them back; a form with a reason disabled meanwhile says so and keeps the comment.
- **Main risk:** the event `complaint.rejected.v1` allows only `^[A-Z0-9_]{1,64}$` as the code of a reason. A code made as for added categories (`added-<uuid>`) would be refused by `notification-service`, and no rejection email would be sent. An added reason gets a code that fits, and one criterion rejects with an added reason and finds the email.
- Migration `0004` adds an ID (with a database default, or the synchronisation cannot insert) and a version, and allows the new audit type. It only adds.
- The public list stays `{code, name}`; the admin answer has its own schema.

## Only one analysis

| Point | From | Treatment |
|---|---|---|
| Rename while a rejection form is open | question in business, risk in technical | Q-4 |
| All three tests of `upgrade-rows.spec.ts` run later migrations again and must change | technical | test plan |
| `PROJECT-SPECIFICATION.md`: a check of the reason code in the database is postponed to step 8; a follower of a rejected complaint is described wrongly | business | specification decides about the check; `ba-spec-update` corrects the text |
| Length of an 80-character name in the portal and in emails not looked at | technical | criterion on the texts, testers |

## Decisions (Gate 1)

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | Are the four reasons of LIF-07 only the starting list? | A: yes, all can be renamed and disabled. B: the four are fixed, a city only adds | A | as recommended, 2026-12-26 |
| Q-2 | May the last enabled reason be disabled? | A: no. B: yes, after a warning; then nobody can reject in that city, and the staff portal must explain it | A | as recommended, 2026-12-26 |
| Q-3 | Can a reason be deleted? | A: no, only disabled. B: a disabled one, yes. C: only if never used | A | as recommended, 2026-12-26 |
| Q-4 | A reason is renamed while an executor has the form open: the resident gets the new name, which the executor did not see | A: accept; the page asks to correct wording only. B: refuse and let the executor look again; changes the portal and `complaint-service` | A | as recommended, 2026-12-26 |
| Q-5 | Wording. LIF-07: "Rejection requires a reason from the list of the city and a comment. The list is initially: spam, not a municipal problem, duplicate, insufficient information. A complaint keeps the name that its reason had when it was rejected." ADM-08, added: "Rejection reasons can be added, renamed, disabled and enabled; at least one stays enabled." | yes; other wording | yes | as recommended, 2026-12-26 |

## Defaults (accepted by the human, 2026-12-26)

- Names are required in `uk` and `en`, 2 to 80 characters, unique in the city for each language, disabled ones included.
- A new reason is enabled and stands last. The order cannot be changed. The code is made by the system, permanent and not shown.
- A new name applies to later rejections only. Nobody is notified.
- Disabling asks for a confirmation, enabling does not.
- A change based on old data is refused; saving without a change records nothing; every saved change is in the audit log. Of two admins who disable the last two reasons at the same time only one succeeds.
- The staff of a city that is switched off go on rejecting; its reasons cannot be changed.
- The page and the help say that residents see the name, and that a solved problem is closed with evidence and not rejected.
- One help article in `uk` and `en`.
- LIF-11 (share of rejected complaints) is stage 2.
