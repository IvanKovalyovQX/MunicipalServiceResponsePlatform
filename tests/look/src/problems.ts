import { LOCALES, pictureOf, WIDTHS } from './stories.ts';

interface Found {
  readonly platform: string;
  /** The stories of the page list. */
  readonly wanted: readonly string[];
  /** The stories that Storybook has. */
  readonly built: readonly string[];
  /** The files in the folder of pictures. */
  readonly pictures: readonly string[];
}

/** Why the pictures cannot be compared. Fonts differ between systems, so they count on macOS. */
export function problemsOf(found: Found, isUpdate: boolean): string[] {
  if (found.platform !== 'darwin')
    return [`the pictures were made on macOS, not ${found.platform}`];
  const problems = found.wanted
    .filter((story) => !found.built.includes(story))
    .map((story) => `there is no story ${story}`);
  const expected = found.wanted.flatMap((story) =>
    LOCALES.flatMap((locale) => WIDTHS.map((width) => pictureOf(story, locale, width))),
  );
  for (const picture of found.pictures) {
    if (!expected.includes(picture)) problems.push(`${picture} belongs to no page of the list`);
  }
  if (isUpdate) return problems;
  for (const picture of expected) {
    if (!found.pictures.includes(picture)) problems.push(`${picture} is missing`);
  }
  return problems;
}
