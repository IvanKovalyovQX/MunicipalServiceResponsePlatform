---
slug: new-city
title: Adding a city
roles: [PLATFORM_ADMIN]
see: [staff-management, panel-first-steps, map-update, categories, departments]
---

# Adding a city

## Before you start

You need the names of the city in Ukrainian and English, its time zone, and two things from openstreetmap.org. The first is the boundary of the city: find the city there, open its boundary relation and copy the link, such as openstreetmap.org/relation/421866. The second is the level of its districts: open the boundary of one district and read its admin_level. A city without districts in OpenStreetMap cannot be added yet.

## Add the city

On **Cities** choose **Add city** and fill in the form. The new city is **Not open yet**: residents do not see it. Two cities cannot have the same boundary, and a city cannot be deleted.

## First map

Choose **Map update** beside the city, then **Start update**. Check the report: the name of the boundary in OpenStreetMap, the districts and the numbers of objects. Then choose **Publish map** and tick that you have checked the changes. Publishing does not open the city.

## Correct a mistake

Until the first map is published, **Edit** can change the boundary and the district level. Cancel a waiting report first; an update that was started with a wrong boundary can be cancelled while it runs. After the first map the source is fixed. A city added by mistake stays closed.

## Check the city

About a minute after the first map, the name of the city on **Cities** opens its pages. Check the categories and their departments, the routes (none should be missing), the settings, the rejection reasons and the overdue thresholds. Change what is needed: the changes stay after the opening. Residents see none of it.

## Give staff

A platform administrator can give staff to the city once its first map is published. The city is not in the access request form, so ask new people to send a request for a city that is open; an executor chooses any unit there. On **Access requests** choose this city, the role and the units before you approve. Do it soon: the portal administrator of the city they chose also sees an executor's or a controller's request and can decide it first. For a person who already has access, use **Change role** on **Staff**. The units are ready within about 2 minutes of the first map. Until the city is opened, only a platform administrator can give and change roles there. Give executors to every unit that gets complaints.

## Open the city

Check the city first: it can be opened also with a missing route, without an enabled category or with a unit without executors. On **Cities** choose **Open** beside the city. Under **Readiness of the city** the dialog shows what it found when it opened: **Missing routes**, as on the **Routes** page; **Units without executors**, among the units that routes of enabled categories in shown districts lead to; and **Disabled categories**. If no category is enabled, the dialog says this instead of the numbers. An executor counts while their access is not blocked, also before their first sign-in. A request that waits for a decision does not count. The numbers do not prevent the opening. If something could not be checked, close the dialog and open it again in a minute, or open the city all the same. Then confirm. Residents see the city at once and can send complaints within about a minute.

## After the opening

Staff keep their roles, and a portal administrator of the city can now manage its executors and controllers. The mark "(not open yet)" disappears within 5 minutes. Check that every unit has executors, as described in "First steps in the admin panel".
