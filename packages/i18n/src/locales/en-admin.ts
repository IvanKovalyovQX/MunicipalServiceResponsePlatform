import type { ukAdmin } from './uk-admin.ts';

export const enAdmin: typeof ukAdmin = {
  name: 'Admin panel',
  idle: 'There has been no activity for a while, so the session ends in {{minutes}} min.',
  setupTitle: 'Two-step verification is needed',
  setupText: 'Set up two-step verification in the staff portal, then sign in here again.',
  toPortal: 'Open the staff portal',
  noAccessTitle: 'No access',
  noAccessText: 'Only a platform administrator can use the admin panel.',
  noCities: 'There are no cities yet.',
  unknownCity: 'This city does not exist.',
  title: 'Categories: {{city}}',
  allCities: 'All cities',
  add: 'Add category',
  noCategories: 'This city has no categories.',
  examples: 'Examples',
  department: 'Main department',
  status: 'Status',
  enabled: 'Enabled',
  disabled: 'Disabled',
  edit: 'Edit',
  disable: 'Disable',
  enable: 'Enable',
  delete: 'Delete',
  newTitle: 'New category',
  editTitle: 'Edit category',
  nameUk: 'Name in Ukrainian',
  nameEn: 'Name in English',
  examplesUk: 'Examples in Ukrainian',
  examplesEn: 'Examples in English',
  chooseDepartment: 'Choose a department',
  save: 'Save',
  oldNames:
    'New texts apply to new complaints and transfers. Older complaints and their emails keep the old name. If the meaning changes, add a new category instead.',
  newDepartment:
    'In districts where the route leads to the present main department, new complaints will go to the chosen one. Other routes, missing ones too, stay as they are: see the "Routes" page. Existing complaints stay with their unit.',
  departmentRequired: 'Choose a department.',
  nameShort: 'The name is too short: use at least 2 characters.',
  nameLong: 'The name is too long: use at most 80 characters.',
  examplesShort: 'The examples are too short: use at least 2 characters.',
  examplesLong: 'The examples are too long: use at most 200 characters.',
  reused: 'A category with this name already exists. If it is disabled, enable it.',
  disableTitle: 'Disable the category?',
  disableText:
    '{{name}}: new complaints cannot use this category. Existing complaints are handled as before.',
  lastEnabled:
    'This is the last enabled category. Residents will not be able to report problems in this city.',
  deleteTitle: 'Delete the category?',
  deleteText: '{{name}} will be deleted for good. This cannot be undone.',
  added: 'Category added: {{name}}.',
  saved: 'Changes saved: {{name}}.',
  wasDisabled: 'Category disabled: {{name}}.',
  wasEnabled: 'Category enabled: {{name}}.',
  deleted: 'Category deleted: {{name}}.',
  tooSoon:
    'A category can be deleted 10 seconds after it was disabled at the earliest. Try again shortly.',
  hasComplaints:
    'There are complaints in this category, so it cannot be deleted. Keep it disabled.',
  notChecked:
    'Could not check whether the category has complaints. Nothing was deleted. Try again later.',
  changed:
    'The category has changed in the meantime. Nothing was saved this time. Check the current data.',
  gone: 'This category no longer exists.',
  departments: {
    link: 'Departments',
    categoriesLink: 'Categories',
    title: 'Departments: {{city}}',
    add: 'Add department',
    none: 'This city has no departments.',
    noCategories: 'No categories',
    disabledCategory: '{{name}} (disabled)',
    newTitle: 'New department',
    editTitle: 'Edit department',
    newName:
      'The new name appears everywhere, also on old complaints and in their history. For a different service, add a new department.',
    reused: 'A department with this name already exists.',
    added:
      'Department added: {{name}}. Its units have no executors yet. Assign them in the staff portal before you choose this department for a category.',
    addedNotOpen:
      'Department added: {{name}}. Its units have no executors yet. Give them executors in the staff portal.',
    deleteTitle: 'Delete the department?',
    deleteWarning:
      '{{name}} will be deleted for good. This cannot be undone. Its units become inactive: their staff keep them and finish their complaints, reopened ones too, but the units get no new staff and no new complaints. A unit without executors cannot get one any more: a portal administrator can only reject its complaints or move them by changing the category or district. If you add the department again, you have to assign its staff again.',
    usedByCategories:
      'This department is the main department of categories, possibly disabled ones. First choose another main department for them on the "Categories" page, then delete this one.',
    usedByRoutes:
      'Routes still lead to units of this department. First change or remove these routes on the "Routes" page, also those of hidden districts and disabled categories, then delete the department.',
    deleted: 'Department deleted: {{name}}.',
    changed:
      'The department has changed in the meantime. Nothing was saved this time. Check the current data.',
    gone: 'This department no longer exists.',
  },
  routes: {
    link: 'Routes',
    title: 'Routes: {{city}}',
    effect:
      'A change applies to new complaints and transfers. Complaints already submitted stay with their unit, also after reopening. Complaints in "Unrouted" wait until a portal administrator sends them on.',
    executors:
      'This page does not show whether a unit has executors. Check this in the staff portal.',
    missingCount: 'Missing routes: {{number}}',
    onlyMissing: 'Show only missing routes',
    noneMissing: 'There are no missing routes.',
    noDistricts: 'This city has no districts.',
    noUnit: 'No unit',
    otherDistrict: '{{department}}, {{district}} (another district)',
    missing: 'Missing route',
    hidden: 'Hidden district',
    differs: 'Not the main department',
    change: 'Change',
    dialogTitle: 'Route: {{category}}, {{district}}',
    unit: 'Unit',
    chooseUnit: 'Choose a unit',
    removalWarning:
      'Without a route, new complaints of this category in this district go to "Unrouted", and transfers to this category and district are refused. The resolution deadline of these complaints runs all the same.',
    saved: 'Route saved: {{category}}, {{district}}.',
    savedMissing:
      'Route saved: {{category}}, {{district}}. Complaints already waiting in "Unrouted" stay there until a portal administrator sends them on.',
    removed: 'Route removed: {{category}}, {{district}}.',
    unitRefused: 'This unit can no longer be chosen. Choose another one.',
    changed:
      'The route has changed in the meantime. Nothing was saved this time. Check the current data.',
  },
  settings: {
    link: 'Settings',
    title: 'Settings: {{city}}',
    times: 'Times',
    complaints: 'Complaints',
    files: 'Photos and video',
    timesNote:
      'A day is 24 hours. A new resolution deadline applies to complaints submitted or reopened after saving; the deadlines of all other complaints stay. A new reopening window applies to complaints closed after saving; a date that an author already sees does not move.',
    complaintsNote:
      'A new limit applies from the next submission and counts the complaints already submitted today. Submitted complaints stay.',
    filesNote:
      'The limits apply to residents and to the evidence of executors. The number of files is checked at the next submission or closing, also for files already uploaded. The size is checked when a new upload starts: files already permitted or uploaded stay usable. A form that is already open may still show the old numbers. 1 MB is 1,048,576 bytes.',
    resolutionHours: 'Resolution deadline, days',
    reopenWindowHours: 'Reopening window, days',
    complaintsPerDay: 'Complaints per resident per day',
    maxPhotos: 'Most photos',
    maxPhotoBytes: 'Largest photo, MB',
    maxVideos: 'Most videos',
    maxVideoBytes: 'Largest video, MB',
    range: 'From {{min}} to {{max}}.',
    outOfRange: 'Enter a whole number from {{min}} to {{max}}.',
    oddDays:
      'Stored now: {{hours}} hours, not a whole number of days. It stays until you enter a new value.',
    oddSize:
      'Stored now: {{bytes}} bytes, not a whole number of MB. It stays until you enter a new value.',
    saved: 'Settings saved: {{city}}.',
    changed:
      'The settings have changed in the meantime. Nothing was saved this time. Check the current values.',
  },
  reasons: {
    link: 'Rejection reasons',
    title: 'Rejection reasons: {{city}}',
    seen: 'Residents see the name of a reason on the complaint page and in emails. Do not put internal information in it.',
    solved:
      'A solved problem is closed with evidence, not rejected. So do not add reasons such as "Fixed".',
    newName:
      'Rename a reason only to correct its wording. If the meaning changes, add a new reason and disable this one. The new name applies to rejections made after saving, also when an executor already has the form open. Complaints rejected earlier and their emails keep the old name.',
    add: 'Add reason',
    none: 'This city has no rejection reasons.',
    newTitle: 'New rejection reason',
    editTitle: 'Edit rejection reason',
    reused: 'A reason with this name already exists. If it is disabled, enable it.',
    disableTitle: 'Disable the reason?',
    disableText:
      '{{name}}: this reason can no longer be chosen for a rejection. Complaints already rejected keep it.',
    lastEnabled:
      'This is the last enabled reason, so it cannot be disabled: without a reason no complaint can be rejected. Enable or add another one first.',
    added: 'Reason added: {{name}}.',
    wasDisabled: 'Reason disabled: {{name}}.',
    wasEnabled: 'Reason enabled: {{name}}.',
    changed:
      'The reason has changed in the meantime. Nothing was saved this time. Check the current data.',
    gone: 'This reason no longer exists.',
  },
  thresholds: {
    link: 'Overdue thresholds',
    title: 'Overdue thresholds: {{city}}',
    note: 'The threshold is the highest acceptable share of overdue complaints among the active complaints of a unit, that is, the open ones and those in progress. A share equal to the threshold is not above it.',
    value: 'Threshold: {{percent}}%',
    dialogTitle: 'Overdue threshold: {{department}}, {{district}}',
    percent: 'Threshold, %',
    range: 'A whole number from 1 to 99.',
    wrong: 'Enter a whole number from 1 to 99.',
    saved: 'Threshold saved: {{department}}, {{district}}.',
    changed:
      'The threshold has changed in the meantime. Nothing was saved this time. Check the current data.',
    gone: 'This unit no longer exists.',
  },
  /** ADM-01 (stage3-cities 4.5). */
  cityLanguage: {
    label: 'Default language',
    hint: 'The pages of the city open in it for people who have not chosen a language. The staff applications do not use it.',
  },
  cityEdit: {
    city: 'City',
    timezone: 'Time zone',
    timezoneHint: 'A region name, for example Europe/Kyiv.',
    enabled: 'Enabled',
    disabled: 'Disabled',
    editTitle: 'Edit city: {{city}}',
    zoneTitle: 'Change the time zone?',
    zoneText:
      '{{city}}: {{from}} → {{to}}. The new zone applies to everything new and to the statistics of all periods: they are counted again, so figures can differ from files exported earlier. Existing complaints keep the old zone in their dates and emails, so the date filter can differ from a card by one day. Deadlines do not change. The change reaches every page within about 5 minutes.',
    zoneConfirm: 'Change time zone',
    disableTitle: 'Disable the city?',
    disableText:
      '{{city}}: its map and public pages disappear and no new complaints are accepted. Authors still see their complaints, and staff have to finish the open ones (no transfer). Deadlines, overdue alerts and emails to authors go on; followers get no emails and will not get the missed ones later. Access requests for this city can only be rejected or approved for another city. You can enable the city at any time.',
    lastEnabled: 'This is the last enabled city. Residents will have no city at all.',
    wasDisabled: 'City disabled: {{city}}.',
    wasEnabled: 'City enabled: {{city}}. Its pages open within about a minute.',
    changed:
      'The city has changed in the meantime. Nothing was saved this time. Check the current data.',
    busy: 'Nothing was saved. The map of this city may be being updated. Try again later.',
    reused: 'A city with this name already exists.',
    wrongZone: 'Choose a time zone from the list.',
    closedTitle: 'This city is disabled: {{city}}',
    closedText:
      'Its pages are closed while it is disabled. You can enable it in the list under "All cities".',
    notReadyTitle: 'The pages of this city are not ready yet: {{city}}',
    notReadyText: 'Try again in about a minute.',
  },
  /** ADM-01 (stage3-new-city 4.9). */
  newCity: {
    add: 'Add city',
    title: 'New city',
    intro: 'Residents do not see the city until you open it. A city cannot be deleted.',
    chooseZone: 'Choose a time zone',
    boundary: 'City boundary in OpenStreetMap',
    boundaryHint:
      'The link of the boundary relation on openstreetmap.org, or its number, for example https://www.openstreetmap.org/relation/421866.',
    level: 'District level',
    levelHint: 'The admin_level of the district boundaries in OpenStreetMap. In Kyiv it is 10.',
    chooseLevel: 'Choose a level',
    submit: 'Add',
    boundaryWrong: 'Paste the link of a boundary relation from openstreetmap.org, or its number.',
    levelWrong: 'Choose the district level.',
    boundaryUsed: 'Another city already uses this boundary: {{city}}.',
    boundaryUsedUnknown: 'Another city already uses this boundary.',
    added:
      'City added: {{city}}. Residents do not see it. Now publish its first map on its "Map update" page.',
    state: 'Not open yet',
    noMap: 'No map yet. The city can be opened after its map is published.',
    open: 'Open',
    openTitle: 'Open the city?',
    openText:
      '{{city}}: residents will see the city at once and can send complaints within about a minute. Check its categories, routes, settings and staff first: every unit that gets complaints needs executors. Until a unit has executors, nobody in the city works on its complaints, while their deadlines run. A complaint sent in the first minute can take a moment to appear on its page.',
    openConfirm: 'Open city',
    ready: {
      heading: 'Readiness of the city',
      checking: 'Checking what is ready…',
      units: 'Units without executors: {{number}} of {{total}}',
      categories: 'Disabled categories: {{number}} of {{total}}',
      noCategory: 'No category is enabled: residents cannot send complaints.',
      unitsUnknown: 'Units without executors: could not be checked',
      unknown:
        'Routes, executors and categories could not be checked. The city can be opened all the same.',
    },
    opened: 'City opened: {{city}}. Check in the staff portal that every unit has executors.',
    noMapRefused: 'The map of this city is not published yet.',
    sourceHint: 'Changing the source removes the last report.',
    sourceFixed: 'The map source cannot be changed after the first map is published.',
    sourceBusy:
      'The map source cannot be changed now: an update of the map runs or a report waits. Cancel the update or wait until it has finished.',
    closedTitle: 'This city is not open yet: {{city}}',
    closedText:
      'Its pages open after its first map is published. Start with "Map update" beside the city in the list under "All cities".',
    pageNotice:
      'The city is not open yet: residents do not see it. Staff can already be given to its units in the staff portal.',
  },
  /** ADM-01 (stage3-map-prepare 4.8). */
  mapUpdate: {
    link: 'Map update',
    title: 'Map update: {{city}}',
    intro:
      'Fresh OpenStreetMap data is compared with the map of the city. Residents see the map unchanged.',
    published: 'Published map: {{date}}',
    notPublished: 'No map is published yet.',
    cityDisabled: 'The city is disabled. Updating its map does not enable it.',
    noSource: 'The map of this city cannot be updated from the panel.',
    outdated:
      'Search does not work in this city until its map is renewed: start an update and publish the map, even if nothing has changed.',
    source: 'Source: OpenStreetMap relation {{relation}}, district level {{level}}.',
    first: {
      notOpen:
        'The city is not open yet: residents do not see it. Publishing its map does not open it.',
      intro:
        'The OpenStreetMap data of the city is downloaded, and a report shows what was found. Residents see nothing until the city is opened.',
      sourceName: 'Name in OpenStreetMap: {{name}}',
      sourceNoName: 'This boundary has no name in OpenStreetMap.',
      publishText:
        '{{city}}: the map will be published. Residents do not see the city until it is opened. Publishing cannot be undone in the panel.',
      publishing:
        'The map is being published. Residents do not see the city. You may close the page.',
      published:
        'The map was published: {{time}}. Residents do not see the city until it is opened.',
      next: 'Next, check the categories, routes and settings of the city: its pages open within about a minute. Then open the city in the list of cities.',
      publishedOpen: 'The map was published: {{time}}.',
      noDistricts:
        'The data has no districts. Check the boundary and the district level of the city. A city without districts in OpenStreetMap cannot be added yet.',
      noObjects:
        'There are no buildings, streets or other areas inside the districts. Check the boundary and the district level of the city.',
    },
    start: 'Start update',
    cancel: 'Cancel update',
    cancelTitle: 'Cancel the update?',
    cancelText: '{{city}}: the result of the update is discarded. The map does not change.',
    otherCity: 'The map of another city is being updated: {{city}}. Start when it has finished.',
    startedByMe: 'Started: {{time}}, by you',
    startedByOther: 'Started: {{time}}, by another platform administrator',
    silent:
      'The update is waiting: the import process does not answer. Ask whoever runs the server.',
    otherImport: 'Another map import is running. The update goes on after it.',
    upToDate: 'The map is up to date: nothing has changed.',
    publish: 'Publish map',
    publishTitle: 'Publish the map?',
    publishText:
      '{{city}}: residents will see the new map at once. This cannot be undone in the panel.',
    publishDisabled: 'The city stays disabled.',
    publishRefused: 'The map cannot be published now. Check the current state.',
    reviewed: 'I have checked these changes',
    reviewedRequired: 'Tick that you have checked these changes.',
    warnings: {
      title: 'Warning',
      firstMap:
        'This is the first map of the city. Check the name and the districts: after publishing, the source cannot be changed and the map cannot be taken back.',
      disappears: 'District {{district}} disappears.',
      manyInCity: 'More than 10% would be hidden in the city: {{type}}.',
      manyInDistrict: 'More than 10% would be hidden in district {{district}}: {{type}}.',
      types: {
        BUILDING: 'buildings',
        STREET_SEGMENT: 'street sections',
        AREA: 'other areas',
      },
    },
    effects: {
      title: 'Effect on work',
      loading: 'Counting open complaints…',
      onHidden: 'Open complaints on objects that will be hidden: {{count}}',
      disappearing:
        '{{district}}: open complaints: {{count}}. The units of the district become inactive; the complaints stay with them and keep their deadlines.',
      unavailable:
        'Open complaints could not be counted. The map can be published after they are counted.',
    },
    newDistricts:
      'New districts: {{districts}}. Their units have no executors yet. Give them people in the staff portal.',
    notDrawn: 'Objects not drawn on the map (search finds them): {{count}}',
    confirmedByMe: 'Confirmed: by you',
    confirmedByOther: 'Confirmed: by another platform administrator',
    state: {
      QUEUED: 'The update is waiting to start.',
      PREPARING:
        'The data is being downloaded and compared. This can take up to an hour. You may close the page.',
      READY: 'The report is ready.',
      CONFIRMED: 'Publication is waiting to start. It can no longer be cancelled.',
      PUBLISHING:
        'The map is being published. Residents see the old map until it has finished. You may close the page.',
      PUBLISHED:
        'The map was published: {{time}}. Pages that residents have open can show the old map for up to 5 minutes.',
      CANCELLED: 'The update was cancelled.',
      EXPIRED: 'The report has expired: 7 days have passed. Start the update again.',
      OUT_OF_DATE:
        'The report is out of date: the map data has changed since it was made. Start the update again.',
      FAILED:
        'The update failed. {{reason}} The map has not changed. You can start the update again.',
    },
    failure: {
      SOURCE_UNAVAILABLE: 'The OpenStreetMap data could not be downloaded. Try again later.',
      SOURCE_INVALID: 'The data received cannot be used.',
      SOURCE_TOO_LARGE: 'The data is larger than the limit allows.',
      NO_DISTRICTS: 'The data has no districts.',
      NO_OBJECTS: 'There are no buildings, streets or other areas inside the districts.',
      DISTRICT_EMPTIED: 'The data has no buildings in districts that have them now: {{districts}}.',
      MAP_CHANGED: 'The map, or the way it is built, has changed since the report.',
      PUBLISH_UNAVAILABLE: 'The server cannot publish maps now. Ask whoever runs the server.',
      TIMED_OUT: 'The update took more than 60 minutes.',
      INTERRUPTED: 'The import process stopped.',
      INTERNAL: 'The data could not be processed.',
    },
    startRefused: 'The update cannot be started now. Check the current state.',
    cancelRefused: 'The update has changed in the meantime. Check the current state.',
    dataDate: 'OpenStreetMap data as of {{date}}',
    dataDateUnknown: 'The date of the data is unknown.',
    objects: {
      title: 'Objects',
      type: 'Type',
      now: 'Now',
      added: 'Added',
      changed: 'Changed',
      hidden: 'Hidden',
      returned: 'Returned',
      after: 'After',
      keptAsEdited: 'Kept as edited',
    },
    types: {
      BUILDING: 'Buildings',
      STREET_SEGMENT: 'Street sections',
      AREA: 'Other areas',
    },
    moved: 'Move to another district: {{count}}',
    districts: {
      title: 'Districts',
      district: 'District',
      changes: 'Changes',
    },
    districtCell: '{{now}}, hidden: {{hidden}}',
    marks: {
      NEW: 'New',
      RENAMED: 'Renamed (was: {{name}})',
      RETURNED: 'Returns',
      DISAPPEARING: 'Disappears',
      BOUNDARY: 'Boundary changed',
      none: 'No change',
    },
    editedDistricts: 'Districts kept as edited: {{count}}',
    quality: {
      title: 'Data quality',
      buildingsWithoutAddress: 'Buildings without an address',
      objectsOutsideDistricts: 'Objects outside districts (will not be published)',
      overlappingBuildings: 'Overlapping pairs of buildings',
      overlappingDistricts: 'Overlapping pairs of districts',
      distantLabels: 'Objects named by a distant address',
    },
  },
  /** ADM-02, ADM-03 (stage3-boundary-page 4.11). */
  boundary: {
    link: 'District boundaries',
    title: 'District boundaries: {{city}}',
    intro:
      'The edge of the city is the outer edge of its districts. Residents and staff do not see a draft.',
    noMap: 'This city has no published map yet.',
    noDraft: 'There is no draft.',
    savedByMe: 'Draft saved: {{time}}, by you',
    savedByOther: 'Draft saved: {{time}}, by another platform administrator',
    changed: 'Changed districts: {{districts}}',
    outOfDate:
      'The districts have changed since this draft was saved. It can be viewed and discarded, not saved.',
    mapTitle: 'Map of district boundaries',
    legend: {
      published: 'Published border: solid line',
      draft: 'Draft border: dashed line',
      overlap: 'Overlap',
      gap: 'Gap',
    },
    noBackground: 'Streets and buildings could not be loaded.',
    noCanvas: 'This browser cannot show the map.',
    districts: 'Districts',
    inDraft: 'changed in the draft',
    removed: 'no longer on the map',
    show: 'Show on the map',
    shown: 'Shown on the map: {{what}}',
    problems: {
      title: 'Overlaps and gaps',
      ofPublished: 'Checked: the published map.',
      ofDraft: 'Checked: the map with the saved draft.',
      overlap: 'Overlap',
      gap: 'Gap',
      area: '{{area}} m²',
      published: 'already on the published map',
      none: 'No overlaps or gaps.',
      largest: 'The {{shown}} largest of {{total}} are shown.',
      unchecked: 'Overlaps and gaps were not checked.',
      uncheckedOld: 'Overlaps and gaps are not checked for an out-of-date draft.',
      again: 'Check again',
    },
    discard: {
      action: 'Discard draft',
      title: 'Discard the draft?',
      textMine:
        '{{city}}: the draft that you saved ({{time}}) will be discarded. This cannot be undone.',
      textOther:
        '{{city}}: the draft that another platform administrator saved ({{time}}) will be discarded. This cannot be undone.',
      done: 'The draft was discarded.',
      gone: 'There is no draft any more: it was discarded.',
      changed: 'The draft has changed in the meantime. Nothing was discarded.',
    },
  },
};
