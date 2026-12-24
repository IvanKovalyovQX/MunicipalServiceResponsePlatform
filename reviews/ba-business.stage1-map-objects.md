# Business analysis: stage1-map-objects

**Verdict: MINOR QUESTIONS (not GO yet).** Four decisions (section 6) are needed before acceptance criteria are written. Everything else has a proposed default (section 7), to be confirmed when the criteria are approved.

**Tier: critical**, by the letter of the pipeline rules: the step adds public endpoints ("public contract"), and the rules say to take the higher tier when unsure. The real risk is lower: the change is additive, read-only, and touches no sign-in or personal data. If the human lowers it to standard, keep the performance and accessibility passes. It is not fast: it spans the web app, map package, contracts, gateway and `geo-service`.

## 1. Inputs reviewed

- `docs/app-core/`: REQUIREMENTS, README and app.md in full; ARCHITECTURE sections 3-8 and 11-13; TESTING sections 4-9.
- `docs/PROJECT-SPECIFICATION.md` was not used, as instructed (it is being written). The baseline is REQUIREMENTS.md and the code.
- Code: `apps/citizen-web/src` (map pages, panels, routes, return path, header), `packages/map/src`, `packages/ui/src/dialog.tsx`, map texts in `packages/i18n`, `services/geo-service` (schema, queries), the gateway's geo routes, `tools/osm-import/src`, `tests/api/src/map.spec.ts`.
- Data: read-only queries on the local `geo` database, which holds the imported Kyiv map and Test City. "Kyiv" figures below come from there.
- From step 1: its pipeline log, and the scope and "as built" parts of its spec.

**Not inspected:** the running interface (the web app did not answer on port 5173, so behaviour is read from code), tile contents, Pact files, load times, `reviews/ba-technical.stage1-map-objects.md`. No tests were run.

## 2. Requirement quality and implementation status

| ID | Quality | Status | Note |
|---|---|---|---|
| MAP-03 | Clear, except "courtyards" | Partly | All three types are drawn (`style.ts`), none is clickable (`district-map.tsx`). Courtyards are not imported (C2) |
| MAP-04 | Ambiguous | Not implemented | No rule for the window's content now (section 4), for objects without an address (G1), or for when the highlight ends (default 3) |
| MAP-05 | Clear between types, silent within a type | Partly | The drawing order is right and tested. Selection does not exist (G5) |
| MAP-06 | Ambiguous | Not implemented | "The object" assumes one match. A street has many segments, and addresses repeat (G2, G3). No matching rules (G4) |
| MAP-07 | Conflicts with NFR-03 | Partly | The district list works (`panels.tsx`). Search is missing, and search by address cannot reach half of the objects (C1) |
| MAP-08 | Clear | **Partly, not complete** | Return to the city map works. There is no way to choose another city (C3) |
| MAP-01, 02, 09 | Clear | Implemented | Must not regress |
| AUTH-05 | Clear, still not fully testable | Partly | Sign-in returns to the same path and query (`return-path.ts`). This step must put the object in the address (default 4) |
| NFR-01 | Clear for interface text | Partly | Addresses exist only in Ukrainian (default 7) |
| NFR-02, NFR-03 | Clear | Partly | Must cover search, results and the window |
| NFR-04 | Clear | Not measured for search | Applies to both object endpoints |
| NFR-05 | Not measurable as written | Not verified | "Interactive" and "4G" are undefined. Step 1 excluded it, so it belongs here (default 10) |

## 3. Gaps

- **G1. Objects without an address (high).** In Kyiv, 59,924 of 102,406 buildings (59%), 4,560 of 23,248 street segments and 3,545 of 6,948 areas have no address or name: 51% of all objects. They are not only sheds: 19,710 of those buildings are 200 m² or larger. No requirement says what the window calls them or how an executor will later find them. See D1 and default 1.
- **G2. A street is not one object (high).** The 18,688 named segments share 2,555 names; the largest street has 181. All segments of a street carry the same text, so a result list would show identical rows. 237 names also occur in more than one district. See D2.
- **G3. Repeated building addresses (medium).** 1,426 Kyiv addresses belong to several buildings (3,125 in total, up to 13 for one address), and 344 of them span districts. "The right district" then has no single answer. See default 6.
- **G4. No search matching rules (medium).** Without them no search criterion is testable. Real data shows why they matter:
  - names come in both orders ("вулиця Щусєва", "Кудрявська вулиця");
  - numbers look like `7-В`, `43/2`, and sometimes have no hyphen;
  - three apostrophe characters are in use.

  See default 5.
- **G5. Overlaps within one type (medium).** MAP-05 does not cover a playground in a park or a stop in a square (326 such pairs in Kyiv), or a building outline inside another (118). See default 2.
- **G6. Missing states (medium).** Nothing covers: no results, search failure, an unknown or hidden object in a link, or a map that cannot load. See defaults 8 and 9.
- **G7. Test data is too simple (medium).** Test City has no repeated address, no unnamed street or area, no overlap within a type, and no apostrophe or letter in a number. `map.spec.ts` asserts its totals (20, 10, 3), so the cases need separate test data. TESTING section 4 has no scenario for objects or search.

## 4. Conflicts

- **C1. MAP-07 against NFR-03 (high).** MAP-07 defines the alternative as a district list plus search by address. That leaves 51% of Kyiv objects unreachable without a pointer, while WCAG 2.2 AA (2.1.1 Keyboard) requires the same function by keyboard. Both cannot be met literally. See D1.
- **C2. MAP-03 against the imported data (medium).** MAP-03, ARCHITECTURE section 6 and the map legend promise courtyards. The import takes only parks, gardens, playgrounds, squares, and bus and tram stops (`features.ts`, `overpass.ts`). See D3.
- **C3. MAP-08 is not complete (medium).** The task lists it as built. `/` always redirects to the default city (`pages.tsx`), and neither the panel nor the header links to another city. See D4.
- **C4. CMP-01 against the step order (low, resolved by the border below).** CMP-01 defines the window through tabs and a button that depend on later steps.

### Where the border lies

| In this step | Later step |
|---|---|
| Object window: type, address or name, district, close; loading, error and not-found states | "Object history" and "My complaints" tabs, "Submit a complaint" (CMP-01, HIS-01 to HIS-05) |
| The object has its own address in the browser, and sign-in from the header returns to it | AUTH-05 through "Submit a complaint"; returning to the district after submission (CMP-08) |
| `GET /objects/{id}`, `GET /objects/search`: public object data only | `/objects/{id}/complaints`, categories, media, similar complaints (CMP-02 to CMP-07) |
| Read-only use of imported objects | Editing, splitting, hiding, boundaries (ADM-02 to ADM-05, stage 3); object on the portal card (PRT-03) |

No empty tabs and no disabled button now. "No complaints yet" would be a statement the system cannot support. From the TESTING list of window states, "empty history", "both complaint groups" and "guest" move to the later step.

## 5. Task against the documents and the code

- **New:** selection, highlight, window, search and both object endpoints. ARCHITECTURE section 8 already plans the endpoints; the gateway and contracts do not have them.
- **Reusable:** `Dialog` (focus and Escape handling), `LinkList`, `StateMessage`, the hover pattern in `city-map.tsx`, the layer order, stable object IDs. No duplicate feature was found.
- **Drift:**

| Topic | Which side is right |
|---|---|
| Another city (MAP-08) | The requirement; the code is incomplete |
| Courtyards | Open, D3 |
| `address` in ARCHITECTURE section 5 is not marked optional, and for areas it holds a name | The code; correct the document |

- **Definition of done:** help articles cover only the portal and admin panel, so none is needed. New endpoints still need permission matrix entries (public).

## 6. Decisions needed

**D1. How do people who do not use the map reach objects without an address?** (G1, C1)
- **A. Recommended.** The window of any found object offers a list of nearby objects, including unnamed ones, described by type and nearest address. Meets NFR-03 for objects near an addressed one; how near needs a limit in the spec. Consequence: MAP-07 gains one sentence, and the step grows by one list.
- B. Selection at the map centre by keyboard. Reaches everything, but a blind user cannot tell where the centre is.
- C. Address search only, as MAP-07 says. Smallest, but half of the objects stay unreachable and NFR-03 needs a recorded exception.

**D2. What does a search for a street return?** (G2)
- **A. Recommended.** One result per street and district. Choosing it opens the district, shows the whole street, and offers its segments as a list with distinguishing text, such as nearby house numbers. Consequence: one more action before the object window. The distinguishing text does not exist in the data and must be derived.
- B. Every segment is a separate result. Follows MAP-06 literally, but gives up to 181 rows.
- C. Search finds only buildings and areas. Simplest, but streets, where potholes are, become unreachable without the map.

**D3. What happens to courtyards?** (C2)
- **A. Recommended.** Record an exception to MAP-03: no courtyards until the stage 3 map editor, and remove the word from the legend. Residents choose the nearest building.
- B. Extend the import now. A reliable source of courtyard outlines was not found in the current import, so this needs research and a new Kyiv import.
- C. Leave as is. The legend keeps promising something the map does not have.

**D4. Is choosing another city completed in this step?** (C3)
- **A. Recommended.** Yes: a short list of cities, shown only if more than one is published. Small, closes MAP-08, and makes clear which city is searched.
- B. Postpone to stage 3, when a second city appears, and record MAP-08 as partial.

## 7. Proposed defaults

1. **Unnamed objects** are clickable. The title is the type plus "no address", with the nearest known address if there is one.
2. **Overlap within a type:** the smaller object wins.
3. **Highlight** is not colour alone and stays after the window closes, until another object is chosen or the district is left. A click on empty space does nothing. On a 360 px screen the object is visible once the window is closed.
4. **Address in the browser:** each open object has its own link, which works after a refresh, sharing and sign-in. Back closes the window. The object must be in the path or query, because the return path drops the part after `#`.
5. **Matching:** ignores case, word order, apostrophe type, the hyphen in a number, and common short forms (вул., просп.). It works on part of a street name, starts from 3 characters, and does not correct typing errors. It searches names of parks and stops too.
6. **Results:** current city only, from both the city and district pages, 10 at a time with a way to see more. Each row shows type, address and district. Repeated addresses are all listed and numbered. Exact house numbers come first.
7. **Language:** addresses are shown and searched in Ukrainian in both interface languages, and the English hint says so. English names are not imported, so supporting them needs a new import.
8. **States:** separate texts for no results and for failure with a retry. The number of results is announced. Search and the window work even if the map does not load.
9. **Hidden objects** are absent from the map and search; a link to one says it is no longer on the map. Whether its history stays public is for the history step.
10. **NFR-05 check:** "interactive" means a click on a visible object selects it. The spec names one fixed 4G profile and the largest Kyiv district.
11. **Search text** is not written to logs: it may be someone's home address.
12. **Focus:** goes to the window's title, and on closing returns to where the user was. If that place is gone, it goes to the search field.

## 8. Lower-priority notes

- 1,304 street segments cross a district boundary but appear only in the district they belong to, so a boundary road may look cut off.
- Overview zooms may drop small objects (`tiles.ts`). After a search the map must zoom in enough to show the object.
- Some stops have generic names ("Поліклініка" 24 times, "Школа" 19), so the district and type in each row matter.
- Former street names are not searchable. This may matter to Kyiv residents, but no requirement covers it.
- The import requests no separate address points. Whether they would reduce the 59% was not checked.

## 9. Readiness

**MINOR QUESTIONS.** After D1 to D4 are answered, the step is ready for the specification. No answer requires changing stage 0 data, except D3 option B.
