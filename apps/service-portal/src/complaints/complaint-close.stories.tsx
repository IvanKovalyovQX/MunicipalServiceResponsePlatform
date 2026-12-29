import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { limits, photo, TYPED } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  comment,
  fakeServer,
  form,
  ID,
  labelOf,
  lost,
  media,
  mine,
  openForm,
  page,
  Pages,
  refuse,
  sendForm,
  setLanguage,
  staffFile,
  text as t,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Complaint closing',
  component: Pages,
  parameters: { windows: [[1024, 768]] },
  beforeEach: ({ globals }) => void setLanguage(globals),
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe }>;
const prepare = (card: StaffComplaint, change?: (server: FakeServer) => void) => () => {
  server = fakeServer(card);
  change?.(server);
};
const image = (name: string, size = 3) => {
  const file = new File(['abc'], name, { type: 'image/jpeg' });
  if (size !== 3) Object.defineProperty(file, 'size', { value: size });
  return file;
};
const choose = (...files: File[]) =>
  userEvent.upload(form('close').getByLabelText<HTMLInputElement>(t('report.choose')), files, {
    applyAccept: false,
  });
const files = () => within(form('close').getByRole('list', { name: t('queue.label.evidence') }));
const send = () => form('close').getByRole('button', { name: labelOf('close') });
const expectUnavailable = async (reason: 'noFiles' | 'filesNotReady' | 'filesFailed') => {
  await waitFor(() => expect(send()).toHaveAccessibleDescription(t(`queue.error.${reason}`)));
  await expect(send()).toHaveAttribute('aria-disabled', 'true');
  await expect(form('close').getByText(t(`queue.error.${reason}`))).toBeVisible();
};
const closed: StaffComplaint = {
  ...{ ...mine, version: 3, status: 'CLOSED', closedAt: '2026-12-22T10:00:00Z', actions: [] },
  evidence: [staffFile('proof', {}, photo('#a7b77a'))],
};
const confirm = async () => {
  await sendForm('close');
  const asked = within(screen.getByRole('alertdialog'));
  await userEvent.click(asked.getByRole('button', { name: labelOf('close') }));
};

/** AC-58 LIF-05 B-13: only when every file is ready, and after asking. */
export const Close: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const stored = Promise.withResolvers<undefined>();
    server.port.store.mockImplementationOnce((_upload, _file, onProgress) => {
      onProgress(0.4);
      return stored.promise;
    });
    const processed = Promise.withResolvers<ReturnType<typeof server.port.item>>();
    server.port.completeUpload.mockImplementationOnce(() => processed.promise);
    await openForm('close');
    await expectUnavailable('noFiles');
    await choose(image('a.jpg'));
    await expect(
      await files().findByText(t('report.state.uploading', { percent: 40 })),
    ).toBeVisible();
    await expectUnavailable('filesNotReady');
    await userEvent.click(send());
    await expect(screen.queryByRole('alertdialog')).toBeNull();
    stored.resolve(undefined);
    processed.resolve(server.port.item('file-1', 'READY'));
    await waitFor(() => expect(send()).not.toHaveAttribute('aria-disabled'));
    await expect(server.port.createUpload.mock.calls[0]?.[0]).toMatchObject({
      kind: 'PHOTO',
      size: 3,
    });
    await sendForm('close');
    await expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      t('queue.confirmClose.text'),
    );
    const cancel = { name: t('common.cancel') };
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', cancel));
    await expect(send()).toHaveFocus();
    await expect(server.port.act).not.toHaveBeenCalled();
    await sendForm('close');
    server.port.act.mockImplementationOnce((id) => {
      server.state.card = closed;
      return Promise.resolve({ id, status: 'CLOSED', version: 3 });
    });
    const asked = within(screen.getByRole('alertdialog'));
    await userEvent.dblClick(asked.getByRole('button', { name: labelOf('close') }));
    const result = await page().findByText(t('queue.done.close'));
    await waitFor(() => expect(result).toHaveFocus());
    await expect(server.port.act).toHaveBeenCalledOnce();
    await expect(server.port.act).toHaveBeenCalledWith(ID, 'close', {
      ...{ version: 2, evidenceMediaIds: ['file-1'] },
    });
    await expect(
      await page().findByRole('list', { name: t('queue.label.evidence') }),
    ).toBeVisible();
    await expect(server.port.deleteMedia).not.toHaveBeenCalled();
  },
};

/** AC-59 CMP-04 AC-NFR-03: each problem names its file, and nothing else is lost. */
export const FilesWithProblems: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const { port } = server;
    await openForm('close');
    await userEvent.type(comment('close'), TYPED);
    await choose(image('large.jpg', 10_485_761), new File(['x'], 'paper.pdf'));
    const refused = await form('close').findByRole('alert');
    await expect(refused).toHaveTextContent(`large.jpg: ${t('report.failure.TOO_LARGE')}`);
    await expect(refused).toHaveTextContent(`paper.pdf: ${t('report.failure.UNSUPPORTED_FORMAT')}`);
    port.completeUpload.mockImplementationOnce((id) =>
      Promise.resolve({ ...port.item(id, 'FAILED'), reason: 'DAMAGED' }),
    );
    await choose(image('damaged.jpg'));
    await files().findByText(t('report.failure.DAMAGED'));
    port.store.mockImplementationOnce(lost);
    await choose(image('lost.jpg'));
    await files().findByText(t('report.state.uploadFailed'));
    await choose(image('good.jpg'));
    await files().findByText(t('report.state.ready'));
    await expectUnavailable('filesFailed');
    await userEvent.click(files().getByRole('button', { name: t('report.tryAgain') }));
    await expect(files().getByText('lost.jpg')).toHaveFocus();
    await waitFor(() => expect(files().getAllByText(t('report.state.ready'))).toHaveLength(2));
    const [first] = files().getAllByRole('button', { name: t('report.remove') });
    if (first) await userEvent.click(first);
    await expect(files().getByText('lost.jpg')).toHaveFocus();
    await expect(files().queryByText('damaged.jpg')).toBeNull();
    await expect(form('close').getByText(t('queue.fileRemoved'))).toBeInTheDocument();
    await expect(comment('close')).toHaveValue(TYPED);
    await expect(send()).not.toHaveAttribute('aria-disabled');
  },
};

/** AC-59 CMP-11: own files from before. */
export const EarlierFiles: Story = {
  beforeEach: prepare(mine, ({ port }) =>
    port.listMedia.mockImplementation(() => Promise.resolve([media('old-1'), media('old-2')])),
  ),
  play: async () => {
    const close = await openForm('close');
    const earlier = within(await close.findByRole('list', { name: t('report.earlier') }));
    const [first] = earlier.getAllByRole('button', { name: t('report.add') });
    if (first) await userEvent.click(first);
    await expect(await files().findByText(t('report.state.ready'))).toBeVisible();
    await userEvent.click(earlier.getByRole('button', { name: t('report.remove') }));
    await waitFor(() => expect(server.port.deleteMedia).toHaveBeenCalledOnce());
    await expect(server.port.deleteMedia).toHaveBeenCalledWith('old-2');
    // The section has gone with its last file, and the focus is not lost.
    await waitFor(() => expect(close.queryByText(t('report.earlier'))).toBeNull());
    await expect(document.activeElement).not.toBe(document.body);
    await expect(send()).not.toHaveAttribute('aria-disabled');
  },
};

/** AC-62 T-13: nobody asks about a file for ever. */
export const StillProcessing: Story = {
  beforeEach: prepare(mine, ({ port }) => {
    // Shorter than the first look, but long enough to ask when told to.
    port.giveUpMs = 1_000;
    port.completeUpload.mockImplementation((id) => Promise.resolve(port.item(id, 'PROCESSING')));
  }),
  play: async () => {
    await openForm('close');
    await choose(image('a.jpg'));
    const again = await files().findByRole(
      'button',
      { name: t('queue.checkAgain') },
      { timeout: 5_000 },
    );
    await expect(files().getByText(t('queue.stillProcessing'))).toBeVisible();
    await expect(server.port.getMedia).not.toHaveBeenCalled();
    await expectUnavailable('filesNotReady');
    await userEvent.click(again);
    await expect(files().getByText('a.jpg')).toHaveFocus();
    await waitFor(() => expect(files().getByText(t('report.state.ready'))).toBeVisible());
    await expect(server.port.getMedia).toHaveBeenCalledOnce();
    await expect(send()).not.toHaveAttribute('aria-disabled');
  },
};

/** spec 4.8: without the limits the server decides, and names the file it refuses. */
export const FileNoLongerThere: Story = {
  beforeEach: prepare(mine, ({ port }) =>
    port.getLimits.mockImplementation(() => refuse(404, 'NOT_FOUND')),
  ),
  play: async () => {
    const close = await openForm('close');
    await choose(image('a.jpg'), image('b.jpg'));
    await waitFor(() => expect(files().getAllByText(t('report.state.ready'))).toHaveLength(2));
    server.port.act.mockImplementationOnce(() =>
      refuse(404, 'NOT_FOUND', {
        errors: [{ field: 'evidenceMediaIds[1]', reason: 'FILE_UNAVAILABLE' }],
      }),
    );
    await confirm();
    const picker = close.getByLabelText(t('report.choose'));
    await waitFor(() => expect(picker).toHaveFocus());
    await expect(picker).toHaveAccessibleDescription(t('queue.error.fileGone', { name: 'b.jpg' }));
    await expect(picker).toBeInvalid();
    // It is about the file, not about the complaint.
    await expect(page().queryByText(t('queue.card.notFound'))).toBeNull();
    const [, second] = files().getAllByRole('button', { name: t('report.remove') });
    if (second) await userEvent.click(second);
    await expect(picker).not.toHaveAccessibleDescription();
    await expect(send()).not.toHaveAttribute('aria-disabled');
  },
};

/** stage1-admin-settings B-01 CMP-03: the limit was lowered while the form was open. */
export const LimitLowered: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const close = await openForm('close');
    await choose(image('a.jpg'), image('b.jpg'), new File(['abc'], 'c.mp4', { type: 'video/mp4' }));
    await waitFor(() => expect(files().getAllByText(t('report.state.ready'))).toHaveLength(3));
    server.port.getLimits.mockImplementation(() => Promise.resolve({ ...limits, maxPhotos: 1 }));
    server.port.act.mockImplementationOnce(() => refuse(422, 'MEDIA_LIMIT_EXCEEDED'));
    await confirm();
    const picker = close.getByLabelText(t('report.choose'));
    await waitFor(() => expect(picker).toHaveFocus());
    const present = t('report.limits', { photos: 1, photoMb: 10, videos: 1, videoMb: 100 });
    await expect(picker).toHaveAccessibleDescription(
      `${present} ${t('report.tooMany', { name: 'b.jpg' })}`,
    );
  },
};

/** AC-60 CMP-09: the same files and version again, also when closing is no longer offered. */
const repeats = (after: StaffComplaint | null): Story => ({
  beforeEach: prepare(mine),
  play: async () => {
    await openForm('close');
    await userEvent.type(comment('close'), TYPED);
    await choose(image('a.jpg'));
    await waitFor(() => expect(send()).not.toHaveAttribute('aria-disabled'));
    server.port.act.mockImplementationOnce(() => {
      server.state.card = after;
      return lost();
    });
    await confirm();
    const news = [...(after ? [] : [t('queue.card.notFound')]), t('queue.unconfirmed')];
    await waitFor(() =>
      expect(
        page()
          .getAllByRole('alert')
          .map((it) => it.textContent),
      ).toEqual(news),
    );
    await waitFor(() => expect(server.port.getComplaint).toHaveBeenCalledTimes(2));
    await expect(files().getByText('a.jpg')).toBeVisible();
    await confirm();
    await expect(await page().findByText(t('queue.done.close'))).toBeVisible();
    const [first, second] = server.port.act.mock.calls;
    await expect(second).toEqual(first);
    await expect(first?.[2]).toEqual({
      ...{ version: 2, evidenceMediaIds: ['file-1'], comment: TYPED },
    });
  },
});
export const CloseWithoutAnswer = repeats(closed);
export const CloseWithoutAnswerAndGone = repeats(null);
