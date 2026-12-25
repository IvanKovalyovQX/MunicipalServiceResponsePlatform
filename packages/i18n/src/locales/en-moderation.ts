import type { ukModeration, ukReopening, ukVisibility } from './uk-moderation.ts';

export const enModeration: typeof ukModeration = {
  intro: 'The description and files of these complaints are hidden until you decide.',
  empty: 'No complaints are waiting for moderation.',
  filesProcessing: 'Files are still being processed',
  waitingHours: 'Waiting: {{number}} h',
  waitingDays: 'Waiting: {{number}} d',
  title: 'What the public sees',
  SHOW: 'Show',
  HIDE: 'Hide',
  showAll: 'Show everything',
  save: 'Save decision',
  state: { SHOWN: 'Shown', HIDDEN: 'Hidden', NOT_DECIDED: 'Not decided' },
  processing:
    'A decision about the description and files is possible when every file has been processed.',
  comment: 'Comment on hiding evidence',
  commentMissing: 'Write why you are hiding the evidence.',
  oldLinks: 'An already opened link to a hidden file may work for 10 more minutes.',
  choiceMissing: 'Choose “Show” or “Hide” for the description and every file.',
  saved: 'Decision saved.',
  changed: 'Somebody else has changed the decision. Check it and save again if needed.',
  decision: 'Moderation decision',
  change: '{{name}}: {{from}} → {{to}}',
};

export const enReopening: typeof ukReopening = {
  open: 'Reopen',
  until: 'You can reopen this until {{date}}',
  ended: 'The time for reopening ended on {{date}}.',
  reason: 'Reason for reopening',
  hint: 'Staff will read this. It cannot be deleted later, so do not include personal data. At most 1000 characters.',
  reasonMissing: 'Write why you are reopening the complaint.',
  reasonLong: 'The reason is longer than 1000 characters.',
  done: 'Your complaint has been reopened.',
  expired: 'The time for reopening this complaint has ended.',
  unconfirmed: 'We could not confirm that this was saved. Your text is kept. Try again.',
  unavailable: 'The complaint was not reopened. Your text is kept. Try again a little later.',
  mark: 'Reopened',
  on: 'Reopened {{date}}',
  byResident: 'Reopened by the resident',
};

export const enVisibility: typeof ukVisibility = {
  nothing: 'The description and files are not shown, or are waiting for moderation.',
  description: 'The description is not shown.',
  someFiles: 'Some files are not shown.',
  allFiles: 'The files are not shown.',
  someEvidence: 'Some evidence is not shown.',
  allEvidence: 'The evidence is not shown.',
  notPublic: 'Not shown to the public',
  earlier: 'Earlier evidence',
  rejectedOn: 'Rejected {{date}}',
  leaving: 'After you unsubscribe you will not be able to open this page.',
  guest: 'If you follow this complaint, sign in.',
};
