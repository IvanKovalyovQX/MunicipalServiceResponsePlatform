# Your final check: objects on the map and search (Stage 1, step 2)

## What was built
- **Click:** a building, street section, park, square or stop on a district map is highlighted, and a window shows its name, type, district and what is nearby. From far away, the first click zooms in.
- **Link:** every object has its own address to share. A guest can sign in from the window and is back at the same object.
- **Search:** by address, street, name or former street name, in Ukrainian and English, with any letter case and apostrophe.
- **Without a mouse:** search, nearby objects and street sections work by keyboard.
- **Several cities:** a list of cities appears when more than one is published.
- **Phones:** the five Kyiv districts that were blank on a phone now show.

## How to run it
`pnpm env:start`, then open `http://localhost:5173`. Your local Kyiv map is already updated.

## Worth trying (about 15 minutes)
1. On a real phone or a narrow window: search for your own address, close the window, look around, tap a neighbouring building.
2. Search as you would normally write: with mistakes in apostrophes, "вул", an old street name, English letters.
3. Copy the link of an object into another browser. Sign in from its window.
4. Open a long street ("вулиця Хрещатик") and choose its sections.
5. Read the Ukrainian texts of the window and of objects without an address: no native reader has checked them.

## Decided by the human on 2026-12-24: accepted, both as recommended
1. The language can be changed only when the object window is closed (AC-NFR-06). Recommended: accept.
2. Two browser tests more than the approved plan, for phones and small screens. Recommended: accept.

## Known and accepted unless you object
See "Open, not blocking" in `acceptance.stage1-map-objects.md`. The one people will notice first: a search that includes the city name or a flat number finds nothing.

## Not verified by anyone
A real phone, a real screen reader, Safari and Firefox, the CI jobs (nothing is pushed).
