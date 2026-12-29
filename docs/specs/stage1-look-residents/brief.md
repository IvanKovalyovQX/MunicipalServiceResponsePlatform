# Brief: stage1-look-residents (slice 10b)

New look of the residents' application (`apps/citizen-web` and the parts of `packages/ui` it uses). 10a gave it new parts in the old layout; this slice gives it the new layout. The human asked for a look on the level of leading product companies and agreed to the direction of `docs/specs/stage1-look-base/proposal.html` (screens: map, "My complaints" page, sign-in, phone map and phone form).

## Asked for

1. **Map page:** search and list panel that belong to the map (floating on a computer), on a phone a panel from below, so that the map and the way to an object are both in sight.
2. **Object window:** heading, kind and district, main action, tabs, complaints as cards.
3. **Complaint form:** choice of category as large rows, description, photos and video, sending.
4. **Complaint pages:** "My complaints", one own complaint ("what was done" first for a resolved one, then what was reported, then the course), the public complaint page, a followed complaint, reopening.
5. **A shorter header on a phone** (decision of the human, 2026-12-29). Today: name, "My complaints", "Account" and the language take four lines, 201 px, in Ukrainian at 360 px.
6. Help and account pages belong to no slice yet: say where they should go.
7. Remarks left from 10a: T-B-1, N-2, N-3, N-4, CR-2, CR-3 and CR-6 in `reviews/backlog.stage1-look-base.md`.

## Fixed by the requirements, also where the proposal shows something else

- Two tabs, "Object history" and "My complaints" (CMP-01), not three. "Nearby" stays reachable in the window (MAP-07).
- The object window stays a modal window (MAP-04). The first screen is the city with districts (MAP-01).
- Categories are written by the admin and have no icon; no length of a video is shown.
- Colours, sizes, buttons, fields and statuses of 10a stay. No behaviour, route, permission, API or data changes unless the human decides it. Map drawing and its colours are to be kept unless there is a reason to ask.

## Limits

At most 12 criteria for one slice, with NFR. If all of it does not fit, say how to cut it into slices that can be accepted one by one.
