import type { PublicComplaint } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, within } from 'storybook/test';
import { languageOf, type Language } from '../objects/story-data.ts';
import { ComplaintHistory } from './complaint-lists.tsx';
import { ComplaintView } from './complaint-view.tsx';
import { SimilarComplaints } from './joining.tsx';
import {
  closed,
  closedPage,
  open,
  page,
  photo,
  publicPage,
  ready,
  similar,
  TYPED,
} from './story-data.ts';

type NotShown = NonNullable<PublicComplaint['notShown']>;
interface Args {
  readonly notShown: NotShown;
  /** What is still there to see. */
  readonly rest?: Partial<Pick<PublicComplaint, 'description' | 'files' | 'evidence'>>;
}
const NOTES = [
  ...['nothing', 'description', 'someFiles', 'allFiles', 'someEvidence', 'allEvidence'],
] as const;
type Note = (typeof NOTES)[number];

let language: Language;
const t = (...args: Parameters<Language['t']>) => language.t(...args);

/** One complaint wherever the public meets it. */
function Everywhere({ notShown, rest = {} }: Args) {
  const { content, evidence } = notShown;
  const { description } = rest;
  const entry = evidence ? { ...closed, evidenceCount: rest.evidence?.length ?? 0 } : open;
  const shown = { ...(description !== undefined && { description }), notShown };
  return (
    <main>
      <article>
        <ComplaintView
          complaint={{
            ...(evidence ? { ...closedPage, evidence: [] } : publicPage),
            ...rest,
            ...shown,
          }}
        />
      </article>
      <ComplaintHistory
        value={ready(page([{ ...entry, ...shown }]))}
        link={({ id }, text) => <a href={`#${id}`}>{text}</a>}
        evidence={() => null}
      />
      {content && (
        <SimilarComplaints
          value={ready(page([{ ...similar, ...shown }]))}
          onChange={() => Promise.resolve()}
        />
      )}
    </main>
  );
}
const meta: Meta<Args> = {
  title: 'UI/Public notes',
  render: (args) => <Everywhere {...args} />,
  beforeEach: ({ globals }) => {
    language = languageOf(globals);
  },
};
export default meta;

/** Exactly these sentences stand at the place, and none of the others. */
const expectNotes = async (place: HTMLElement, expected: readonly Note[]) => {
  const found = NOTES.filter((note) => within(place).queryByText(t(`visibility.${note}`)));
  await expect(found).toEqual(expected);
  await expect(within(place).queryByText(t('complaint.hiddenText'))).toBeNull();
};
const story = (
  args: Args,
  content: readonly Note[],
  evidence: readonly Note[] = [],
): StoryObj<Args> => ({
  args,
  play: async () => {
    await expectNotes(screen.getByRole('article'), [...content, ...evidence]);
    const [history, similarList] = screen
      .getAllByRole('list')
      .filter((list) =>
        [t('complaint.resolved'), t('complaint.active')].includes(
          list.getAttribute('aria-label') ?? '',
        ),
      );
    await expectNotes(history!, [...content, ...evidence]);
    // Before sending only the problem itself matters.
    if (args.notShown.content) await expectNotes(similarList!, content);
  },
});

/** stage1-moderation AC-47 D-14 HIS-04 */
export const Nothing = story({ notShown: { content: 'ALL' } }, ['nothing']);
export const WithoutDescription = story(
  { notShown: { content: 'DESCRIPTION' }, rest: { files: [photo()] } },
  ['description'],
);
export const WithoutSomeFiles = story(
  { notShown: { content: 'FILES' }, rest: { description: TYPED, files: [photo()] } },
  ['someFiles'],
);
export const WithoutFiles = story(
  { notShown: { content: 'ALL_FILES' }, rest: { description: TYPED } },
  ['allFiles'],
);
export const WithoutDescriptionAndSomeFiles = story(
  { notShown: { content: 'DESCRIPTION_AND_FILES' }, rest: { files: [photo()] } },
  ['description', 'someFiles'],
);
export const WithoutSomeEvidence = story(
  { notShown: { evidence: 'SOME' }, rest: { description: TYPED, evidence: [photo()] } },
  [],
  ['someEvidence'],
);
export const WithoutEvidence = story(
  { notShown: { evidence: 'ALL' }, rest: { description: TYPED } },
  [],
  ['allEvidence'],
);
/** The evidence can be seen although everything of the resident cannot. */
export const NothingButEvidence = story(
  { notShown: { content: 'ALL', evidence: 'SOME' }, rest: { evidence: [photo()] } },
  ['nothing'],
  ['someEvidence'],
);
