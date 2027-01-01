---
slug: panel-first-steps
title: First steps in the admin panel
roles: [PLATFORM_ADMIN]
see: [staff-management, new-city, map-update, categories, departments, routes, settings, rejection-reasons, overdue-thresholds, staff-access]
---

# First steps in the admin panel

The admin panel is a separate application with its own address. Only a platform administrator can use it. In the panel you set up the cities. Access requests and staff are managed in the staff portal.

## Before you sign in

You need the account of a platform administrator with two-step verification set up. Set it up in the staff portal: the panel cannot do that. If it is not set up yet, the panel shows **Two-step verification is needed** after your password, with a link to the portal.

## Sign in

1. Open the panel and enter your **Email** and **Password**, the same as in the staff portal. Choose **Sign in**.
2. Enter the **Code from the app** and choose **Sign in**. Without your phone, choose **Use a recovery code**.

If you forgot your password, choose **Forgot your password?**. It opens the staff portal, where you set a new one.

## Choose a city

After sign-in you see **Cities**, both enabled and disabled. The name of an enabled city opens its pages. They are linked to each other:

- **Categories**: what residents can report;
- **Departments**: who does the work in the city;
- **Routes**: which unit gets the complaints of a category in a district;
- **Settings**: deadlines, the daily limit of complaints and the limits of files;
- **Rejection reasons**: what can be chosen when a complaint is rejected;
- **Overdue thresholds**: how large a share of overdue complaints a unit may have.

To return to the list of cities, choose **All cities**. Each of these pages has a link to its help article, which opens in a new tab. The name of a city that is not open yet opens these pages once its first map is published.

## Cities

**Add city** adds a new city, which is **Not open yet** until you choose **Open** after its first map: see "Adding a city".

Each city has these buttons:

- **Edit**: its names, its time zone and its default language;
- **Disable**: the city closes for residents after you confirm;
- **Map update**: update the map of a city with fresh OpenStreetMap data;
- **Enable**: the city is open again, and its pages open within about a minute.

Names in Ukrainian and English are required, 2 to 80 characters, and not used by another city. A changed time zone counts the statistics of all periods again; deadlines of complaints do not move.

The default language of a city is Ukrainian or English. The residents' site opens the pages of the city in it for a person who has not chosen a language in this browser. A person's own choice always wins, and both languages stay available. Emails and the staff applications do not use the default language of a city.

A disabled city disappears from the map and takes no new complaints, and its open complaints still have to be finished. Deadlines and emails to authors go on, and access requests can only be rejected or approved for another city. The pages of a disabled city are closed in the panel. The map update stays open for it.

Every change is recorded in an audit log that cannot be edited.

## Set up a city in this order

This way new complaints go straight to units that have executors. A new city is different: once its first map is published, its pages work and staff can be given to it before it is opened, so follow these steps before you open it. Until then only a platform administrator can give roles there, see "Adding a city".

1. In the panel, check **Departments** and add those that are missing. Each has a unit in every district.
2. In the staff portal, open **Staff** and choose **Change role** to give executors the units of every department that gets complaints, not only of new ones. Or ask the portal administrator of the city to do it.
3. In the panel, check **Categories**: choose the main department of each.
4. Open **Routes** and check that nothing is marked **Missing route**.
5. Check **Settings** and **Rejection reasons**.

## Language and help

Change the language with the buttons at the top of the page. **Help** at the top opens all help articles for your role.

## Save your work and sign out

What you type in a form takes effect only after you choose **Save**. The panel does not keep what you have typed but not saved: it is lost when you leave the page or when the session ends, without a question. This also happens when you choose **Help** at the top of the page. To read help while you fill in a form, use the link to the article on that page.

The session ends after 30 minutes without activity, and always 12 hours after you signed in. Typing in a form does not count as activity. Five minutes before the end, a message appears.

When you have finished, choose **Sign out**, above all on a shared computer.
