---
slug: routes
title: Managing where complaints go
roles: [PLATFORM_ADMIN]
---

# Managing where complaints go

A route says which unit gets the new complaints of one category in one district. It always leads to a unit of the same district. New categories and new districts get their routes by themselves, to the main department of the category.

Routes are managed in the admin panel. Choose a city, then select **Routes**. Each category shows its main department and one row for every district.

## Read the list

| Mark | Meaning |
| --- | --- |
| **Missing route** | The district is shown to residents, but there is no unit, or the unit is no longer active. New complaints go to **Unrouted** |
| **Hidden district** | Residents cannot report problems there now. Its route works again when the district returns, so it never counts as missing |
| **Not the main department** | The unit belongs to another department than the main one of the category |

**Missing routes** above the list counts the missing routes of enabled categories. Select **Show only missing routes** to see just these rows. Missing routes of disabled categories are listed there too, but not counted.

## Change a route

1. Choose **Change** in the row of the district.
2. Choose the unit. Only units of this district are offered.
3. Select **Save**.

The change applies to new complaints and transfers. Complaints already submitted stay with their unit, also when residents reopen them.

**Check first that the unit has executors.** The panel does not know this: look it up in the staff portal. Nobody can take complaints in a unit without executors, and such a route is not marked as missing. If you correct the route later, complaints already sent to that unit do not follow it. A portal administrator moves them: changes the category or district, then changes it back.

## Remove a route

Choose **Change**, then **No unit**, and save. The panel warns you first. Without a route:

- new complaints of this category in this district go to **Unrouted**. Executors do not see them there. A portal administrator sends them on; controllers of the city and platform administrators can only view them;
- transfers to this category and district are refused;
- the resolution deadline of these complaints runs all the same.

A removed route does not come back by itself. Set it again on this page.

## Set a missing route

Choose **Change**, choose a unit and save. Complaints that already wait in **Unrouted** stay there until a portal administrator sends them on in the staff portal.

## When the main department of a category changes

Only the routes that led to the old main department move, to the unit of the new one. All other routes, missing ones too, stay as they are. A route does not remember that it was set by hand: if it leads to the main department, it moves with it.

## When somebody else changes the same route

If another administrator has changed the route since you opened the dialog, your change is not saved. You see a message and the current data. Check them and repeat your change if it is still needed.

Every change is recorded in an audit log that cannot be edited.
