---
slug: settings
title: Settings of a city
roles: [PLATFORM_ADMIN]
---

# Settings of a city

Seven settings decide how long the work on a complaint may take and how much residents and executors may send. Each city has its own. The page opens once the first map of the city is published. It is closed while the city is disabled.

Settings are managed in the admin panel. Choose a city, then select **Settings**.

## The settings

| Setting | Allowed | At first |
| --- | --- | --- |
| **Resolution deadline**, days | 1 to 365 | 14 |
| **Reopening window**, days | 1 to 90 | 7 |
| **Complaints per resident per day** | 1 to 100 | 10 |
| **Most photos** | 1 to 20 | 5 |
| **Largest photo**, MB | 1 to 50 | 10 |
| **Most videos** | 1 to 5 | 1 |
| **Largest video**, MB | 1 to 256 | 100 |

A day is 24 hours. 1 MB is 1,048,576 bytes. Only whole numbers are possible.

## Change the settings

1. Enter the new numbers.
2. Read all values once more. There is no confirmation.
3. Select **Save**. It saves all settings together.

If one value is wrong, nothing is saved, the valid values included. The page shows what to correct.

## Whom a change affects

| Setting | The new value applies to | It does not change |
| --- | --- | --- |
| Resolution deadline | Complaints submitted or reopened after saving | The deadline and priority of all other complaints, also of transferred ones |
| Reopening window | Complaints closed after saving | The last day for reopening of complaints already closed |
| Complaints per day | The next submission. Complaints already submitted today count | Submitted complaints |
| Number of files | The next submission and the next closing, also with files uploaded earlier | Files of submitted complaints and existing evidence |
| Size of a file | The next upload of residents and executors | Uploads already permitted and files already uploaded |

If you lower the daily limit to what a resident has already submitted today, they can submit again after midnight in the time of the city. If you raise it, they can do so at once.

One exception: complaints that were closed before reopening was introduced have no stored last day. They always follow the present window, also when you shorten it.

## A shorter deadline

After you shorten the deadline, a newer complaint can become a priority before an older one, because the older one keeps its longer deadline.

## File limits and evidence

The limits also apply to the photos and videos with which executors close complaints. An executor who has attached more files than the new number must remove some of them.

A form that was open during the change may still show the old numbers. If it has too many files, it names one to remove when it is sent, and then shows the new numbers.

## Choose the sizes

- A photo limit of a few MB or less refuses many photos of modern phones.
- An upload must finish within 15 minutes. A video of 256 MB needs a connection of about 2.4 Mbit/s without a break.
- Higher video limits make processing slower and need more storage.

## If somebody else has changed the settings

If another administrator has saved the settings since you opened the page, nothing of yours is saved. You see a message and the current values. Check them, and repeat your change if it is still needed.

## A stored value that does not fit

A value that was not set on this page can be outside the allowed range, or not a whole number of days or MB. It stays as it is until you enter a new one for this setting. You can save the other settings.

Every change is recorded in an audit log that cannot be edited.
