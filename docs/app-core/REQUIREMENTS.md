# MSRP Requirements

Every requirement has an ID that tests, tasks and pull requests refer to. A mark such as `(A5)` points to an assumption in the [README](README.md#assumptions).

## 1. Terms

| Term | Meaning |
|---|---|
| Object | A building, street segment or other area that can receive a complaint |
| Category | The type of problem chosen by the resident |
| Department | The service that handles problems in certain categories |
| Unit | A department in a specific district, for example "Electrical, Podilskyi district" |
| Evidence | A photo or video of the fixed problem |
| Active complaint | A complaint in status `OPEN` or `IN_PROGRESS` |
| Overdue complaint | An active complaint whose resolution deadline has passed |

## 2. Roles

| Action | Guest | Resident | Executor | Controller | Portal admin | Platform admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| View the map and public history (A8) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Submit a complaint | | ✓ | | | | |
| View "My complaints" | | ✓ | | | | |
| Reopen own complaint | | ✓ | | | | |
| View complaints in the portal | | | Own unit | City | City | All cities |
| Take and close | | | Own unit | | | |
| Transfer and reject | | | Own unit | | City | |
| Return a complaint in progress to the queue | | | Own complaint | | City | |
| Moderate | | | | | City | |
| View and export statistics | | | | City | City | All cities |
| Approve executors and controllers | | | | | City | All cities |
| Approve admins | | | | | | ✓ |
| Change the map, categories and settings | | | | | | ✓ |

- **ROLE-01.** "Viewer-controller" is one role: it sees everything in its city but cannot change complaints.
- **ROLE-02.** The server checks permissions. Hiding a button in the interface is not enough.
- **ROLE-03.** An executor can be assigned to several units.
- **ROLE-04.** Resident and staff accounts are separate. To submit a complaint, a staff member signs in as a resident.
- **ROLE-05.** A complaint in progress is transferred or rejected only by its assignee or a portal admin of its city. A waiting one can be transferred or rejected by any executor of its unit.

## 3. Resident application

### 3.1. Authentication

- **AUTH-01.** Sign-in with Google, or with email and password.
- **AUTH-02.** For password registration, the email address is confirmed by a message. Sign-in with a password, and therefore submitting complaints, is not possible before confirmation.
- **AUTH-03.** Password recovery uses a one-time link. The system responds identically whether or not the email exists.
- **AUTH-04.** The Diia button shows a "Coming soon" message. The code is isolated behind a provider interface.
- **AUTH-05.** If a guest clicks "Submit a complaint", they return to the same object after signing in.
- **AUTH-06.** Google sign-in is linked to an existing account only if the email is confirmed on both sides.

### 3.2. Map

- **MAP-01.** The first screen shows the city divided into districts, without building or street detail.
- **MAP-02.** Clicking a district opens its detailed map.
- **MAP-03.** The district map has three types of clickable objects: buildings, street segments and other areas (such as parks and transport stops). Courtyards become objects with the map editor of stage 3.
- **MAP-04.** Clicking an object highlights it and opens a modal window.
- **MAP-05.** When objects overlap, the priority is building, other area, street segment.
- **MAP-06.** Address search opens the right district and highlights the object.
- **MAP-07.** Keyboard and screen reader users have an alternative to the map: a list of districts, object search by address, and a list of nearby objects in the object window. An object without its own address or name is labelled and found by the nearest address.
- **MAP-08.** From a district map, the user can return to the city map or choose another city.
- **MAP-09.** The map credits OpenStreetMap contributors.

### 3.3. Submitting a complaint

- **CMP-01.** The modal window has two tabs, "Object history" and "My complaints", and a "Submit a complaint" button.
- **CMP-02.** Required fields: category, description (10–2000 characters) and at least one photo or video. A file still being processed is accepted; one still uploading or failed is not. If files fail later, the complaint stays valid and its author sees this.
- **CMP-03.** Limits, initially: up to 5 photos of 10 MB each and 1 video of up to 100 MB (1 MB = 1,048,576 bytes). Counts and sizes are settings; the formats are fixed. Photos: JPEG, PNG, WebP, HEIC. Video: MP4, MOV, WebM. A video lasts at most 5 minutes and is at most 4K; a photo has at most 100 megapixels. These are fixed rules.
- **CMP-04.** An error in one file does not erase the text or the other files.
- **CMP-05.** If the object has active complaints in the same category, the form shows them and offers an "I have the same problem" button.
- **CMP-06.** "I have the same problem" subscribes the resident to emails about that complaint. No new complaint is created, and pressing it again changes nothing. The resident can unsubscribe. The button is not offered for the resident's own complaint.
- **CMP-07.** After submission, the user sees: "Your complaint has been submitted. We will email you about the outcome."
- **CMP-08.** After closing the message, the resident returns to the map of the district where the complaint was submitted.
- **CMP-09.** Resubmitting the same form because of a double click or network failure does not create a second complaint.
- **CMP-10.** A resident can submit a limited number of complaints per calendar day in each city, initially 10; the day follows the city's time zone. The limit is configurable in the admin panel. Every accepted complaint counts, also one rejected later.
- **CMP-11.** The form shows the file limits of the city. A resident can see and remove their own files that are not attached to a complaint; an executor can do the same.

### 3.4. History

- **HIS-01.** Any visitor can view the history of any object.
- **HIS-02.** Resolved complaints (`CLOSED`) come first, followed by unresolved ones (`OPEN`, `IN_PROGRESS`).
- **HIS-03.** Resolved complaints are sorted by closing date and unresolved ones by submission date, newest first.
- **HIS-04.** Resolved complaints show their evidence, except files hidden by the portal admin.
- **HIS-05.** The "My complaints" tab in the object window shows only the resident's complaints about that object.
- **HIS-06.** A separate "My complaints" page shows the resident's complaints about all objects, including rejected ones with the reason.
- **HIS-07.** Rejected complaints are not visible in the public history or on the public complaint page, also when they were resolved before. A signed-in subscriber sees the status, category, dates and the reason from the list, but not the comment, text, files or evidence.

### 3.5. Privacy and moderation

- **PRV-01.** The author of a complaint is never shown publicly. The public API does not return their data.
- **PRV-02.** Before moderation, only the category, status and date are public. The text and the resident's files are hidden (A7). Evidence follows PRV-06.
- **PRV-03.** The author and the unit's staff see the full complaint immediately. Controllers and portal admins of its city, and platform admins, can read it in full too. Moderation does not delay the work.
- **PRV-04.** The portal admin decides for the text and for each of the resident's files whether the public sees it. A decision is possible once no file is being processed, can be changed later unless the complaint is rejected, and is logged each time. The text cannot be edited. The author and staff always see everything, and the author sees what is hidden from the public. The public page says what is not shown, never why.
- **PRV-05.** Metadata, including geolocation, is removed from all files. The original is deleted after processing. Videos are stored without sound.
- **PRV-06.** The executor's evidence is published immediately. The portal admin can hide a file from the public, with a comment for staff, and show it again. The complaint stays closed, and the public page says that evidence is not shown. The author and staff can still see it.
- **PRV-07.** A resident can delete their account. Their complaints remain, with text and files, but are no longer linked to them. Their subscriptions are deleted. The log never contains the author's identity.

## 4. Complaint lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: submitted
    OPEN --> IN_PROGRESS: taken
    IN_PROGRESS --> OPEN: released to queue
    OPEN --> OPEN: transferred
    IN_PROGRESS --> OPEN: transferred
    IN_PROGRESS --> CLOSED: evidence attached
    OPEN --> REJECTED: reason given
    IN_PROGRESS --> REJECTED: reason given
    CLOSED --> OPEN: reopened within 7 days
    REJECTED --> [*]
    CLOSED --> [*]
```

Any transition not shown in the diagram is forbidden.

- **LIF-01.** A new complaint gets status `OPEN` and a unit based on category and district.
- **LIF-02.** If no route is configured, the complaint is not lost: it goes to the portal admin's "Unrouted" queue.
- **LIF-03.** The executor clicks "Take": the status becomes `IN_PROGRESS`, and the executor becomes the assignee.
- **LIF-04.** If two executors take a complaint at the same time, only one gets it. The other sees a clear message.
- **LIF-05.** A complaint can be closed only from `IN_PROGRESS`, only by the assignee and only with at least one processed evidence file. A comment is optional. File limits are the same as in CMP-03.
- **LIF-06.** No role and no API can close a complaint without evidence.
- **LIF-07.** Rejection requires a reason from the list of the city and a comment. The list is initially: spam, not a municipal problem, duplicate, insufficient information. A complaint keeps the name that its reason had when it was rejected.
- **LIF-08.** A transfer requires a new category or district and a comment. A portal admin can also send an unrouted complaint on without changing either; the department is looked up again. A complaint cannot be moved into a disabled category, or to a place that has no active department. The resolution deadline is not reset.
- **LIF-09.** The author can reopen a closed complaint by giving a reason, within the reopening window after closing, initially 7 days (7 × 24 hours) (A6). The end is fixed at closing and shown to the author; a later change of the setting does not move it. The complaint returns to the queue of the same unit without an assignee, also if that unit is inactive or its category is disabled. The number of reopenings is not limited. The reason is seen by the author and staff. Evidence of earlier closings stays public on the complaint page unless it is hidden or the complaint is rejected.
- **LIF-10.** Every action is recorded in the complaint log: who, when and what changed. Entries cannot be changed or deleted.
- **LIF-11.** The controller sees the share of rejected complaints, so that rejection does not become a way around the evidence requirement.

## 5. Deadline and priority

- **SLA-01.** The resolution deadline is initially 14 days (14 × 24 hours) after submission.
- **SLA-02.** An active complaint past its deadline becomes a priority within 15 minutes.
- **SLA-03.** Priority complaints are at the top of the queue and are marked with text and an icon, not colour alone.
- **SLA-04.** Reopening restarts the deadline and removes the priority.
- **SLA-05.** The deadline is configurable in the admin panel. Changes apply only to new and reopened complaints.

## 6. Notifications

| ID | Event | Recipient |
|---|---|---|
| **NOT-01** | Complaint received | Author |
| **NOT-02** | Complaint closed, with a link to the evidence | Author and subscribers |
| **NOT-03** | Complaint rejected, with the reason | Author and subscribers |
| **NOT-04** | Overdue threshold exceeded | Controllers of the city |
| **NOT-05** | Decision on an access request | Staff member |

- **NOT-06.** The link in an email about a complaint leads to the complaint page: the author's own page for the author, the public page for a subscriber. No link signs anybody in or contains personal data. One-time links that confirm an address or set a password are allowed.
- **NOT-07.** An email failure does not prevent a complaint from being closed. Sending is retried, and duplicate emails are not sent. There are two exceptions. After a restore from a backup (NFR-07), an email that was waiting in the backup and is at most 24 hours old is sent, although it may have been sent before the loss; an older one is not sent. After a restore, or after the statistics database was made new, an email about a unit above its overdue threshold (NOT-04) can be sent once more, if the restored data do not show that it was reported.
- **NOT-08.** Emails are sent in the language chosen by the user.

## 7. Municipal service portal

### 7.1. Staff access

- **STF-01.** A staff member fills in a form: name, work email, city, requested role and unit.
- **STF-02.** There is no access until the request is approved.
- **STF-03.** The approver assigns the role, city and units, and can change what was requested.
- **STF-04.** Sign-in uses email and password with mandatory 2FA through an authenticator app.
- **STF-05.** At first sign-in, the staff member sets up 2FA and receives one-time recovery codes.
- **STF-06.** When a staff member is blocked, all their sessions end. Their complaints in progress return to the queue when they are blocked, or lose the executor role, the city or the unit of the complaint. A portal admin of the city can also return any complaint in progress, with a comment.
- **STF-07.** SSO is added in stage 3. Roles are still assigned in MSRP.
- **STF-08.** The first platform admin is created by an installation command, not through the form.

### 7.2. Working with complaints

- **PRT-01.** The queue can be filtered by status, category, district, date and priority.
- **PRT-02.** Default order: priority complaints, then the oldest.
- **PRT-03.** The complaint card contains the object on the map, description, media, deadline, log and number of subscribers.
- **PRT-04.** Residents see status changes without any manual synchronisation.

### 7.3. Initial categories

| Category | Department | Examples |
|---|---|---|
| Public amenities | Public amenities | Broken fence, litter, trees |
| Plumbing problems | Plumbing service | No hot water, leak |
| Electrical problems | Electrical service | Broken street light, no light in the stairwell |
| Road surfacing | Road service | Pothole, problem on the roadway |
| Repair works | Repair service | Broken elevator, damaged facade (A9) |

The form shows examples under each category name to help residents choose correctly.

## 8. Analytics

- **ANL-01.** Statistics are available by city, district and department, also for a disabled city to its staff and the platform admin.
- **ANL-02.** Periods: calendar month, quarter and year, with a comparison to the previous calendar period of the same kind. An unfinished period is compared with the same number of days at the start of the previous one.
- **ANL-03.** Period boundaries use the city's present time zone, also for past periods.
- **ANL-04.** The overdue threshold is set in the admin panel for each unit, that is, a department in a district. It is a whole percentage from 1 to 99, initially 20% (A10).
- **ANL-05.** The overdue share of a unit is its overdue complaints among its active ones. If it is above the unit's threshold, the statistics page shows an alert and an email is sent; a share equal to the threshold is not above it. Another email about the unit can be sent only after its share was no longer above the threshold, with the exceptions of NOT-07.
- **ANL-06.** Any report can be exported to XLSX, CSV and PDF with the current filters.
- **ANL-07.** Exports contain no resident data.
- **ANL-08.** Dashboard data is at most 5 minutes behind. The update time is shown.

| Metric | Calculation |
|---|---|
| Submitted | Complaints submitted in the period |
| Closed | Closures in the period. A repeated closure counts separately |
| Rejected, % | Rejected ÷ (closed + rejected) in the period |
| Average resolution time | Average from submission or reopening to closure |
| Closed on time, % | Closed before the deadline ÷ all closed in the period |
| Reopened, % | Closed in the period and later reopened ÷ closed in the period |
| Overdue, % | Overdue ÷ all active at the current moment |

If the denominator is zero, a dash is shown instead of 0%.

## 9. Admin panel

- **ADM-01.** Add, edit and disable cities: name, time zone, default language (`uk` or `en`), boundaries. The panel lists every city, also disabled ones. A name is required in `uk` and `en`, is 2 to 80 characters long and is not used by another city in the same language. The time zone is a region name such as `Europe/Kyiv`. The default language is `uk` or `en`; a present or imported city has `uk`, and both languages stay available whatever it is. A changed time zone applies to everything new and to the statistics of all periods, which are counted again; a complaint already submitted keeps its zone for dates and emails, and its deadlines do not move.

  A platform admin adds a city with its names, time zone, default language and map source: the boundary of the city on openstreetmap.org and the level of its districts. A new city is not open yet: residents do not see it, and the panel shows it apart from a disabled city. Two cities cannot have the same boundary. The import command too does not give a city its first map when another city has its boundary. The source can be changed until the first map of the city is published, while no update of its map runs and no report waits; then it is fixed. A city cannot be deleted. The first map always needs the extra confirmation. A city can be enabled only with a published map, and opening it for the first time needs a confirmation. The confirmation shows how many routes are missing, how many of the units that routes of enabled categories in shown districts lead to have no executor, and how many categories are disabled; when no category is enabled, it says this instead. These numbers never prevent the opening, also when they cannot be read. A city without districts in OpenStreetMap cannot be added yet. Once its first map is published, a platform admin can manage its categories, departments, routes, settings, rejection reasons and overdue thresholds before it is opened; before that these pages are closed. Residents see nothing of them until the city is opened, and of the other services only the one that manages staff reads its units. Opening keeps what was changed. Once its first map is published, a platform admin can also put staff into it, by approving an access request with that city or by changing a role; an executor gets units of it. Until the city is opened, only a platform admin gives or changes roles there, and the access request form neither offers nor accepts it: it answers as for an unknown city. Staff of such a city can sign in; they see no complaints, and the staff portal marks the city as not open yet.

  A disabled city has no map and no public pages and accepts no new complaints. Authors still see their complaints. Staff finish the open ones and cannot transfer them; the staff portal shows the city's name marked as disabled and keeps its time zone and filters. Deadlines, overdue alerts and emails to authors go on. No role can be requested or saved there; a pending request can only be rejected or approved for another city. Its settings in the panel are closed, except the update of its map, which does not enable it. Enabling it brings back everything. The last enabled city can be disabled. When no city is open, residents are told so.

  A platform admin can update the map of a city from OpenStreetMap in the panel. The update runs in the background and ends with a report of the objects that would be added, changed, hidden and returned, and of the districts. Nothing changes for residents until a platform admin confirms the report. Then exactly the reported data is published, all at once, or nothing changes; this cannot be undone in the panel. A report in which a district disappears, or more than 10% of the buildings, street sections or other areas of the city or of one district would be hidden, needs an extra confirmation. One update runs at a time. A report expires after 7 days. A city without a known source cannot be updated from the panel, and a present city does not get a source there. A new version of the application keeps using the data published last, also for a city added in the panel. When it needs newer map data, the map is made again from the saved copy of that data, without a report, so objects can change; the state of the city, its catalog and its staff stay, and search in the city does not work until then. If the saved copy is missing or is not enough, nothing is downloaded, the map stays, and search does not work until a platform admin updates the map; while the map is older than the version needs, a report without changes can be published too. The map update page of such a city says that search does not work.
- **ADM-02.** Edit districts and boundaries on an interactive map. The boundary of a city is the outer edge of its districts: it is changed by changing them and is not edited by itself. An object that lies in two districts belongs to the one with the larger share of it; one that lies wholly in both stays where it is.
- **ADM-03.** The system does not save self-intersecting boundaries, and it shows overlaps and gaps between districts. Any other shape that is not a proper area is refused too, and nothing is repaired. An overlap is a place in two districts. A gap is a place in no district that the published map covers, or that districts enclose. Places under 100 m² are not shown, those already on the published map are marked, and neither overlaps nor gaps prevent saving.
- **ADM-04.** New boundaries apply to new complaints. Existing complaints keep their district, so statistics for past periods stay stable. A unit of a district that disappears becomes inactive: its staff keep it and finish its complaints; it gets no new staff and no new complaints. A district whose borders an admin has edited keeps its border and name in later map updates, also when OpenStreetMap changes, renames or drops it. The report of a map update names these districts and says what OpenStreetMap has differently. A platform admin can ask that such a district follows OpenStreetMap again, unless it has no OpenStreetMap ID, its city has no map source, a map is being updated or published, or a draft changes the district. This changes nothing on the map, and the admin can take the request back. The next map update from the admin panel treats the district as one that was never edited; its report names it, and publishing needs the extra confirmation. Until then, and in every other import and a map made again from saved data, it keeps its border and name. Publishing a new border of the district ends the request. Publishing a draft moves each object to the district that the new borders give it, and marks the changed districts as edited. A complaint that was already sent keeps its district and unit; a new one gets the district that its object has when it is sent.
- **ADM-05.** Edit objects: split, merge, rename, hide. Complaint history is preserved.
- **ADM-06.** Add, edit and delete categories, departments and routes. Each category has a main department. A new district gets a unit of every department and a route from each category to the unit of its main department. A new department gets a unit in every district. A department can be deleted when no category and no route uses it. Its units become inactive: their staff keep them and finish their complaints; they get no new staff and no new complaints. A route leads to a unit in the same district. When a category gets another main department, only the routes to the old one change. Complaints without a route go to the "Unrouted" queue.
- **ADM-07.** A category that has complaints can only be disabled. New complaints cannot use it, and old ones are preserved.
- **ADM-08.** Portal settings, set for each city: resolution deadline, reopening window, overdue thresholds of the city's units, file and complaint limits, rejection reasons, email templates. The resolution deadline is 1 to 365 days and the reopening window 1 to 90 days, in whole days. A resident can be allowed 1 to 100 complaints a day. A complaint, and the evidence of a closing, can be allowed 1 to 20 photos and 1 to 5 videos; a photo can be allowed 1 to 50 MB and a video 1 to 256 MB, in whole MB. The overdue threshold is set as in ANL-04 (stage 2). Rejection reasons can be added, renamed, disabled and enabled; at least one stays enabled.
- **ADM-09.** Manage all staff and roles.
- **ADM-10.** All changes are recorded in an audit log with the old and new values. A publication of a map is one entry, with the date of the data, the numbers of objects and the names of the districts before and after, not the values of each object. Adding a city, changing its map source and opening it are one entry each, with the source. A map made again for a new version from its saved data has no entry: no person decided it. Saving or discarding a draft of boundaries has no entry: nothing that residents or staff see changes. Publishing it is one entry, with the changed districts, their old and new outlines and the numbers of objects that changed district. Asking that an edited district follows OpenStreetMap again, and taking that back, are one entry each, with the district. The entry of the map publication that applies it names the district and the time when it had been marked as edited.
- **ADM-11.** Boundary edits are first saved as a draft. Before publishing, the admin sees which objects will change district. A city with a published map has one draft, shared by the platform admins, with the changed outlines of its shown districts. It does not expire. When a shown district has since been added, hidden, renamed or given another outline, the draft can be read and discarded but not saved. The preview also shows what prevents publishing: an object that would be in no district, a district that would be left without buildings, and overlaps and gaps that have not been checked. Other overlaps and gaps do not prevent it; new ones are listed and are confirmed before publishing. Only the draft and the map that the admin saw are published, all at once or not at all. Publishing is also refused while another map job runs. New overlaps and gaps need a tick that says how many there are. A publication cannot be undone; a mistake is corrected with a new draft. Any platform admin may publish a draft, also one that another saved.

## 10. Documentation

- **DOC-01.** The portal and admin panel have a "Help" section with complete documentation.
- **DOC-02.** Content is divided by role: executor, controller, portal admin, platform admin.
- **DOC-03.** Documentation is available in Ukrainian and English and is searchable.
- **DOC-04.** Complex screens link to the relevant article.
- **DOC-05.** A feature is not done until its documentation is updated.
- **DOC-06.** In stage 3 the platform admin can edit the articles in the admin panel. Until then the articles are part of a release.

## 11. Non-functional requirements

The figures below are targets, to be verified by load measurements before launch.

- **NFR-01.** The interface is in Ukrainian and English, with Ukrainian as the default. Text is not hard-coded. The residents' application shows the public pages of a city in the city's default language to a person who has not chosen a language in this browser; a choice always wins. The automatic language is not a choice: it is not saved and does not set the language of an account or of emails. The staff portal, the admin panel and emails do not use the default language of a city.
- **NFR-02.** All applications work on screens from 360 px wide.
- **NFR-03.** Accessibility: WCAG 2.2 level AA.
- **NFR-04.** 95% of API read requests complete in under 500 ms, excluding file downloads.
- **NFR-05.** A district map becomes interactive within 3 seconds on a 4G connection: 9 Mbit/s down, 1.5 Mbit/s up, 170 ms round trip, empty cache.
- **NFR-06.** If analytics or email is unavailable, complaints can still be submitted and closed.
- **NFR-07.** The database and files are backed up daily. Recovery is tested once a quarter. Backups are encrypted and kept for 30 days by default (a setting; a lawyer confirms the period before launch), and at most 24 hours of data may be lost. The daily schedule and the quarterly test start with the production environment.
