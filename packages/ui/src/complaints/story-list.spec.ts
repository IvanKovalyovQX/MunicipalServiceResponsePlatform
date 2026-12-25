import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const UI = './';
const APP = '../../../../apps/citizen-web/src/';
const PORTAL = '../../../../apps/service-portal/src/complaints/';
const REQUIRED: [file: string, stories: string[]][] = [
  [
    `${UI}object-complaints`,
    [
      ...['Loading', 'EmptyHistory', 'BothGroups', 'LoadingFailed'],
      ...['Guest', 'HiddenObject', 'MyComplaints'],
    ],
  ],
  [`${UI}complaint-form`, ['Empty', 'FieldErrors', 'Similar', 'Submitting', 'DiscardQuestion']],
  [`${UI}complaint-files`, ['Uploading', 'OneFailedFile']],
  [`${APP}report`, ['Success', 'UnsavedKept', 'SessionEnded']],
  [`${APP}my-complaints`, ['List', 'EmptyList', 'Guest', 'OwnPage', 'Rejected', 'Resolved']],
  [`${APP}complaint-page`, ['Guest', 'OtherResident', 'Author', 'Resolved', 'NotFound']],
];

/** The Storybook tests run what exists. This one notices what is missing. */
const expectStories = (file: string, stories: string[]) => {
  const source = readFileSync(new URL(`${file}.stories.tsx`, import.meta.url), 'utf8');
  const found = [...source.matchAll(/^export const (\w+)/gm)].map(([, name]) => name);
  expect(found).toEqual(expect.arrayContaining(stories));
};
test.each(REQUIRED)('stage1-complaints AC-74: the stories of %s exist', expectStories);
test.each<[file: string, stories: string[]]>([
  [
    `${PORTAL}complaints`,
    [
      ...['SixtyEntries', 'FiltersStay', 'Empty', 'NothingMatches', 'UnroutedEmpty'],
      ...['Unavailable', 'WrongAddress', 'Loading', 'WhoseAndWhere'],
      ...['OpenedWithFilters', 'RefreshedOnRequest', 'FiltersOpen', 'LongNames'],
    ],
  ],
  [
    `${PORTAL}complaint-card`,
    [
      ...['Everything', 'ObjectHidden', 'PartsMissing', 'NotAvailable', 'Loading', 'Failed'],
      ...['LongTexts', 'Rejected', 'RefreshedOnRequest', 'ExecutorOnWaiting', 'ExecutorOnOwn'],
      ...['ExecutorOnTaken', 'PortalAdminOnWaiting', 'PortalAdminOnTaken'],
      ...['ControllerOnWaiting', 'ControllerOnTaken', 'PlatformAdminOnTaken'],
    ],
  ],
  [
    `${PORTAL}complaint-actions`,
    [
      ...['TakenByAColleague', 'ReturnedMeanwhile', 'MovedMeanwhile', 'Reject', 'SendToAUnit'],
      ...['TakeWithoutAnswer', 'ReleaseWithoutAnswer', 'RejectWithoutAnswer'],
      ...[
        'TransferWithoutAnswer',
        'TransferAway',
        'Take',
        'Rejecting',
        'CategoryGone',
        'ChoicesGone',
      ],
      ...['MovedToAnotherDistrict', 'ChangedBehindTheWindow', 'RejectMistakes', 'TransferMistakes'],
    ],
  ],
  [
    `${PORTAL}complaint-close`,
    [
      'Close',
      'FilesWithProblems',
      'EarlierFiles',
      'StillProcessing',
      'CloseWithoutAnswer',
      'CloseWithoutAnswerAndGone',
      'FileNoLongerThere',
    ],
  ],
  [
    `${PORTAL}complaint-drafts`,
    ['AfterTheList', 'AfterSigningInAgain', 'AnotherPerson', 'LateAnswer', 'StillSending'],
  ],
  [
    `${PORTAL}../complaints-pages`,
    ['UnroutedAsExecutor', 'UnroutedAsController', 'WorkOfAnotherPersonEnds'],
  ],
])('stage1-queue AC-NFR-04: the stories of %s exist', expectStories);

const MODERATION = `${PORTAL}../moderation/`;
test.each<[file: string, stories: string[]]>([
  [`${MODERATION}waiting-list`, ['Waiting', 'Empty', 'Loading', 'Unavailable', 'MorePages']],
  [
    `${MODERATION}decision-form`,
    [
      ...['NothingChosen', 'ShowEverything', 'HidingEvidence', 'Processing', 'SomebodyWasFaster'],
      ...['WithoutAnswer', 'WithoutLinks', 'AfterSigningInAgain', 'NoLongerAvailable'],
      ...['Sending', 'LongComment', 'RejectedMeanwhile', 'RejectedBeforeSending'],
      ...['RejectedAfterLostAnswer', 'GoneAfterLostAnswer'],
      'ClosedTwiceInADay',
    ],
  ],
  [`${PORTAL}complaint-card`, ['Reopened']],
  [`${PORTAL}complaints`, ['Reopened']],
  [
    `${PORTAL}../complaints-pages`,
    [
      ...['ModerationAsExecutor', 'ModerationAsController'],
      ...['ModerationAsPlatformAdmin', 'ModerationAsPortalAdmin'],
    ],
  ],
  [
    `${UI}public-notes`,
    [
      ...['Nothing', 'WithoutDescription', 'WithoutSomeFiles', 'WithoutFiles'],
      ...['WithoutDescriptionAndSomeFiles', 'WithoutSomeEvidence', 'WithoutEvidence'],
    ],
  ],
  [
    `${APP}reopening`,
    [
      ...['Available', 'Mistakes', 'DoubleClick', 'WithoutAnswer', 'Unavailable', 'Expired'],
      ...['SessionEnded', 'Ended', 'LongReason'],
    ],
  ],
  [`${APP}my-complaints`, ['HiddenParts', 'Reopened', 'ObjectLink', 'ObjectWithoutLink']],
  [
    `${APP}complaint-page`,
    ['NotFoundForGuest', 'NotFoundForResident', 'Subscriber', 'EarlierEvidence'],
  ],
  [
    `${APP}complaint-wiring`,
    [
      ...['OwnInHistory', 'HistoryForGuest', 'AnotherResident', 'LeavingARejectedOne'],
      ...['RejectedForSubscriber', 'RejectedForGuest', 'ReopeningWithoutAnyAnswer'],
    ],
  ],
])('stage1-moderation AC-55: the stories of %s exist', expectStories);
