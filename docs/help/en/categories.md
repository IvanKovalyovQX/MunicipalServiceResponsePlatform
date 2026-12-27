---
slug: categories
title: Managing the categories of complaints
roles: [PLATFORM_ADMIN]
see: [routes, staff-access]
---

# Managing the categories of complaints

Categories are managed in the admin panel, which is a separate application with its own address. Only a platform administrator can use it.

Set up two-step verification in the staff portal first. Then sign in to the panel with the same email, password and code from the app. Choose a city to see its categories.

## Add a category

1. Choose **Add category**.
2. Enter the name and the examples in Ukrainian and in English.
3. Choose the main department and select **Save**.

The new category is enabled at once and stands last in the list. Its routes lead to the main department in every district. You can change them on the **Routes** page.

| Field | Limits |
| --- | --- |
| Name | 2 to 80 characters. No other category of the city may have the same name, also not a disabled one |
| Examples | 2 to 200 characters |

Extra spaces and invisible characters are removed when you save.

## Edit a category

- New texts apply to new complaints and transfers. Older complaints and the emails about them keep the old name. If the meaning changes, add a new category instead.
- After you choose another main department, the routes that led to the old one lead to the new one. Other routes, missing ones too, stay as they are: check the **Routes** page. Existing complaints stay with their unit.

## Disable and enable

A disabled category takes no new complaints and no transfers. Existing complaints are handled as before. Choose **Enable** to use the category again.

If you disable the last enabled category, residents cannot report problems in this city. The panel warns you about that.

## Delete a category

Only a disabled category without complaints can be deleted, and this cannot be undone. The panel refuses when:

- less than 10 seconds have passed since the category was disabled: try again shortly;
- there are complaints in the category: keep it disabled;
- it could not check whether there are complaints: try again later.

## When somebody else changes the same category

If another administrator has changed the category since you opened the page, your change is not saved. You see a message and the current data. Check them and repeat your change if it is still needed.

Every change is recorded in an audit log that cannot be edited.
