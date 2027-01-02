---
slug: map-update
title: Updating the map of a city
roles: [PLATFORM_ADMIN]
see: [new-city, district-boundaries]
---

# Updating the map of a city

On **Cities** choose **Map update** beside a city. Choose **Start update**. Fresh OpenStreetMap data is downloaded and compared with the map; residents see the map unchanged. One update runs at a time on the whole platform; it can take up to an hour and you may close the page.

## The report

The report counts added, changed, hidden and returned objects, lists the districts and shows the quality of the data. A hidden object is not deleted: complaints about it keep their history. The page also counts the open complaints on objects that will be hidden and in districts that disappear.

## Districts with edited borders

A district whose borders were edited keeps its border and name in every map update and after a new version. The report names these districts and says when OpenStreetMap no longer has one, or has another name or border for it. Other districts still follow OpenStreetMap, so gaps and overlaps can appear beside an edited border: objects in a gap are hidden, and the report counts them but does not name the gap. Check **District boundaries** after publishing. If OpenStreetMap replaces such a district with one of a new name, both appear. An update fails if OpenStreetMap gives the name of such a district to another one, or if the district would have no buildings left. To let a district follow OpenStreetMap again, use **District boundaries**; the next report then names it.

## Publishing

Choose **Publish map**. If a district disappears, or more than 10% of the buildings, street sections or other areas of the city or of a district would be hidden, tick that you have checked the changes. Once confirmed, publishing cannot be cancelled, and it cannot be undone in the panel. Residents see the old map until it has finished, then the new one; a page that is already open can show the old map for up to 5 minutes. While it runs, changes of this city are not saved. While district borders are published in any city, an update cannot be started or published. Publishing the borders of a city puts its waiting report out of date.

## After publishing

Give people to the units of new districts in the staff portal. A complaint sent from a new district in the first minute can arrive in "Unrouted". Units of a district that disappeared become inactive; their staff finish the open complaints. A disabled city stays disabled, and its new districts get units after it is enabled. Old map files are kept. In a city that is not open yet, new districts get units and routes within about a minute, and a platform administrator can give people to these units before the opening. If the publication adds, hides, renames or redraws a district, a draft of district boundaries goes out of date: it can then only be viewed and discarded.

## After a new version of the application

A new version can need newer map data. Search in a city then does not work until its map is renewed. Whoever runs the server renews the cities from the data saved at their last publication: nothing is downloaded, and a city stays open, not open or disabled. If that data is missing or not enough, this page says that search does not work: choose **Start update**, then **Publish map**, also when nothing has changed.

For a city added in the panel whose map was published before this data was kept, publish one update. If the report finds no changes, there is nothing to publish yet: do it after the new version.

## Cancel, expiry and failure

**Cancel update** discards the result; it is possible until you confirm. A report expires after 7 days and is out of date when the map data has changed. After a failure the map stays as it was; start again. A mistake in the data is corrected in OpenStreetMap and published by a new update.

A city without a known source cannot be updated from the panel.
