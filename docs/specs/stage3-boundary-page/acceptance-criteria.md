# Acceptance criteria: stage3-boundary-page (slice 12c-2a)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; D-n is E-n of the reconciliation. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run.

## Test conditions

**C** is a city with a published map and two shown districts, **West** and **East**. **PL** and **PL2** are two platform admins. "The page" is `/cities/{cityId}/district-boundaries` of the admin panel. "The path" is `/api/v1/admin/cities/{cityId}/boundary-draft`. Page stories answer the path themselves and use a stand-in map that shows what it is given: outlines, their line kind, background addresses, framed and highlighted place. Texts are those of `spec.md` 4.11 in the language of the story.

## Criteria

**AC-01** (P1) ← ADM-02, ADM-11, DOC-04, DOC-05, D-03, D-11
- Given an open city, a disabled city and a city not open yet, each with a map, and a city without a map
- When PL opens the list of cities and then the page
- Then the first three have a link "District boundaries" that opens the page titled with the city's name, and the fourth has none; the address of the fourth says "This city has no published map yet." with a link to its map update; an unknown city ID shows the unknown city page; an executor, controller or portal admin sees "No access"; without a session the sign-in opens and then returns to the page. The page links to the help article "District boundaries", which exists in `uk` and `en` for platform admins only, and the map update article names it.
- Observed by: Storybook; unit.

**AC-02** (P1) ← ADM-02, ADM-11, D-08, D-09
- Given C with (a) no draft, (b) a draft of West saved by PL, (c) the same draft read by PL2
- When the page is opened
- Then it shows (a) "There is no draft.", both published outlines as solid lines, no "Discard draft"; (b) "Draft saved: {time}, by you" in the city's time zone, "Changed districts: West", West's published outline solid and its draft outline dashed at once, "Discard draft"; (c) "by another platform administrator", with no name or account ID. In all three a legend names the line kinds, and a list holds West and East, each with "Show on the map" that frames that district, West marked "changed in the draft" in (b) and (c). No control moves a point, saves or resets a district.
- Observed by: Storybook; unit (layers).

**AC-03** (P2) ← ADM-02, D-03
- Given an open, a disabled and a not open city with maps
- When PL reads the path, and opens the page
- Then every entry of `districts` has a `tilesUrl` of that district's file in the newest release, which can be downloaded; the map is given exactly these addresses as background under the outlines. When they cannot be opened, the page says "Streets and buildings could not be loaded." and the map, outlines, lists and discarding stay.
- Observed by: API; contract; unit; Storybook.

**AC-04** (P1) ← ADM-03, NFR-03, D-08
- Given C with a draft that gives an overlap of 4,000 m² of West and East and a gap of 900 m² that is already on the published map
- When PL opens the page and, by keyboard only, chooses "Show on the map" on the gap and then on the overlap
- Then the list says "Checked: the map with the saved draft." and holds two entries, the larger first: "Overlap", West and East, 4,000 m², without the published mark; and "Gap", its districts, 900 m², "already on the published map"; each choice frames and highlights only that place, announces "Shown on the map: ..." with kind and districts, and keeps focus on the button. Without a draft the list says "Checked: the published map.", and an overlap of the published map has `published: true`.
- Observed by: Storybook; API (the published overlap).

**AC-05** (P1) ← ADM-03, D-08, D-12
- Given answers with (a) `problems.total` 0, (b) no `problems` in state `CURRENT`, (c) `total` 140 with 100 items
- When the page shows them
- Then (a) says "No overlaps or gaps."; (b) says "Overlaps and gaps were not checked." with "Check again", which reads the path again, and never the text of (a); (c) lists 100 entries and says "The 100 largest of 140 are shown.". The server gives `total` as the number of all places found and at most the 100 largest.
- Observed by: Storybook; unit (the server's count and cap).

**AC-06** (P2) ← ADM-11, D-08
- Given C with an out-of-date draft that changes West and a district that is hidden by now
- When PL opens the page
- Then it says "The districts have changed since this draft was saved. It can be viewed and discarded, not saved." and "Overlaps and gaps are not checked for an out-of-date draft.", without "No overlaps or gaps." or "Check again"; the new published outlines and the draft outlines as saved are on the map; the hidden district is named with "no longer on the map"; "Discard draft" works.
- Observed by: Storybook; unit.

**AC-07** (P1) ← ADM-11, D-07
- Given C with a draft saved by PL2, opened by PL
- When PL chooses "Discard draft", then "Cancel", then chooses it again and confirms
- Then the dialog names C, says that another platform administrator saved the draft and when, and that it cannot be undone (for an own draft: "that you saved"); "Cancel" sends nothing; confirming sends one `PUT` with the shown `version`, `base` and `districts: []`; the page then reads again, says "The draft was discarded.", shows "There is no draft.", the published outlines and their overlaps and gaps (not "not checked"), and focus is on the page heading.
- Observed by: Storybook; contract; unit.

**AC-08** (P2) ← ADM-11, D-07
- Given an open discard dialog
- When confirming gets (a) 409 `VERSION_CONFLICT` and the new reading has no draft, (b) the same and the new reading has another draft, (c) 503 or no answer
- Then (a) the dialog closes with "There is no draft any more: it was discarded."; (b) it closes, the new draft is shown with "The draft has changed in the meantime. Nothing was discarded.", and no second `PUT` is sent; (c) the dialog stays with the problem text, the draft line is unchanged, and confirming again sends the request again.
- Observed by: Storybook; unit.

**AC-09** (P2) ← ADM-02, NFR-03, D-02
- Given the page while (a) the path has not answered, (b) it answers 503 or not at all, (c) the map cannot be created, as without WebGL, or its code cannot be loaded
- When PL looks at it
- Then (a) the loading text; (b) the problem text with "Try again", which reads again, and no outlines or lists of an earlier answer; (c) "This browser cannot show the map." in place of the map, with the draft line, both lists without "Show on the map", and a working discard.
- Observed by: Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, D-10
- Given the page with a draft, problems and district names of 60 characters, in `uk` and in `en`
- When it is shown at 360 px and 1280 px, used by keyboard only (discarding included), and checked by axe in every story
- Then there is no horizontal scroll of the page at 360 px, every action is reached and works, overlap, gap and the two line kinds differ by more than colour, there is no axe violation of level A or AA, and every text is in the chosen language.
- Observed by: Storybook; unit (layers).

**AC-NFR-02** (P2) ← NFR-02, D-02
- Given the source of the admin panel
- When it is checked by a test
- Then `@msrp/map` is imported only by a dynamic `import()` or for types, so no other page loads the map code, and no new drawing library is a dependency.
- Observed by: unit.

**AC-NFR-03** (P2) ← D-12, NFR-06
- Given the path of a city
- When (a) `PUT` goes directly to `geo-service`, with a body that is not valid JSON, to the path written with `Boundary-Draft` or with a trailing slash, once without a staff session and once as an executor; and (b) during a save the database answers `53200` or a code of class 54
- Then (a) gets 401 `UNAUTHENTICATED` and 403 `FORBIDDEN`, not 400: the body was not read; (b) gets 503 `SERVICE_UNAVAILABLE`, never 500, and nothing is saved.
- Observed by: unit.
