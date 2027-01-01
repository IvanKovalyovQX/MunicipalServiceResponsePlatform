---
slug: staff-management
title: Approving requests and managing staff
roles: [PORTAL_ADMIN, PLATFORM_ADMIN]
---

# Approving requests and managing staff

## Who you can manage

| Your role | Whose requests and accounts you manage |
| --- | --- |
| Portal administrator | Executors and controllers of your city |
| Platform administrator | Everyone, in every city |

Nobody can change their own account.

## Decide on a request

1. In the staff portal, open **Access requests** and choose **Review**.
2. Check the role, city and units. You can change them before you approve.
3. Choose **Approve** or **Reject**. You can add a reason for a rejection, and the applicant will see it.

After approval, the applicant gets a link to set a password. It works for 72 hours.

A decision is final. A person whose request was rejected can send a new one. If someone else has already decided, you will see a message and your decision will not be applied.

## Manage a staff member

In the staff portal, open **Staff** and find the person.

| Action | What happens |
| --- | --- |
| **Block** | The person loses access at once, and all their sessions end |
| **Unblock** | The person can sign in again with the same password and app code |
| **Change role** | The new role applies from the person's next action, without a new sign-in |
| **Reset two-step verification** | All their sessions end, and the next sign-in requires a new setup |

Make sure you know who is asking before you reset two-step verification, for example by calling them on a known number. An email alone is not enough.

When you block a person, or take a role, city or unit from them, the complaints they were working on return to the queue. The complaints of a unit that they keep stay with them.

The last active platform administrator cannot be blocked or given another role.

## A city that is not open yet

- Only a platform administrator can give and change roles there: by choosing the city while approving a request, or with **Change role**. The city needs a published map; an executor also needs its units, which are ready within about 2 minutes of the first map.
- A portal administrator of such a city sees its executors and controllers, and can block and unblock them and reset their two-step verification, but cannot change their role or units until the city is opened.
- A person has one city: whoever you move from a working city to a city that is not open yet leaves the present city at once and their complaints in progress return to the queue, so move them shortly before the opening.

## Inactive units

A unit is inactive when its district is no longer shown on the map, its city is disabled or its department has been deleted. It is marked **(inactive)**. If its name is no longer known, it is shown as **Unknown unit**.

- People who already have an inactive unit keep it, also when you save other changes to their role.
- An inactive unit cannot be given to anyone else. If a request names one, choose another unit before you approve it.
- If you remove an inactive unit and save, it cannot be assigned again while it is inactive. A unit of a deleted department stays inactive for good.
- While a city is disabled, no role can be saved in it. You can reject a request, block and unblock staff and reset their two-step verification. A platform administrator can also approve a request for another city that is open, or for one that is not open yet and has a published map.

If you see that the units could not be loaded, refresh the page before you change anything.

Decisions and changes are recorded in an audit log that cannot be edited.
