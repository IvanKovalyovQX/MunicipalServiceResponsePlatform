import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const UI = './';
const APP = '../../../../apps/citizen-web/src/';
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
test.each(REQUIRED)('stage1-complaints AC-74: the stories of %s exist', (file, stories) => {
  const source = readFileSync(new URL(`${file}.stories.tsx`, import.meta.url), 'utf8');
  const found = [...source.matchAll(/^export const (\w+)/gm)].map(([, name]) => name);
  expect(found).toEqual(expect.arrayContaining(stories));
});
