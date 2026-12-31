---
slug: overdue-thresholds
title: Overdue thresholds
roles: [PLATFORM_ADMIN]
see: [statistics]
---

# Overdue thresholds

An overdue threshold says how large a share of overdue complaints is acceptable in a unit. A unit is a department in one district, so every department has a separate threshold in each district.

Thresholds are managed in the admin panel. Choose a city, then select **Overdue thresholds**. Each department shows one row for every district.

## What is compared

The share is counted among the active complaints of the unit: the open ones and those in progress. For example, 3 overdue complaints out of 12 active ones are 25%.

- A share equal to the threshold is not above it.
- At first every unit has a threshold of 20%. A new department and a new district start with it too.
- Complaints without a department have no threshold.

When the share of a unit goes above its threshold, the controllers of the city get an email. Another email about this unit can come only after its share is no longer above the threshold. The statistics page of the staff portal shows the units above their threshold.

## Change a threshold

1. Choose **Change** in the row of the district.
2. Enter the new value. A whole number from 1 to 99.
3. Select **Save**.

The change applies to this unit only. The thresholds of the department in other districts stay as they are. A changed threshold can also cause an email.

## Hidden districts and deleted departments

- A hidden district stays in the list and is marked **Hidden district**. You can change its thresholds, and it keeps them when it returns.
- A deleted department leaves the list. If you add a department with the same name later, it starts with 20%.

## If somebody else has changed the threshold

If another administrator has changed the threshold since you opened the dialog, your change is not saved. You see a message and the current data. Check them and repeat your change if it is still needed.

Every change is recorded in an audit log that cannot be edited.
