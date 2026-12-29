import type { OwnComplaint, PublicComplaint } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import { formatDay, formatTime } from '@msrp/ui/complaints';
import {
  closedPage,
  earlierRounds,
  followed,
  ownPage,
  photo,
  publicPage,
  ready,
  rejectedPage,
  reopenedPage,
  resolvedPage,
  TYPED,
  UNBROKEN,
  video,
} from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { ComplaintScreen, MyComplaintScreen } from './complaint-screens.tsx';
import { Reopening } from './reopening.tsx';
import { COMPUTER, expectInOrder, PHONE, resident, texts, withSession } from './story-kit.tsx';

/** stage1-look-complaints: the order, the dates and the sizes of the pages of one complaint. */
let t: ReturnType<typeof texts>;
let locale: 'uk' | 'en';
const meta: Meta = {
  title: 'Citizen/Complaint layout',
  decorators: [
    withSession({}),
    (Story) => (
      <MemoryRouter initialEntries={['/complaints/open']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { header: true, forced: true },
  beforeEach: ({ globals }) => {
    t = texts(globals);
    locale = toLocale(String(globals.locale));
  },
};
export default meta;
type Story = StoryObj;
type Size = typeof PHONE | typeof COMPUTER;

const main = () => within(screen.getByRole('main'));
const boxOf = (element: Element) => element.getBoundingClientRect();
const heading = (level: number, name?: string) => main().getByRole('heading', { level, name });
const text = (value: string | RegExp) => main().getByText(value);
const missing = (value: string | RegExp) => expect(main().queryByText(value)).toBeNull();
const partOf = (element: HTMLElement) => element.closest('section')!;
const evidence = () => heading(2, t('complaint.evidence'));
const reported = () => heading(2, t('report.description'));
const earlier = () => heading(2, t('visibility.earlier'));
const facts = () => partOf(text(t('object.district')));
const dates = () => partOf(text(new RegExp(`^${t('complaint.submittedOn', { date: '' })}`)));
const linesOf = (part: HTMLElement) =>
  [...part.querySelectorAll('p')].map(({ textContent }) => textContent);
const day = (time: string) => formatDay(time, publicPage.timeZone, locale);
const submitted = () => t('complaint.submittedOn', { date: day(publicPage.createdAt) });
const resolved = (time: string) => t('complaint.resolvedOn', { date: day(time) });
const reopened = (time: string) => t('reopening.on', { date: day(time) });

const port = {
  reopen: () => Promise.reject(new Error()),
  reread: () => Promise.resolve(undefined),
};
const Own = ({ value }: { value: OwnComplaint }) => (
  <MyComplaintScreen
    value={ready(value)}
    reopening={(complaint) => <Reopening {...{ complaint, port }} residentId={resident.id} />}
  />
);

/** One column of the agreed width, with space between its parts. */
async function expectColumn(size: Size) {
  const parts = [...document.querySelectorAll('main section')].filter(
    (part) => getComputedStyle(part).borderTopWidth !== '0px',
  );
  for (const [index, part] of parts.entries()) {
    const { left, right, top, width } = boxOf(part);
    await expect(width).toBe(size === PHONE ? 328 : 640);
    await expect(Math.abs(left - (document.documentElement.clientWidth - right))).toBeLessThan(1);
    const last = parts[index - 1];
    if (last) await expect(top - boxOf(last).bottom).toBeGreaterThanOrEqual(16);
  }
}

type Check = (size: Size) => Promise<void>;
const ownIn = (size: Size, value: OwnComplaint, check: Check): Story => ({
  parameters: size,
  render: () => <Own value={value} />,
  play: async () => {
    const title = heading(1);
    const back = main().getByRole('link', { name: t('complaint.mine') });
    const status = text(t(`complaint.status.${value.status}`));
    await expectInOrder(title, back, status, facts(), partOf(reported()), dates());
    const object = main().getByRole('link', { name: value.object.title[locale] });
    for (const link of [back, object]) {
      await expect(boxOf(link).height).toBeGreaterThanOrEqual(44);
    }
    await expect(partOf(reported())).toHaveTextContent(TYPED);
    const files = main().getByRole('list', { name: t('report.files') });
    await expect(partOf(reported())).toContainElement(files);
    await expect(main().getAllByText(submitted())).toHaveLength(1);
    await expectColumn(size);
    await check(size);
  },
});

const expectActive: Check = async () => {
  await missing(t('complaint.evidence'));
  await missing(t('visibility.earlier'));
  await expect(main().queryByRole('button')).toBeNull();
  await expect(linesOf(dates())).toEqual([submitted()]);
};
const taken: OwnComplaint = { ...ownPage, status: 'IN_PROGRESS' };
/** AC-01 D-5 D-6 */
export const WaitingOnPhone = ownIn(PHONE, ownPage, expectActive);
export const WaitingOnComputer = ownIn(COMPUTER, ownPage, expectActive);
export const TakenOnPhone = ownIn(PHONE, taken, expectActive);

const expectRejected: Check = async () => {
  const { reason, comment } = rejectedPage.rejection!;
  const why = partOf(text(t('complaint.rejectionReason', { reason: reason.name[locale] })));
  await expect(why).toHaveTextContent(comment);
  await expectInOrder(text(t('complaint.status.REJECTED')), why, facts());
  await expect(linesOf(dates())).toEqual([submitted()]);
};
export const RejectedOnPhone = ownIn(PHONE, rejectedPage, expectRejected);
export const RejectedOnComputer = ownIn(COMPUTER, rejectedPage, expectRejected);

const done: OwnComplaint = { ...resolvedPage, evidence: [photo('#a7b77a'), photo()] };
const expectResolved: Check = async (size) => {
  const result = partOf(evidence());
  await expect(result).toHaveTextContent(done.closingComment!);
  await expect(within(result).getAllByRole('img')).toHaveLength(2);
  const { borderTopWidth, borderTopColor } = getComputedStyle(result);
  await expect([borderTopWidth, borderTopColor]).toEqual(['2px', 'rgb(27, 98, 56)']);
  const reopen = main().getByRole('button', { name: t('reopening.open') });
  await expectInOrder(facts(), result, reopen, partOf(reported()));
  await expect(linesOf(dates())).toEqual([submitted(), resolved(done.closedAt!)]);
  await expect(getComputedStyle(evidence()).fontSize).toBe('20px');
  if (size !== PHONE) return;
  await expect(scrollY).toBe(0);
  await expect(boxOf(evidence()).bottom).toBeLessThanOrEqual(innerHeight);
  await expect(boxOf(reopen).width).toBe(328);
};
export const ResolvedOnPhone = ownIn(PHONE, done, expectResolved);
export const ResolvedOnComputer = ownIn(COMPUTER, done, expectResolved);

const [second, first] = earlierRounds as [
  (typeof earlierRounds)[number],
  (typeof earlierRounds)[number],
];
const expectReopened: Check = async () => {
  await missing(t('complaint.evidence'));
  await expectInOrder(dates(), earlier());
  await expect(linesOf(dates())).toEqual([
    submitted(),
    resolved(first.closedAt),
    reopened(first.reopenedAt!),
    resolved(second.closedAt),
    reopened(second.reopenedAt!),
  ]);
  const rounds = main().getAllByRole('heading', { level: 3 });
  await expect(rounds).toHaveLength(2);
  await expect(getComputedStyle(rounds[0]!).fontSize).toBe('18px');
};
export const ReopenedOnPhone = ownIn(PHONE, reopenedPage, expectReopened);
export const ReopenedOnComputer = ownIn(COMPUTER, reopenedPage, expectReopened);

const sameDay: OwnComplaint = {
  ...done,
  earlierEvidence: [
    { ...second, closedAt: '2026-12-23T07:00:00Z', reopenedAt: '2026-12-23T08:00:00Z' },
  ],
};
/** AC-01: two closings of one day are told apart by the time. */
export const ResolvedTwiceInOneDay = ownIn(PHONE, sameDay, async () => {
  const at = (time: string) =>
    t('complaint.resolvedOn', { date: formatTime(time, done.timeZone, locale) });
  await expect(linesOf(dates())).toEqual([
    submitted(),
    at('2026-12-23T07:00:00Z'),
    reopened('2026-12-23T08:00:00Z'),
    at(done.closedAt!),
  ]);
});

interface PublicProps {
  readonly value: PublicComplaint;
  readonly reader: 'guest' | 'other' | 'follower' | 'author';
}
function Public({ value, reader }: PublicProps) {
  const [subscribed, setSubscribed] = useState(reader === 'follower');
  return (
    <ComplaintScreen
      value={ready(value)}
      subscription={reader === 'guest' ? null : ready({ own: reader === 'author', subscribed })}
      onJoin={(next) => {
        setSubscribed(next);
        return Promise.resolve();
      }}
    />
  );
}
const publicIn = (size: Size, props: PublicProps, check: Check): Story => ({
  parameters: size,
  render: () => <Public {...props} />,
  play: async () => {
    const { status } = props.value;
    const parts = [heading(1), text(t(`complaint.status.${status}`)), facts()];
    if (status === 'CLOSED') parts.push(partOf(evidence()));
    await expectInOrder(...parts, partOf(reported()), dates());
    await expectColumn(size);
    // PRV-01 PRV-02: nothing of the author or the staff, and no date that the public does not get.
    await expect(heading(1)).toHaveTextContent(new RegExp(`^${t('complaint.page')}$`));
    for (const word of [t('complaint.comment'), t('reopening.reason')]) await missing(word);
    const [reopening] = t('reopening.on', { date: '|' }).split('|');
    await missing(new RegExp(`^${reopening}`));
    await check(size);
  },
});
const betweenResultAndText = (element: HTMLElement) =>
  expectInOrder(facts(), element, partOf(reported()));

/** AC-03 */
export const GuestOnWaiting = publicIn(
  ...([PHONE, { value: publicPage, reader: 'guest' }] as const),
  async () => {
    const link = main().getByRole('link', { name: t('complaint.joinGuest') });
    await betweenResultAndText(link);
    await expect(boxOf(link).height).toBeGreaterThanOrEqual(44);
    await expect(partOf(reported())).toHaveTextContent(t('complaint.hiddenText'));
    await expect(linesOf(dates())).toEqual([submitted()]);
  },
);
export const AuthorOnWaiting = publicIn(
  ...([COMPUTER, { value: publicPage, reader: 'author' }] as const),
  () => betweenResultAndText(main().getByRole('link', { name: t('complaint.own') })),
);
const checkJoining: Check = async () => {
  const button = main().getByRole('button', { name: t('complaint.join') });
  await betweenResultAndText(button);
  await userEvent.click(button);
  await expect(button).toHaveAccessibleName(t('complaint.leave'));
  await expect(button).toHaveFocus();
  await expectInOrder(facts(), text(t('complaint.joined')), button, partOf(reported()));
};
export const OtherOnPhone = publicIn(PHONE, { value: publicPage, reader: 'other' }, checkJoining);
export const OtherOnComputer = publicIn(
  ...([COMPUTER, { value: publicPage, reader: 'other' }] as const),
  checkJoining,
);
/** AC-NFR-02: the button is gone, and the focus goes to the heading. */
export const LeavingAResolvedOne = publicIn(
  ...([PHONE, { value: closedPage, reader: 'follower' }] as const),
  async () => {
    const button = main().getByRole('button', { name: t('complaint.leave') });
    await expectInOrder(partOf(evidence()), button, partOf(reported()));
    await userEvent.click(button);
    await waitFor(() => expect(main().queryByRole('button')).toBeNull());
    await expect(heading(1)).toHaveFocus();
  },
);
export const AllEvidenceHidden = publicIn(
  PHONE,
  {
    value: { ...closedPage, evidence: [], notShown: { evidence: 'ALL' } },
    reader: 'guest',
  },
  async () => {
    const result = partOf(evidence());
    await expect(result).toHaveTextContent(t('visibility.allEvidence'));
    await expect(within(result).queryByRole('list')).toBeNull();
    await expect(linesOf(dates())).toEqual([submitted(), resolved(closedPage.closedAt!)]);
  },
);
const publicRounds = earlierRounds.map(({ closedAt, files }) => ({ closedAt, files }));
/** AC-03: the note is about all closings, so it stands after the last of them. */
export const ResolvedTwicePartlyHidden = publicIn(
  PHONE,
  {
    value: {
      ...closedPage,
      earlierEvidence: publicRounds.slice(1),
      notShown: { evidence: 'SOME' },
    },
    reader: 'other',
  },
  async () => {
    const note = text(t('visibility.someEvidence'));
    await expect(partOf(evidence())).not.toContainElement(note);
    await expectInOrder(dates(), partOf(earlier()), note);
    await expect(linesOf(dates())).toEqual([
      submitted(),
      resolved(first.closedAt),
      resolved(closedPage.closedAt!),
    ]);
  },
);
/** The answer has nothing of an earlier closing that is hidden, so the note stands at the result. */
export const EarlierClosingHidden = publicIn(
  PHONE,
  { value: { ...closedPage, notShown: { evidence: 'SOME' } }, reader: 'guest' },
  () => expect(partOf(evidence())).toHaveTextContent(t('visibility.someEvidence')),
);

/** The present result is all hidden, and an earlier one is shown: there is one place for the note. */
export const PresentClosingHidden = publicIn(
  PHONE,
  {
    value: {
      ...{ ...closedPage, evidence: [], earlierEvidence: publicRounds.slice(1) },
      notShown: { evidence: 'SOME' },
    },
    reader: 'guest',
  },
  async () => {
    await expect(partOf(evidence())).toHaveTextContent(t('visibility.someEvidence'));
    await expect(main().getAllByText(t('visibility.someEvidence'))).toHaveLength(1);
  },
);
/** Not resolved now, so the note stands after the earlier evidence. */
export const ReopenedPartlyHidden = publicIn(
  PHONE,
  {
    value: { ...publicPage, earlierEvidence: publicRounds, notShown: { evidence: 'SOME' } },
    reader: 'guest',
  },
  async () => {
    await missing(t('complaint.evidence'));
    await expectInOrder(dates(), partOf(earlier()), text(t('visibility.someEvidence')));
  },
);

const gone = {
  ...{ status: 'error' as const, error: new ApiError(404, 'NOT_FOUND'), retry: () => undefined },
};
const followedIn = (size: Size): Story => ({
  parameters: size,
  render: () => (
    <ComplaintScreen
      value={gone}
      subscription={null}
      onJoin={() => Promise.resolve()}
      followed={ready(followed)}
    />
  ),
  play: async () => {
    const reason = t('complaint.rejectionReason', { reason: followed.reason.name[locale] });
    const rejectedOn = t('visibility.rejectedOn', { date: day(followed.rejectedAt) });
    const parts = [
      t('complaint.page'),
      t('complaint.status.REJECTED'),
      reason,
      t('report.category'),
      followed.category.name[locale],
      submitted(),
      rejectedOn,
      t('visibility.leaving'),
      t('complaint.leave'),
    ];
    await expectInOrder(...parts.map(text));
    await expect(screen.getByRole('main')).toHaveTextContent(parts.join(''), {
      normalizeWhitespace: false,
    });
    await expectColumn(size);
  },
});
/** AC-04 HIS-07: this and nothing else. */
export const FollowedOnPhone = followedIn(PHONE);
export const FollowedOnComputer = followedIn(COMPUTER);

const unread = { files: [], evidence: [], filesUnavailable: true };
async function expectUnderStatus(status: string) {
  const note = text(t('complaint.filesUnavailable'));
  await expectInOrder(text(status), note, facts());
}
/** AC-04 */
export const OwnFilesUnavailable: Story = {
  render: () => <Own value={{ ...ownPage, ...unread }} />,
  play: () => expectUnderStatus(t('complaint.status.OPEN')),
};
export const PublicFilesUnavailable: Story = {
  render: () => <Public value={{ ...closedPage, ...unread }} reader="guest" />,
  play: () => expectUnderStatus(t('complaint.status.CLOSED')),
};

const LONG_NAME = {
  uk: 'Зовнішнє освітлення, світлофори та електромережі прибудинкових територій',
  en: 'Outdoor lighting, traffic lights and power lines of residential courtyards',
};
const reasonOf1000 = UNBROKEN.slice(0, 1000);
const round = (from: string, to: string) => ({
  ...{ closedAt: from, reopenedAt: to, files: [photo(), photo('#a7b77a'), video] },
  ...{ closingComment: reasonOf1000, reopenReason: reasonOf1000 },
});
const long: OwnComplaint = {
  ...{ ...done, description: UNBROKEN, descriptionHidden: true, closingComment: reasonOf1000 },
  category: { ...done.category, name: LONG_NAME },
  object: {
    ...done.object,
    title: LONG_NAME,
    districtName: LONG_NAME,
  },
  files: ['#7c9a92', '#a7b77a', '#334455', '#99aabb', '#aa9988'].map((colour) => ({
    ...{ ...photo(colour), status: 'READY' as const, isHidden: true },
  })),
  earlierEvidence: [
    round('2026-12-22T22:30:00Z', '2026-12-23T08:00:00Z'),
    round('2026-12-21T22:30:00Z', '2026-12-22T08:00:00Z'),
    round('2026-12-20T23:30:00Z', '2026-12-21T08:00:00Z'),
  ],
};
const EVERY_SIZE = {
  windows: [
    [320, 568],
    [360, 640],
    [320, 256],
    [1280, 800],
    [640, 400],
  ],
  focusAt: [[320, 256]],
} as const;
/** AC-NFR-03 */
export const LongResolved: Story = {
  parameters: EVERY_SIZE,
  render: () => <Own value={long} />,
};
export const LongRejected: Story = {
  parameters: EVERY_SIZE,
  render: () => (
    <Own
      value={{
        ...{ ...rejectedPage, earlierEvidence: long.earlierEvidence, description: UNBROKEN },
        rejection: { ...rejectedPage.rejection!, comment: reasonOf1000 },
      }}
    />
  ),
};
export const LongPublic: Story = {
  parameters: EVERY_SIZE,
  render: () => (
    <Public
      reader="follower"
      value={{
        ...{ ...closedPage, description: UNBROKEN, category: long.category, object: long.object },
        ...{ earlierEvidence: publicRounds, notShown: { evidence: 'SOME', content: 'FILES' } },
      }}
    />
  ),
};
export const FollowedAtEverySize: Story = {
  ...FollowedOnPhone,
  parameters: { ...PHONE, ...EVERY_SIZE },
};

/** A short clip made here, because no file belongs to the stories. */
async function recordClip(): Promise<string> {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const recorder = new MediaRecorder(canvas.captureStream(25));
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => parts.push(data);
  const stopped = new Promise((resolve) => (recorder.onstop = resolve));
  recorder.start();
  for (let frame = 0; frame < 25; frame += 1) {
    context.fillStyle = frame % 2 ? '#334' : '#7c9a92';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  recorder.stop();
  await stopped;
  return URL.createObjectURL(new Blob(parts, { type: recorder.mimeType }));
}
/** AC-NFR-04: a video goes on when the phone is turned. */
export const VideoGoesOn: Story = {
  parameters: {
    ...PHONE,
    turns: [
      [640, 360],
      [1280, 800],
      [360, 640],
    ],
  },
  loaders: [async () => ({ clip: await recordClip() })],
  render: (_args, { loaded }) => {
    const file = { url: String(loaded.clip), expiresAt: '2026-12-25T12:00:00Z' };
    return <Own value={{ ...done, evidence: [{ kind: 'VIDEO', file }] }} />;
  },
  play: async () => {
    const player = screen.getByLabelText<HTMLVideoElement>(t('complaint.video'));
    player.loop = true;
    player.muted = true;
    await player.play();
    await waitFor(() => expect(player.currentTime).toBeGreaterThan(0));
  },
};
