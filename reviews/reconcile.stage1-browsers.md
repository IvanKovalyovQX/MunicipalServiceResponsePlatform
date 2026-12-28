# Reconciliation: stage1-browsers (slice 9d-2)

The analysis (S1) and Gate 1 were done once for the whole of 9d: `reviews/ba-business.stage1-missed-checks.md` (sections 3, 4.2, 5), `reviews/ba-technical.stage1-missed-checks.md` (sections 4.1, 4.2, 4.4, 5 to 7) and `reviews/reconcile.stage1-missed-checks.md`. They are not repeated.

## Goal

The main journeys pass in Firefox and WebKit, and every story with actions is used in both languages. Requirements NFR-01, NFR-02, NFR-03.

## Decisions that hold here

Answered by the human on 2026-12-28 ("agree with all eight recommendations"):

| ID  | Decision                                                                                                                                                                                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M-4 | Repairs in closed steps: blockers and small majors (one application or service, no change of contract, migration, permission or approved text), each with a test that fails without it. Shared packages: ask first. More than five blockers and majors together, a returning finding or one still open after the recheck: ask |
| M-5 | Sign-in in WebKit: local `https`, for the browser tests only. The cookies stay as they are                                                                                                                                                                                                                                    |
| M-6 | Nine main journeys have to pass in both browsers: five of residents, two of the portal, one of both, one of the admin panel (business analysis, section 3). The other eight are run and recorded                                                                                                                              |
| M-7 | Every story with actions runs its actions in `uk` and in `en`, in the usual story command                                                                                                                                                                                                                                     |
| M-8 | The human allows Firefox to start on this computer                                                                                                                                                                                                                                                                            |

Default: Firefox and WebKit have a command of their own, run before a release and after changes to map, sign-in or dialogs, not in every regression.

Changed by the human on 2026-12-28: "skip FF". Firefox is left out of this slice (it still did not start, the folder was not there); a person tries it in 9e. M-6 and M-8 hold for WebKit only.

New, 2026-12-28: after a repair that only affects screens, the service integration tests are not repeated; the complete set runs once at the end ("yep, run the complete set once at the end").

## Measured (experiments of 2026-12-28)

- WebKit 27.2 keeps no `__Host-` cookie on `http://localhost`; over local `https` with a test certificate it does.
- Tab in WebKit skips links and buttons, a setting of Safari on a Mac and not a defect of the product. WebKit has WebGL2 and plays MP4.
- Firefox 1589 does not start: macOS refuses its folder `~/Library/Application Support/Firefox` ("Operation not permitted") to programs of this terminal. Tried again after the approval: the same. The human has to give the permission in macOS; it is not worked around. Everything else can be built without it.
- In each story file only the first story plays in `uk`, all later ones in `en`, because the runner leaves the page in `en` (`packages/ui/.storybook/test-runner.ts`). 45 files, 613 stories.
- `playwright.config.ts` has one project (`chromium`), one worker, and starts the services from `api-tests/services`.

## New questions

None. The specification settles how the certificate is made (no secret and no key in the repository, no new major dependency) and how the applications, API and file storage are reached over `https`; anything that would change the product goes to the human.
