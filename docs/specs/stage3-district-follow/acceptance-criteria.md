# Acceptance criteria: stage3-district-follow (slice 12c-4a)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "O-", "G-" and section numbers refer to `spec.md` and `risk.md`. The departures of `spec.md` 3.1 (with the migration) and the texts of `spec.md` 8, the requirement sentences of 8.1 included, are approved with these criteria. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run. What they cannot prove is in `spec.md` 7.

## What replaces earlier criteria

`stage3-edited-borders` and `stage3-boundary-publish` AC-08: "every later map update keeps an edited district" now has one exception, a district for which following was asked before the update was prepared in the panel.

## Test conditions

**C** is a city with a map source, published from the stand-in server: districts **West** (x 0 to 400 m) and **East** (x 400 to 800 m), both y 0 to 400 m, each with an OSM ID, a unit and a route. West has building W1 (x 100 to 120). East has buildings H1 (x 420 to 440), H3 (x 470 to 510) and H2 (x 590 to 610). A draft with the shared border at x = 500 was published, so both are **edited** and H1 and H3 are in West. The stand-in still has the border at x = 400. **PA** and **PB** are platform admins. **Follow X** and **Withdraw X** are `PUT /admin/cities/{cityId}/districts/{XId}/follow-osm` with `follow` true or false and X's `version` as read. X **waits** from a follow until a withdrawal, a new border of X or the publication that applies it. "Nothing changed" means: districts, marks and requests, objects, city boundary, releases, draft, map update, log and residents' answers are as before.

## Criteria

**AC-01** (P1) ← ADM-02, ADM-04, D-01, D-03
- Given C, and a draft of PB that changes only the outer edge of West
- When PA follows East
- Then the answer is 204. East waits and is still marked as edited, with the next version; its name and outline, the objects, the city boundary, the releases and every resident's answer are as before. The draft's `version`, `base` and state `CURRENT` are as before, and PB can save it. The draft read gives East `edited.followRequestedAt`. No job was started; no download, email or event happened.
- Observed by: API; contract.

**AC-02** (P1) ← ADM-02, ROLE-02
- Given C
- When follow East is called by a guest, a resident, every staff role and PA, through the gateway and directly on `geo-service`; without CSRF; with a missing or extra field, a version that is no integer and an ID that is no UUID; and by PA in a disabled city and in one not open
- Then only PA through the gateway gets 204, also in the disabled and the not-open city, which keep their state; guest and resident 401, other staff roles and missing CSRF 403, direct calls 401, bad requests 400. After each refusal nothing changed.
- Observed by: API (permission matrix, bypass); contract.

**AC-03** (P1) ← ADM-04, D-03, D-04, G-5, G-6, G-13
- Given C, a new state for each case
- When PA follows East: in an unknown city; with an unknown ID, a district of another city or a hidden one; with a version read before PB published a new border of East; when East already waits; when it is not edited; without an OSM ID; in a city without a source; with a saved draft that lists East, `CURRENT` and `OUT_OF_DATE`; with a map update queued in another city; with a publication of C's borders held; with a map job that counts as dead; twice at the same time; and withdraws East when it does not wait
- Then the answers are those of `spec.md` 4.3 (404 for city and district cases; 409 `VERSION_CONFLICT`; 409 `CONFLICT` with `district`, `osmId`, `source`, `draft` or `mapJob`), each within 5 s, and nothing changed. The dead job does not refuse. Of the two at once one gets 204 and one 409 `VERSION_CONFLICT`, with one log entry. A silent import process alone refuses nothing.
- Observed by: API; unit (order of locks and checks).

**AC-04** (P1) ← D-03, G-2
- Given C with a ready map update report, once with changes and once "up to date", and another city with a ready report
- When East is followed; separately, with a report prepared while East waits, East is withdrawn
- Then C's report reads `OUT_OF_DATE`, not cancelled; publishing it gets 409 and no release is made; a new update can be started at once. The other city's report is still ready. After a refused request C's report is still ready.
- Observed by: API; unit.

**AC-05** (P1) ← ADM-04, D-01, D-02, G-1
- Given C with an open complaint on H1, West followed (East keeps x 500 to 800), and the stand-in renaming West to "West new"
- When a map update is prepared, published without and then with the tick; then East is followed and updated the same way
- Then the first preparation makes no request for the buildings inside West's border and one for East's. Its report has the warning `FOLLOWS_OSM` for West and counts 1 hidden building (H1); without the tick nothing is published. With it West is x 0 to 400, named "West new", with its ID, unit and route and no mark; H1 is hidden, not deleted, and its complaint is unchanged; H3 is in East; East is unchanged and edited. After the second update East is x 400 to 800 and H1 is shown again, in East. A report for a waiting district whose OSM border and name equal its own is not "up to date" and publishing it removes the mark.
- Observed by: API (stand-in server); unit.

**AC-06** (P2) ← ADM-04, ADM-11, G-7, G-8
- Given C and a new state for each stand-in case: (a) East is gone from OSM and has no buildings; (b) a third, not edited district South gets East's name in OSM, and East another; (c) the request for the buildings inside East's border gets no answer; (d) East is gone, and a new OSM district of another ID and name covers at least 50% of it; (e) East's OSM district has no building, while the request for East's border gives H2; (f) OSM gives West's name to East's relation and another name to West's
- When an update is prepared before following East, and again after following it
- Then before following (a), (b) and (c) fail with `DISTRICT_EMPTIED`, `DISTRICT_NAME_TAKEN` naming East and `SOURCE_UNAVAILABLE`. After following: (a) the report shows East disappearing with its open-complaint count and publishes only with the tick, after which East is hidden and its unit inactive; (b) it publishes the OSM names; (c) no such request is made and the report is ready; (d) the new district takes East's ID and unit and the report shows it renamed; (e) it ends `DISTRICT_EMPTIED`, and with East withdrawn it succeeds; (f) it fails with `DISTRICT_NAME_TAKEN` naming West, and with West followed too publishes the OSM names.
- Observed by: API (stand-in server); unit.

**AC-07** (P2) ← ADM-04, ADM-10, D-01, G-3
- Given a panel city as C with saved data, East waiting; and a city of the command with an edited district that waits
- When `pnpm map:import --panel-cities` runs after `MAP_DATA_VERSION` rises; and `pnpm map:import <city> --publish`, with `--refresh`, and with `--if-missing` on an outdated map
- Then each keeps the edited border and name, asks for the buildings inside it when it downloads, leaves the district waiting and writes no log entry.
- Observed by: API (command); unit (renewal and command).

**AC-08** (P2) ← ADM-02, ADM-04, G-4, G-11
- Given C with East waiting, a new state for each case
- When (a) PA withdraws East and a map update is published; (b) PB publishes a draft that moves East's border; (c) PB publishes a draft that changes only the outer edge of West; (d) an update is cancelled, and another fails
- Then (a) the answer is 204 and East keeps its edited border and name; (b) East no longer waits and the next update keeps PB's border; (c) and (d) East still waits.
- Observed by: API; unit.

**AC-09** (P2) ← ADM-02, D-02, D-04, G-1, G-8
- Given C, a third edited district North more than 100 m from East, then a gap of 50 m published between West and East, and a stored report that says OSM no longer has East, with a known data date
- When the draft is read
- Then East has `edited` with its `version`, `canFollow: true`, `neighbourIds` of West only and `osmGone` with that date; a waiting neighbour is not listed; `canFollow` is false without an OSM ID or a city source; a district that is not edited has no `edited`.
- Observed by: API; contract; unit.

**AC-10** (P2) ← ADM-10, D-05, G-9, invariants 7 and 8
- Given C
- When East is followed, withdrawn, followed again, once refused, and an update that applies it is published; then an update or delete of an entry is tried
- Then there are exactly three request entries (requested, withdrawn, requested) with PA, C, time, East's ID and name and the old and new mark and request times, and one `MAP_PUBLISHED` entry that names East and its removed mark time in `followedDistricts`. None holds an outline, account name, email or complaint; update and delete are refused.
- Observed by: API; unit.

**AC-11** (P2) ← ADM-02, D-02, D-03, D-04, G-1, G-4, G-10
- Given the page with each state of `spec.md` 4.2, a dialog with an edited neighbour, a "gone" date and a waiting report and one with none, a publication dialog for a draft that lists a waiting district, and a map report with `FOLLOWS_OSM`
- When PA opens the dialog, cancels, confirms, withdraws; and when the answer is 204, 409, 503, another refusal, none in 30 s, comes after the page was left, or another person has signed in meanwhile
- Then texts, optional sentences and buttons are exactly those of `spec.md` 4.2, 4.7 and 8.2; cancel sends nothing; each action sends one request with the version seen; each end reads the draft and state again; nothing is sent twice; unsaved changes of other districts are kept; a left page's result is said once to its owner, and nothing is sent or said in another person's session.
- Observed by: Storybook; unit.

**AC-NFR-01** (P2) ← NFR (WCAG 2.2 AA), DOC-05, i18n
- Given the page, dialogs and report warning of AC-11 in `uk` and `en` at 360 px, without a map too
- When they are used by keyboard only
- Then there is no axe A or AA violation and no sideways scrolling; each button's name holds the district; the dialog takes the focus and gives it back, and when a button goes the focus is on the page heading, never on the body; each result is announced once; the texts of `spec.md` 8.2 and the help of 8.3 are there in both languages.
- Observed by: Storybook; unit (translation keys, help articles).
