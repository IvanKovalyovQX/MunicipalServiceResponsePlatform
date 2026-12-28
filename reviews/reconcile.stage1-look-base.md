# Reconcile: stage1-look-base (slice 10a)

Both analyses: minor questions, feasible as one slice of 11 or 12 criteria.

## Agreed

- Look only: routes, actions, roles and messages stay. REQUIREMENTS.md wins over the proposal.
- `packages/ui` keeps its token names; values change and missing ones are added. New: icon, general badge, card variant of the page.
- Every header link, the language switch and "Sign out" stay and wrap on a phone. No side menus in 10a (10c, 10d).
- The card is for every page used before signing in: sign-in, registration, recovery, two-step, access request.
- No new dependency, no font file, nothing from another site, no change of the map colours or services.
- The large heading is limited to normal pages, so that the 320 px map panel keeps its size.
- The focus frame is never cut off. A story that takes the first `svg` as the priority flag must name the flag.

## Contradiction

- Sign-in page of residents: business recommends a new order and one new text; technical recommends no change, or a separate slice. See D-1.

## Decisions

| ID  | Question                             | Recommended                                                                                                                   | Human answer      |
| --- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| D-1 | Order on the residents' sign-in page | Google, "or by email", email and password, Diia last. One page and one text, so it stays in 10a                               | agreed 2026-12-28 |
| D-2 | Names of the applications            | Full names stay; the map pin is a temporary mark                                                                              | agreed 2026-12-28 |
| D-3 | Darker borders than in the proposal  | Yes, `#6f838a`: 3.97 on white, 3.63 on the page, 3.40 on the tint. The proposed one gives 3.33, 3.04 and 2.85, the limit is 3 | agreed 2026-12-28 |
| D-4 | Appearance snapshots (`TESTING.md`)  | After 10d, in 9f                                                                                                              | agreed 2026-12-28 |

## Defaults, unless the human objects

- Light look only. Select lists become 44 px high in Safari too (W-9).
- Icons in the header: the application mark and the residents' links only.
- "Forgot your password?" stays after the password field.
- An early look at the sign-in page and the shared parts before the rest is built; at the end one before/after page.

## For later slices

- 10b: two tabs, not three (CMP-01); the object window stays a modal window (MAP-04); no category icons exist in the product.
- 10c: only an executor takes a complaint; order and filters follow PRT-01, PRT-02 and SLA-03.
- 10d: a side menu conflicts with the locked criteria of `stage1-help-admin` ("Help" in the header) and with one sentence of the article `panel-first-steps`. The human decides.
- The help pages and the account page belong to no slice after 10a; assign them before 10b.
