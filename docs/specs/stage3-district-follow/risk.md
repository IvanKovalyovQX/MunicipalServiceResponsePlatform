# Risk: stage3-district-follow, slice 12c-4a (2027-01-02)

Basis: `reviews/reconcile.stage3-districts.md` (R-1 to R-6), the "follow" parts of both analyses of 12c-4, the import (matching, kept districts, staging, merge, count, job, publication, renewal, command, Overpass layers, saved data), the map-update and border-publication services and stores, the draft store and the map report. The spec of this slice was not read. Nothing was run; all statements about code come from reading it. `GEO` is `services/geo-service/src`, `IMP` is `GEO/map-import`.

**Lane: critical.** The button writes one column, but that column decides what the next import shows to every resident, and the panel has no way to set it again without changing a border (G-4).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | New admin write by city and district ID, by session cookie (R-3, R-4) |
| `data-integrity` | `district.manually_edited_at` is read by staging, merge, report, draft preview, Overpass query and renewal (`IMP/kept-districts.ts`, `match-districts.ts:35`, `publish.ts:72-96`) |
| `ui` | Button, confirmation with neighbour names (R-2), refusals, result on the boundaries page |
| `public-contract` | New route; the district answer needs an "edited" mark and neighbour facts; gateway list, pacts; audit action |

Not marked: `pii`, `money`; `perf` (one row and one log entry; without the mark the import sends fewer requests); `external-input` (IDs only; OSM data takes the existing path).

## 2. Required specialist passes

All by reading only; no browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth | Platform admin only, CSRF, district belongs to the city of the path, actor from the session, permission matrix and gateway list, dialog closes when the signed-in person changes |
| performance | no | none | Lock waits that end as 503 are part of code review (G-5) |
| accessibility | yes | ui | Dialog with the list of neighbours, focus after the button disappears, result and refusal announced once, 360 px |

## 3. NFR criteria needed

1. The action changes nothing that residents or staff see: districts, names, outlines, objects, release and tiles are equal before and after.
2. One action that takes effect removes one mark and writes exactly one audit entry in the same transaction. A refused or repeated request changes neither.
3. A report made before the action can never be published after it.

## 4. Risks

| # | Severity | Risk and scenario | Lowest layer that can prove it |
|---|---|---|---|
| G-1 | blocker | **Following one of a pair hides houses.** A was enlarged and B shrunk, both marked. A follows, B keeps: the strip is in no district, staged `district_id` is null and `WILL_HIDE` hides its buildings, streets and areas. Following B alone gives an overlap instead. The report shows hidden counts, but warns only above 10 % (`domain/map-report.ts` `isMany`), so a few hundred houses can go with no tick. R-2 ("names neighbours") says "gaps or overlaps", not "addresses disappear". The dialog must say it; the owner should decide whether any hidden object that is caused by a kept neighbour needs its own warning. Neighbours must be found with a small distance tolerance (a gap pair no longer intersects), and from live borders only: the OSM border of a kept district is not stored anywhere | API with the Overpass double: publish a pair change, follow one, update, count hidden objects |
| G-2 | blocker | **A waiting report made with the mark stays publishable.** No release is created, so `stateOf` still answers `READY`, and `IMP/publication.ts` checks only staged rows, release ID and data version. The staged rows hold the kept name and border. The action must, in its own transaction, make the `READY` report of this city `OUT_OF_DATE` (also an "up to date" one, which is now false), touch no other city, and not show it as cancelled by a person | API: prepare, follow, confirm is refused, a new update can start; unit |
| G-3 | major | **"Nothing changes until the next map update" is false for a renewal or terminal import from saved data.** `--panel-cities` and `--if-missing` read marks at run time. After the action they apply the border and name of the *saved, older* download, with no report and no audit entry (ADM-10: no person decided it). The saved download also loses the `kept-<id>` layer, which is no longer asked for, so buildings found only by it are hidden. `checkDistricts` refuses only gone or emptied districts, not renames, moved borders or hidden houses; if OSM had already dropped the district, the city is not renewed and search stays broken (503) until an admin updates. A command city imports its cached download the same way. Decide before build: accept and write it into R-1, the dialog and help, or keep the live border until a reviewed update (needs its own state) | unit (`renewal`, `command` with saved data and an unmarked district); API through the panel-renewal fixture |
| G-4 | major | **No way back.** A draft equal to the published outline is dropped (`sameAsPublished`), so the mark returns only by changing the border and publishing. The edited border and name are lost at the next update; old outlines are only in `boundary_log`, which nothing in the panel shows. The confirmation must say so, and also that OSM's name comes back with the border | Storybook (text); API (equal draft does not mark); read |
| G-5 | major | **Races.** In one transaction: city row, then `lockMapUpdates`, then check jobs (`findRunningJob`, both kinds), then the draft, then write, the order of `confirm`. Any other order deadlocks or lets a draft save, publication or update slip between check and write. A running publication holds the city row, so read the job state without a lock first, as `BoundaryPublications.confirm` does, or the answer is 503 instead of 409. A dead job must not refuse for ever. The command import has no job row: its merge takes the city row, and an action between its staging and its merge must leave the district as it was (by reading it does) | API (update running, publication running, draft holds the district); unit (order, fake store) |
| G-6 | major | **Second admin, stale dialog.** Admin 2 publishes a new border of the same district while admin 1's dialog is open; admin 1 confirms and removes a mark he never saw, and the new work is lost at the next update. The request must name what was seen (mark time or district version) and be refused if it differs. Repeat and double click: one entry, decided by the rows the update changed. Refuse a hidden district, one of another city, and one without OSM ID (R-4) on the server, not only in the page | API (stale value, two parallel requests, 401, 403, CSRF, other city, hidden) |
| G-7 | major | **The next update can fail for the whole city because of the action.** OSM has the district but no buildings: `DISTRICT_EMPTIED`. OSM renamed it to the name of another kept district: `DISTRICT_NAME_TAKEN`, which names the other one. The mark hid both cases until now. The way out is a new publication (first case) or following the other district too. Help and failure text must fit | API with the double; unit |
| G-8 | major | **A district vanishes or changes identity.** No longer kept, it joins overlap matching again: a new OSM district with new ID and name that covers at least half takes its ID, units, routes and complaints. If nothing matches, it is hidden: units inactive, staff keep them, open complaints stay, houses outside other OSM districts are hidden and the city edge shrinks. The existing `DISAPPEARING` warning, tick and open-complaint count must appear for it (it is no longer excluded). The dialog should warn when the last report said "not in OpenStreetMap", and say that it can be old or absent | API (gone, and recreated with another ID); unit (`districtMarks`, matching) |
| G-9 | major | **Audit.** One `geo_audit_log` entry about the city (`entity_type` allows only `CITY`), with district ID, both names, who and the old mark time. Without the district and the removed mark, nobody can later say why a border changed: the map-publication entry holds names and counts only. Same transaction; none for a refusal; no event, no email (R-5) | API (entry equals the change); unit |
| G-10 | minor | **Forgotten action.** Nothing shows that a district waits to follow; the change may arrive months later with another admin's update, marked only `BOUNDARY` or `RENAMED`, with no tick. Say it in the success message and help; the log is the only trace | read; Storybook |
| G-11 | minor | **Drafts of others.** A neighbour's draft stays current after the action, can still be published (a new mismatch), and goes out of date at the next update. Publishing a draft with the followed district marks it again and silently undoes the action. An already out-of-date draft that lists the district: the spec says whether it refuses | API |
| G-12 | minor | **Going back.** An older version reads an unmarked district as intended, and no migration is needed by reading. Following every district does not make a city safe for a version before 12c-3a (`data_release_id`); keep that line of `ROLLBACK.md`. A restored backup brings the mark back without the later log entry | read; restore not run |
| G-13 | minor | **City that cannot be updated from the panel** (no OSM source): the action has no effect until a terminal import, which may use a cache. Offer it only where something can follow, or say so | API |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Refusals, order of locks and checks, out-of-date rule, marks and matching without the mark, renewal and command with saved data |
| API (own city, Overpass double, never a shared one) | Nothing changes at once, audit, roles, races in one direction, the next update's result for pair, gone, renamed and emptied districts |
| contract | New route and fields |
| Storybook | Dialog, neighbour list, warnings, refusals, lost answer, focus and accessibility checks |

**Not provable:** what real OpenStreetMap holds for an edited district and how large the gaps will be; true simultaneity (a test shows one outcome of a race); a renewal of a real deployment at a version upgrade; the real map and browser caches; going back and backup or restore (integration tests are not run). Name these as not run.

## 6. Exploratory charters for the owner's final look

1. Explore following one of two exchanged districts on a copy of a real city, then the update report, to discover hidden addresses that the warnings and tick do not draw attention to.
2. Explore the dialog and help as an admin who wants to "undo my border edit now" to discover wrong expectations about time, the way back, the name and the neighbours.
3. Explore a version upgrade or terminal import between the action and the next update to discover changes on the residents' map that nobody reviewed.
4. Explore two admins with an open boundaries page, a waiting report and a draft to discover messages that stay on screen although they are no longer true.
5. Explore staff queues, statistics and an old complaint link after a followed district disappears or takes another name to discover units and complaints nobody would notice.
