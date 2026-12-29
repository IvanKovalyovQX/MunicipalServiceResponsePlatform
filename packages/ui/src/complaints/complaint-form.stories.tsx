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
  WINDOWS,
  type Args,
} from './form-story-kit.tsx';
import { closedCategory, earlier, ready, roads, similar, TYPED, UNBROKEN } from './story-data.ts';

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

const boxOf = (element: Element) => element.getBoundingClientRect();
/** stage1-look-object AC-05: the place, the order and the rows of the form. */
const shape = (width: number, height: number): Story => ({
  parameters: {
    windowSize: { width, height },
    ...{ window: true, forced: true, windows: WINDOWS },
    focusAt: [
      [1280, 800],
      [360, 640],
      [360, 480],
    ],
  },
  args: {
    value: { ...filled, description: UNBROKEN },
    earlier: ready([earlier('one', 'READY')]),
    similar: [similar, { ...similar, id: 'other' }],
  },
  play: async () => {
    const root = screen.getByRole('dialog');
    const isPhone = width < 768;
    const { left, top, right, bottom } = boxOf(root);
    await expect([left, top, right, bottom]).toEqual([0, 0, isPhone ? width : 408, height]);
    const title = dialog().getByRole('heading', { level: 2 });
    const close = dialog().getByRole('button', { name: t('common.close') });
    await expect(boxOf(close).top).toBe(boxOf(title).top);
    await expect(boxOf(close).left).toBeGreaterThanOrEqual(boxOf(title).right);
    const button = dialog().getByRole('button', { name: t('report.send') });
    const text = dialog().getByRole('textbox');
    const parts = [
      ...[title.parentElement!, dialog().getByTestId('object')],
      dialog().getByRole('group', { name: t('report.category') }),
      dialog().getByRole('heading', { name: t('complaint.active') }).parentElement!,
      ...[text.parentElement!, dialog().getByRole('group', { name: t('report.files') })],
      dialog().getByRole('heading', { name: t('report.earlier') }).parentElement!,
      button.parentElement!,
    ];
    for (const [index, part] of parts.slice(1).entries())
      await expect(boxOf(part).top - boxOf(parts[index]!).bottom).toBeGreaterThanOrEqual(24);
    // The last control, and it scrolls with the rest.
    await expect([...root.querySelectorAll('a, button, input, textarea')].at(-1)).toBe(button);
    const before = boxOf(button).top;
    root.scrollBy(0, 100);
    await expect(Math.round(before - boxOf(button).top)).toBe(100);
    root.scrollTo(0, 0);

    const { paddingLeft, paddingRight } = getComputedStyle(root);
    const space = Number.parseFloat(paddingLeft) + Number.parseFloat(paddingRight);
    const choice = picker().closest('label')!;
    for (const wide of [button, choice]) {
      if (isPhone) await expect(boxOf(wide).width).toBe(root.clientWidth - space);
      else await expect(boxOf(wide).width).toBeLessThan(root.clientWidth - space);
    }
    const radios = dialog().getAllByRole<HTMLInputElement>('radio');
    const rows = radios.map((radio) => radio.closest('label')!);
    for (const row of rows) await expect(boxOf(row).height).toBeGreaterThanOrEqual(44);
    const edges = () =>
      rows.map((row) => {
        const { borderTopWidth, borderTopColor } = getComputedStyle(row);
        return `${borderTopWidth} ${borderTopColor}`;
      });
    const [plain, thick] = ['1px rgb(111, 131, 138)', '2px rgb(11, 92, 102)'];
    await expect(edges()).toEqual([thick, plain]);
    // A tap at the far end of the row.
    const row = rows[1]!;
    row.scrollIntoView({ block: 'center' });
    const box = boxOf(row);
    const height0 = box.height;
    const hit = document.elementFromPoint(box.right - 8, box.top + box.height / 2);
    await userEvent.click(hit!);
    await expect(radios[1]).toBeChecked();
    await expect(edges()).toEqual([plain, thick]);
    await expect(boxOf(row).height).toBe(height0);
    await userEvent.click(radios[0]!);
    root.scrollTo(0, 0);
  },
});
export const ShapeOnPhone = shape(360, 640);
export const ShapeOnComputer = shape(1280, 800);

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
