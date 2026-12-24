# Reconciliation: stage1-map-objects (2026-12-24)

Inputs: `ba-business.stage1-map-objects.md`, `ba-technical.stage1-map-objects.md`. Both: minor questions, tier critical (new public API, data change). No personal data and no change of permissions.

## Agreed

- Objects have IDs in the database and in the tiles. Clicking, highlighting, the window, `/objects/{id}`, `/objects/search` and the list alternative are missing.
- The window shows type, address or name, and district. History, "My complaints" and "Submit a complaint" come with their features; no empty tabs or inactive button now.
- Within one type, the smaller object wins (MAP-05 covers only different types).
- Each open object has its own link, which survives sign-in (AUTH-05).
- The test city needs overlaps and more addresses; its totals stay.
- Courtyards are promised by MAP-03 and the legend, but not imported.

## Contradiction

| Topic                         | Business       | Technical                                       | Proposal                                                        |
| ----------------------------- | -------------- | ----------------------------------------------- | --------------------------------------------------------------- |
| Addresses for English readers | Ukrainian only | OSM English name, else official transliteration | Technical: NFR-01 requires English, and the data allows it (D3) |

Not a contradiction: for objects without an address, one proposes a list of nearby objects and the other a "near ..." label. They complete each other (D1).

## Only one analyst

- Technical: six of ten Kyiv districts probably open blank on a phone 360 px wide, because the opening zoom is below the first tile level. Calculated, not seen. Confirm in a browser and fix in this step.
- Technical: installed cities keep the old data (`--if-missing`, seed). The release needs a data version and a new import.
- Technical: one failed tile replaces the whole map with an error.
- Business: MAP-08 is only partly built, nothing leads to another city (D7).
- Specification OP-03: the import matches districts by Ukrainian name only, so a renamed district gets a new ID. Handle in this step, because the import changes anyway.

## Decisions

| ID  | Question                                      | Recommended                                                                                         | Answer         |
| --- | --------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------- |
| D1  | Objects without an address (51% in Kyiv)      | "Near ..." label, searchable, and a list of nearby objects in the window. Adds a sentence to MAP-07 | As recommended |
| D2  | Street search (up to 181 segments per street) | One result per street and district, then its segments, told apart by crossing streets               | As recommended |
| D3  | English addresses                             | OSM English name, else official transliteration                                                     | As recommended |
| D4  | Typos                                         | Not tolerated now; no database extension                                                            | As recommended |
| D5  | Old street names (624 in Kyiv)                | Found, the current name is shown                                                                    | As recommended |
| D6  | Courtyards                                    | Exception to MAP-03 until the stage 3 map editor; correct the legend                                | As recommended |
| D7  | Choosing another city (MAP-08)                | Short list, shown only when several cities are published                                            | As recommended |

All seven answered by the human on 2026-12-24: agreed as recommended, including changes to MAP-03 and MAP-07. Their exact wording is approved together with the criteria. The three fixes (phones, renamed districts, new data on existing installations) are in scope.
