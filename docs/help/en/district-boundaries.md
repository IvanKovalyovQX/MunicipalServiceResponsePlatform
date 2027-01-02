---
slug: district-boundaries
title: District boundaries
roles: [PLATFORM_ADMIN]
see: [map-update]
---

# District boundaries

On **Cities** choose **District boundaries** beside a city with a published map, also a disabled city or one that is not open yet.

The page shows the published borders as solid lines and the borders of a draft as dashed lines, over the streets and buildings of the map. Outside the city the map is empty. The edge of the city is the outer edge of its districts.

A draft holds changed borders apart from the map. Residents and staff do not see it. A city has one draft, shared by all platform administrators.

## Changing points

Choose a district, a part of its border and a point: by its number, with **Previous point** and **Next point**, with **Nearest to the middle of the map**, or on the map. Move it with the buttons by 1, 10 or 100 m, type its latitude and longitude, choose **Put it on the map** and click the new place, or drag the chosen point. A point that districts share moves for all of them. A move of more than 1 km asks first. **Undo** takes back one step, as far as the last save.

If you move the edge of the city outwards, no buildings or streets appear there, also after a map update. The page does not tell which street a border follows: check it on the map.

**Add a point after this one** puts a point in the middle of the side to the next point, for every district that shares the side. Move it: until then the border is the same and the point is not saved. **Remove this point** takes it out of every district that has it. A point where borders meet or split cannot be removed, and a border keeps at least three points. **Join to the nearest point of another district** moves the chosen point onto that point, if it is within 100 m, after asking you. After a save they stay one point. Moving a point onto another one is refused: use joining. **Undo** takes back these steps too.

A computer is easier than a phone for long borders.

## Saving

**Save draft** saves all changed borders. A border that crosses or touches itself is refused. Overlaps and gaps do not stop saving; the list shows them after the save.

If someone saved first, choose **Open the saved draft** (your changes are lost) or **Replace it with mine** (theirs are lost). If the published districts have changed, your changes cannot be saved.

## Unsaved changes

They are kept only while this tab stays open, also on other pages of the panel and after a session ends, when you sign in again. Reloading or closing the tab loses them; **Sign out** asks first.

## Overlaps and gaps

An overlap is a place in two districts. A gap is a place in no district that the published map covers, or that districts enclose. Places under 100 m² are not listed, and other cities are not compared. The list checks the saved draft, or the published map when there is no draft. It marks what is already on the published map. A gap can be correct, for example a place inside the city that does not belong to it.

Choose **Show on the map** beside an entry. Of more than 100 entries, 100 are shown: the new ones first, then the largest. "Not checked" does not mean that there are none: choose **Check again**.

## What publishing would change

With a saved draft the page counts the objects that would belong to another district: by district and type, and the first 100 by name. An object goes to the district that holds the larger part of it; one wholly in two districts stays where it is. Open complaints on these objects keep their district and unit. Unsaved changes are not counted, and the numbers do not change by themselves: choose **Count again**.

A draft cannot be published while an object would be in no district, while a district would have no buildings left, or while overlaps and gaps are not checked. Other overlaps and gaps do not prevent it.

After a move, two objects of one district can have the same name until the next map update.

## Publishing

Save the draft, check what would change and choose **Publish draft**. Only what you saw is published: if the draft or the map has changed, nothing happens. If there are new overlaps or gaps, tick that you know. Publishing may take several minutes and you may close the page. It cannot be cancelled or undone. To correct a mistake, change the borders again and publish; the old borders are no longer shown, so note them before you publish. Any platform administrator can publish a draft, also one that another saved. No email is sent, so tell the units yourself.

Complaints already sent keep their district and unit, and past statistics do not change. New complaints follow the new borders; where no unit handles the category in the new district, they arrive in "Unrouted". A changed district keeps its border and name in later map updates, until you let it follow OpenStreetMap again. While a map is updated or published in any city, borders cannot be published.

## Following OpenStreetMap again

A district marked "Edited" keeps its border and name in map updates. To give them back to OpenStreetMap, choose **Follow OpenStreetMap again** under "Districts" and confirm. Nothing changes on the map. Then start a map update of the city: its report names the district and says how many objects will be hidden, and you tick that you have checked this. The district changes when you publish. Until then choose **Keep the edited border** to take it back. Renewals from saved data and imports on the server keep the edited border.

If a district beside it is also edited and does not follow, buildings between them can be hidden and borders can overlap. Ask for both when they were changed together. If OpenStreetMap no longer has the district, it can disappear and its units become inactive, or another district can take its place. If the update fails because the district has no buildings or a name is taken, take the request back or let the other district follow too.

After publishing you cannot go back: to get a border again, change it and publish. The old name does not return. The button is not there while the draft changes the district, while a map is updated or published, for a district without a link to OpenStreetMap, or for a city whose map cannot be updated from the panel. Publishing a draft that changes a waiting district ends the request.

## Discarding a draft

**Discard draft** removes the draft after a confirmation, also one that another administrator saved. It cannot be undone.

## An out-of-date draft

When a district has been added, hidden, renamed or given another border since the draft was saved, the draft can be viewed and discarded, not saved. Overlaps and gaps are then not checked.
