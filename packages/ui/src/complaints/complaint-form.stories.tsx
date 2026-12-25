import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, within } from 'storybook/test';
import { ApiError } from '../http.ts';
import { DiscardDialog } from './complaint-form.tsx';
import {
  args,
  dialog,
  EMPTY,
  filled,
  goodPhoto,
  list,
  locale,
  onChange,
  onSubmit,
  picker,
  prepare,
  Report,
  send,
  t,
  type Args,
} from './form-story-kit.tsx';
import { closedCategory, roads, similar, TYPED } from './story-data.ts';

const meta: Meta<Args> = {
  title: 'UI/Complaint form',
  render: (values) => <Report {...values} />,
  args,
  beforeEach: prepare,
};
export default meta;
type Story = StoryObj<Args>;

/** stage1-complaints AC-61: only categories that can be used, each with its examples. */
export const Empty: Story = {
  args: EMPTY,
  play: async () => {
    const options = dialog().getAllByRole('radio');
    await expect(options).toHaveLength(2);
    await expect(options[0]).toHaveAccessibleName(
      `${roads.name[locale()]} ${roads.examples[locale()]}`,
    );
    await expect(
      dialog().getByText(
        t('report.limits', {
          ...{ photos: 5, photoMb: 10, videos: 1, videoMb: 100 },
        }),
      ),
    ).toBeVisible();
  },
};

/** AC-61 CMP-02 DF-02 */
export const FieldErrors: Story = {
  args: EMPTY,
  play: async () => {
    await send();
    const first = dialog().getAllByRole('radio')[0];
    await expect(first).toHaveFocus();
    await expect(first).toHaveAccessibleDescription(t('report.error.category'));
    await expect(picker()).toHaveAccessibleDescription(
      expect.stringContaining(t('report.error.files')),
    );
    await userEvent.click(first!);
    const text = dialog().getByRole('textbox', { name: t('report.description') });
    await userEvent.type(text, '123456789');
    await send();
    await expect(text).toHaveFocus();
    await expect(text).toHaveAccessibleDescription(
      expect.stringContaining(t('report.error.description')),
    );
    await expect(text).toHaveAccessibleDescription(
      expect.stringContaining(t('report.counter', { number: 9 })),
    );
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};

/** Has to be sent as it is: the ID of the file, once. */
export const Sent: Story = {
  play: async () => {
    await send();
    await expect(onSubmit.mock.calls).toEqual([[[goodPhoto.id]]]);
  },
};

/** AC-64 AC-74: a second click while it is being sent does nothing. */
export const Submitting: Story = {
  play: async () => {
    onSubmit.mockImplementation(() => new Promise(() => undefined));
    await send();
    const button = dialog().getByRole('button', { name: t('report.sending') });
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.dblClick(button);
    await expect(onSubmit).toHaveBeenCalledOnce();
  },
};

const failsWith = (error: Error, text: () => string): Story => ({
  play: async () => {
    onSubmit.mockImplementation(() => Promise.reject(error));
    await send();
    const alert = await dialog().findByRole('alert');
    await expect(alert).toHaveTextContent(text());
    await expect(alert).toHaveFocus();
    await expect(dialog().getByRole('textbox')).toHaveValue(TYPED);
    await expect(dialog().getByText('good.jpg')).toBeInTheDocument();
  },
});
export const ServiceDown = failsWith(new ApiError(502, 'UPSTREAM_UNAVAILABLE'), () =>
  t('report.error.serviceDown'),
);
export const SessionEnded = failsWith(new ApiError(401, 'UNAUTHENTICATED'), () =>
  t('problem.sessionEnded'),
);

export const NoCategories: Story = {
  args: { categories: [closedCategory] },
  play: async () => {
    await expect(dialog().getByText(t('report.error.noCategories'))).toBeVisible();
    await expect(dialog().queryByRole('button', { name: t('report.send') })).toBeNull();
  },
};

/** AC-69 CMP-05 CMP-06 DF-12 */
export const Similar: Story = {
  args: {
    value: { ...filled, categoryId: '' },
    similar: [similar, { ...similar, id: 'mine', own: true, status: 'IN_PROGRESS' }],
  },
  play: async () => {
    await expect(dialog().queryByRole('list', { name: t('complaint.active') })).toBeNull();
    const [first, second] = dialog().getAllByRole('radio');
    await userEvent.click(first!);
    const [other, mine] = list(t('complaint.active')).getAllByRole('listitem');
    await expect(mine).toHaveTextContent(t('complaint.own'));
    await expect(within(mine!).queryByRole('button')).toBeNull();
    const button = within(other!).getByRole('button', { name: t('complaint.join') });
    await userEvent.click(button);
    await expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'similar' }),
      true,
    );
    await expect(within(other!).getByText(t('complaint.joined'))).toBeVisible();
    await expect(button).toHaveAccessibleName(t('complaint.leave'));
    await expect(button).toHaveFocus();
    await userEvent.click(button);
    await expect(button).toHaveAccessibleName(t('complaint.join'));
    onChange.mockImplementation(() => Promise.reject(new ApiError(409, 'CONFLICT')));
    await userEvent.click(button);
    await expect(within(other!).getByRole('alert')).toHaveTextContent(t('complaint.notActive'));
    await userEvent.click(second!);
    await expect(dialog().queryByRole('list', { name: t('complaint.active') })).toBeNull();
    await userEvent.click(first!);
    await send();
    await expect(onSubmit).toHaveBeenCalledOnce();
  },
};

const [onKeep, onDiscard] = [fn(), fn()];
/** AC-66 */
export const DiscardQuestion: Story = {
  render: () => <DiscardDialog onKeep={onKeep} onDiscard={onDiscard} />,
  play: async () => {
    onKeep.mockClear();
    const question = screen.getByRole('alertdialog', { name: t('report.discardTitle') });
    await expect(question).toHaveAccessibleDescription(t('report.discardText'));
    await expect(within(question).getByRole('button', { name: t('report.keep') })).toHaveFocus();
  },
};
