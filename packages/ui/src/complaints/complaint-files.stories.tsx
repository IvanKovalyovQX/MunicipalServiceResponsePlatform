import type { MediaFailure } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { ApiError } from '../http.ts';
import {
  args,
  dialog,
  EMPTY,
  goodPhoto,
  list,
  locale,
  onRemoveEarlier,
  onSubmit,
  picker,
  prepare,
  press,
  Report,
  send,
  t,
  WINDOWS,
  type Args,
} from './form-story-kit.tsx';
import { draftFile, earlier, ready, TYPED } from './story-data.ts';

const meta: Meta<Args> = {
  title: 'UI/Complaint files',
  render: (values) => <Report {...values} />,
  args,
  beforeEach: prepare,
};
export default meta;
type Story = StoryObj<Args>;

const REASONS: MediaFailure[] = [
  ...(['TOO_LARGE', 'UNSUPPORTED_FORMAT', 'TOO_LONG'] as const),
  ...(['DAMAGED', 'UNSAFE', 'PROCESSING_FAILED'] as const),
];
/** AC-62: every state of a file in words, also with a long name. */
export const FileStates: Story = {
  parameters: { window: true, forced: true, windows: WINDOWS },
  args: {
    files: [
      goodPhoto,
      draftFile('0'.repeat(196) + '.jpg', { status: 'UPLOADING', percent: 45 }),
      draftFile('clip.mov', { status: 'PROCESSING' }, 'VIDEO'),
      draftFile('slow.mov', { status: 'PROCESSING', isStalled: true }, 'VIDEO'),
      draftFile('broken.jpg', { status: 'UPLOAD_FAILED', isFull: false }),
      draftFile('full.jpg', { status: 'UPLOAD_FAILED', isFull: true }),
      ...REASONS.map((reason) => ({
        ...draftFile(`${reason}.jpg`, { status: 'FAILED', reason }),
      })),
    ],
  },
  play: async () => {
    const files = list(t('report.files'));
    for (const text of [
      t('report.state.ready'),
      t('report.state.uploading', { percent: 45 }),
      t('report.state.processing'),
      t('queue.stillProcessing'),
      t('report.state.uploadFailed'),
      t('report.noPlaces'),
      ...REASONS.map((reason) => t(`report.failure.${reason}`)),
    ]) {
      await expect(files.getByText(text)).toBeInTheDocument();
    }
    await expect(files.getAllByRole('button', { name: t('report.tryAgain') })).toHaveLength(2);
  },
};

const file = (name: string, type: string, size = 10) => {
  const made = new File(['0'.repeat(10)], name, { type });
  Object.defineProperty(made, 'size', { value: size });
  return made;
};
/** AC-62 CMP-04: refused at once by name. The text and the good photo stay. */
export const RefusedAtOnce: Story = {
  args: { files: [goodPhoto, draftFile('clip.mov', { status: 'READY' }, 'VIDEO')] },
  play: async () => {
    const photos = ['2', '3', '4', '5'].map((name) => file(`${name}.jpg`, 'image/jpeg'));
    await userEvent.upload(
      picker(),
      [
        ...photos,
        file('large.jpg', 'image/jpeg', 10_485_761),
        file('paper.pdf', 'application/pdf'),
        file('sixth.jpg', 'image/jpeg'),
        file('second.mp4', 'video/mp4'),
      ],
      { applyAccept: false },
    );
    const alert = dialog().getByRole('alert');
    for (const text of [
      `large.jpg: ${t('report.failure.TOO_LARGE')}`,
      `paper.pdf: ${t('report.failure.UNSUPPORTED_FORMAT')}`,
      t('report.tooMany', { name: 'sixth.jpg' }),
      t('report.tooMany', { name: 'second.mp4' }),
    ]) {
      await expect(alert).toHaveTextContent(text);
    }
    await expect(list(t('report.files')).getAllByRole('listitem')).toHaveLength(6);
    await expect(dialog().getByRole('textbox')).toHaveValue(TYPED);
  },
};

/** AC-62: one failed file is named, and after removing it the complaint can be sent. */
export const OneFailedFile: Story = {
  args: {
    files: [goodPhoto, draftFile('broken.jpg', { status: 'FAILED', reason: 'DAMAGED' })],
  },
  play: async () => {
    await send();
    await expect(onSubmit).not.toHaveBeenCalled();
    await expect(picker()).toHaveFocus();
    await expect(picker()).toHaveAccessibleDescription(
      expect.stringContaining(t('report.error.fileFailed', { name: 'broken.jpg' })),
    );
    const row = within(list(t('report.files')).getAllByRole('listitem')[1]!);
    const remove = row.getByRole('button', { name: t('report.remove') });
    await expect(remove).toHaveAccessibleDescription('broken.jpg');
    await userEvent.click(remove);
    await expect(picker()).toHaveFocus();
    await send();
    await expect(onSubmit.mock.calls).toEqual([[[goodPhoto.id]]]);
  },
};

/** AC-63 */
export const Uploading: Story = {
  args: { files: [draftFile('slow.jpg', { status: 'UPLOADING', percent: 12 })] },
  play: async () => {
    await send();
    await expect(onSubmit).not.toHaveBeenCalled();
    await expect(picker()).toHaveAccessibleDescription(
      expect.stringContaining(t('report.error.fileUploading', { name: 'slow.jpg' })),
    );
    // Removing it is one of the two ways out: the message goes with it.
    await press(t('report.remove'));
    await expect(picker()).not.toHaveAccessibleDescription(expect.stringContaining('slow.jpg'));
  },
};
/** AC-63 D-02: processing does not hold the complaint up. */
export const ProcessingIsSent: Story = {
  args: { files: [draftFile('slow.jpg', { status: 'PROCESSING' })] },
  play: async () => {
    await send();
    await expect(onSubmit).toHaveBeenCalledOnce();
  },
};
/** AC-63 AC-NFR-05: the new state is announced. */
export const TryAgain: Story = {
  args: { files: [draftFile('broken.jpg', { status: 'UPLOAD_FAILED', isFull: false })] },
  play: async () => {
    const news = () =>
      dialog()
        .getAllByRole('status')
        .map(({ textContent }) => textContent);
    await expect(news()).toContain(`broken.jpg: ${t('report.state.uploadFailed')}`);
    await press(t('report.tryAgain'));
    await expect(dialog().getByText('broken.jpg')).toHaveFocus();
    await expect(news()).toContain(`broken.jpg: ${t('report.state.ready')}`);
    await send();
    await expect(onSubmit).toHaveBeenCalledOnce();
  },
};

/** AC-68 CMP-11 DF-11 */
export const EarlierFiles: Story = {
  args: {
    ...EMPTY,
    earlier: ready([
      earlier('here', 'READY'),
      earlier('broken', 'FAILED', { reason: 'UNSAFE' }),
      earlier('elsewhere', 'READY', { cityId: 'other' }),
      earlier('film', 'PROCESSING', { kind: 'VIDEO' }),
    ]),
  },
  play: async () => {
    const rows = list(t('report.earlier'))
      .getAllByRole('listitem')
      .map((row) => within(row));
    const [here, broken, elsewhere, film] = rows;
    const buttons = (row = here) =>
      row!.getAllByRole('button').map(({ textContent }) => textContent);
    const [add, remove] = [t('report.add'), t('report.remove')];
    await expect(buttons(here)).toEqual([add, remove]);
    await expect(buttons(broken)).toEqual([remove]);
    await expect(broken!.getByText(t('report.failure.UNSAFE'))).toBeVisible();
    await expect(buttons(elsewhere)).toEqual([remove]);
    await expect(elsewhere!.getByText(t('report.otherCity'))).toBeVisible();
    await expect(buttons(film)).toEqual([add, remove]);
    const time = locale() === 'en' ? '26 December at 00:15' : '26 грудня о 00:15';
    await expect(here!.getByText(t('report.expires', { time }))).toBeVisible();

    await userEvent.click(here!.getByRole('button', { name: add }));
    await expect(
      list(t('report.files')).getByText(t('complaint.photo', { number: 1, total: 1 })),
    ).toBeVisible();
    await userEvent.click(broken!.getByRole('button', { name: remove }));
    await expect(onRemoveEarlier.mock.calls[0]?.[0].id).toBe('broken');
  },
};
export const EarlierFilesFailed: Story = {
  args: {
    earlier: { status: 'error', error: new ApiError(502, undefined), retry: () => undefined },
  },
  play: async () => {
    // The rest of the form works.
    await send();
    await expect(onSubmit).toHaveBeenCalledOnce();
  },
};
