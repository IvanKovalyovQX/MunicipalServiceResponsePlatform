import type { ukAdmin } from './uk-admin.ts';

export const enAdmin: typeof ukAdmin = {
  name: 'Admin panel',
  idle: 'There has been no activity for a while, so the session ends in {{minutes}} min.',
  setupTitle: 'Two-step verification is needed',
  setupText: 'Set up two-step verification in the staff portal, then sign in here again.',
  toPortal: 'Open the staff portal',
  noAccessTitle: 'No access',
  noAccessText: 'Only a platform administrator can use the admin panel.',
  noCities: 'There are no published cities yet.',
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
    'New complaints will go to this department in every district. Existing complaints stay with their unit.',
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
    'The category has changed in the meantime. Nothing of yours was saved. Check the current data.',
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
    deleteTitle: 'Delete the department?',
    deleteWarning:
      '{{name}} will be deleted for good. This cannot be undone. Its units become inactive: their staff keep them and finish their complaints, reopened ones too, but the units get no new staff and no new complaints. A unit without executors cannot get one any more: a portal administrator can only reject its complaints or move them by changing the category or district. If you add the department again, you have to assign its staff again.',
    usedByCategories:
      'This department is the main department of categories, possibly disabled ones. First choose another main department for them on the "Categories" page, then delete this one.',
    usedByRoutes:
      'Routes still lead to units of this department. First point these routes to another department, then delete this one.',
    deleted: 'Department deleted: {{name}}.',
    changed:
      'The department has changed in the meantime. Nothing of yours was saved. Check the current data.',
    gone: 'This department no longer exists.',
  },
};
