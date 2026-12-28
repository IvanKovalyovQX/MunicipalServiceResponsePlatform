# Reconciliation: stage1-missed-checks (slice 9d)

Date: 2026-12-28. Sources: `ba-business.stage1-missed-checks.md` (B), `ba-technical.stage1-missed-checks.md` (T), and four small experiments with throw-away pages (E). No service or container was started.

## Agreed

- 9 of the 17 browser tests are main journeys; both browsers need no change of the product to be tried.
- Defects in closed steps: blockers and small majors are repaired here, minors go to the backlog. The slice needs a rule for its end.
- WebKit was expected to refuse the session cookies. A `__Host-` cookie is never weakened.
- Skipped and still open: 6b: acceptance on the running screens (AC-43 to AC-54, help steps of AC-56), security (real decisions seen by every role, old links after 10 minutes, cache headers, a second person in the same tab), accessibility (whole keyboard walk, 200% zoom, axe on the running screens). 8b-2: the reasons page end to end, a rejection form open during a rename or a disabling, an email after a rename, a narrow accessibility pass.
- Covered since: log scan and full API run, Escape key (8c-2), going back one version (9b-2), speed of the waiting list (9c). For 9e: a real screen reader and phone.

## Contradictions and experiments

| Topic                              | B                   | T                                                     | Resolution                                                                                                                                                                         |
| ---------------------------------- | ------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language in which stories are used | Ukrainian only      | Mostly English                                        | E: T is right. The runner leaves the page in `en`, so in each of the 43 files only the first story is used in `uk`, the default language; the rest of the 435 with actions in `en` |
| Sign-in in WebKit                  | probably impossible | probably impossible                                   | E: on `http://localhost` WebKit 27.2 keeps no `__Host-` cookie. Over local `https` with a certificate made for the test it does                                                    |
| Tab in WebKit                      | -                   | skips links                                           | E: confirmed; on a page with a link, a button and a field Tab reaches only the field. Keyboard tests need Option+Tab or a setting there                                            |
| WebGL and MP4                      | risk                | risk                                                  | E: WebKit has both                                                                                                                                                                 |
| Firefox                            | installed           | installed, start not proven                           | E: does not start. macOS does not let programs of this terminal create `~/Library/Application Support/Firefox` ("Operation not permitted"). Not worked around                      |
| Size                               | split, passes first | one slice unless WebKit needs `https`; browsers first | Split, because it needs `https`. Passes first: they do not wait for Firefox                                                                                                        |
| Testers for 6b                     | one                 | two                                                   | One, for what remains, plus the security and accessibility passes                                                                                                                  |

B, section 6, Q-1 counts wrongly: 9 has seven closing slices today (9b was split) and gets eight.

## Proposed split

| Slice                       | Result                                                                                                            | Tier                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 9d-1 `stage1-missed-checks` | The checks of 6b and 8b-2 that were never run are done, what they find is repaired or recorded; about 10 criteria | Standard, with a security and an accessibility pass |
| 9d-2 `stage1-browsers`      | Main journeys in Firefox and WebKit over local `https`; all stories used in both languages; about 5 criteria      | Standard                                            |

## Decisions (Gate 1)

| ID  | Question                                           | Options                                                                                                                                                                                                                                                     | Recommended                | Human answer                                  |
| --- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------- |
| M-1 | Split 9d?                                          | 9d-1 then 9d-2; one slice                                                                                                                                                                                                                                   | split                      | as recommended                                |
| M-2 | How much of 6b and 8b-2 is checked?                | only what was never run and not covered since; everything planned then                                                                                                                                                                                      | only what remains          | as recommended                                |
| M-3 | AC-41 of 6b (P1): upgrade of an installation of 6a | recorded exception, because no such installation is in real use; try it now                                                                                                                                                                                 | exception                  | as recommended; nobody uses a 6a installation |
| M-4 | Repairs in closed steps, and the end               | blockers and small majors here (one application or service, no change of contract, migration, permission or approved text), one full round and one recheck; more than five blockers and majors, a returning finding or one still open: ask. Or: record only | repair within these limits | as recommended                                |
| M-5 | Sign-in in WebKit                                  | local `https` for the browser tests only; guest journeys only, the rest in 9e                                                                                                                                                                               | local `https`              | as recommended                                |
| M-6 | Which journeys have to pass in both browsers       | the nine main ones, the other eight recorded; all 17                                                                                                                                                                                                        | nine                       | as recommended                                |
| M-7 | Stories                                            | every story with actions in `uk` and in `en`, in the usual command; leave as is                                                                                                                                                                             | both                       | as recommended                                |
| M-8 | Firefox does not start on this computer            | the human allows it on this computer; Firefox only by a person in 9e                                                                                                                                                                                        | allow, for 9d-2            | as recommended                                |

Defaults: Firefox and WebKit have a command of their own, run before a release and after changes to map, sign-in or dialogs, not in every regression. The nine: five of residents, two of the portal, one of both, one of the admin panel (B, section 3).

Answered by the human on 2026-12-28: "agree with all eight recommendations, nobody uses a 6a installation".
