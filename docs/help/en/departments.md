---
slug: departments
title: Managing the departments of a city
roles: [PLATFORM_ADMIN]
see: [categories, routes]
---

# Managing the departments of a city

A department handles the complaints that routes send to its units. Usually these are the categories that have it as their main department. It has one unit in every district, and executors belong to units.

Departments are managed in the admin panel. Choose a city, then select **Departments**. Each department shows the categories that use it.

## Add a department

1. Choose **Add department**.
2. Enter the name in Ukrainian and in English: 2 to 80 characters, and no other department of the city may have the same name.
3. Select **Save**.

The new department stands last in the list. It gets a unit in every district at once, also in a district that is hidden at the moment. A district that is added later gets a unit within 2 minutes.

**The new units have no executors yet**, so no executor sees their complaints or can take them. The portal administrator and the controllers of the city, and platform administrators, see them. So go on in this order:

1. In the staff portal, give the units to executors, or ask the portal administrator of the city to do it. Staff can also request access to the units themselves.
2. Then choose the department for a category on the **Categories** page. From then on it gets the new complaints of this category where the route led to the old main department. You can also send single districts to it on the **Routes** page.

In a city that is not open yet, staff can be given only after the opening. There, choose the department for a category first and give the units to executors right after the opening.

Extra spaces and invisible characters are removed when you save.

## Rename a department

The new name appears everywhere, also on old complaints and in their history. For a different service, add a new department instead.

## Delete a department

This cannot be undone. The panel refuses while:

- a category has the department as its main department, also a disabled one: first choose another main department for it on the **Categories** page;
- a route still leads to a unit of the department, also of a hidden district or a disabled category: first change or remove it on the **Routes** page.

After the deletion the units are inactive:

- their staff keep them and finish their complaints, also complaints that residents reopen;
- the units get no new staff and no new complaints;
- old complaints keep the name of the unit, marked **(inactive)**.

**Before you delete, look for complaints in units without executors.** Nobody can be assigned to such a unit any more, so nobody can take its complaints. A portal administrator can only reject them, or move them by changing the category or district. Assign executors first, or move these complaints.

If you add the department again, it is a new one: you have to assign its staff again.

## Move open complaints to another department

When a category gets another main department, its open complaints stay with their old unit. To move one, a portal administrator or an executor of the unit transfers it to another category or district, and it is then transferred back. It goes to the unit that the route names now.

## When somebody else changes the same department

If another administrator has changed the department since you opened the page, your change is not saved. You see a message and the current data. Check them and repeat your change if it is still needed.

Every change is recorded in an audit log that cannot be edited.
