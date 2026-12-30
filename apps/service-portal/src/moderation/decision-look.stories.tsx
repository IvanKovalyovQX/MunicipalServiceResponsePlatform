import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { photo, portrait, UNBROKEN } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import { expectInOrder } from '../complaints/card-story-kit.tsx';
import {
  fakeServer,
  mine,
  page,
  Pages,
  setLanguage,
  staffFile,
  text as t,
  waiting,
  type FakeServer,
} from '../complaints/story-kit.tsx';
import { COMPUTER, PHONE, portalAdmin, SIZES } from '../story-kit.tsx';

/** stage1-look-decisions: rows, pictures and widths of the block that says what the public sees. */
let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Moderation decision look',
  component: Pages,
  parameters: { header: true, forced: true, windows: SIZES },
  beforeEach: ({ globals }) => void setLanguage(globals),
  args: { me: portalAdmin },
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe }>;
const prepare = (card: StaffComplaint) => () => {
  server = fakeServer(card);
};
const resolved: StaffComplaint = {
  ...{ ...mine, canModerate: true, actions: [], status: 'CLOSED' },
  closedAt: '2026-12-24T10:00:00Z',
  files: [staffFile('f1', {}, portrait), staffFile('f2')],
  evidence: [staffFile('e1', {}, photo('#a7b77a'))],
};
const form = async () => page().findByRole('form', { name: t('moderation.title') });
const rows = (place: Element) => [...place.querySelectorAll<HTMLElement>('[data-row]')];
const boxOf = (element: Element) => element.getBoundingClientRect();

const showsRows = (size: typeof PHONE | typeof COMPUTER): Story => ({
  parameters: size,
  beforeEach: prepare(resolved),
  play: async () => {
    const place = await form();
    const own = within(place);
    const [text, ...files] = rows(place);
    await expect(files).toHaveLength(3);
    const hide = { name: t('moderation.HIDE') };
    await userEvent.click(within(files[2]!).getByRole('radio', hide));
    const title = (name: string) => own.getByRole('heading', { level: 3, name });
    await expectInOrder(
      page().getByRole('heading', { level: 2, name: t('moderation.title') }),
      text!,
      title(t('queue.label.files')),
      files[0]!,
      files[1]!,
      title(t('queue.label.evidence')),
      files[2]!,
      own.getByText(t('moderation.oldLinks')),
      own.getByRole('textbox'),
      own.getByRole('button', { name: t('moderation.save') }),
    );
    const isWide = innerWidth > 480;
    const block = place.closest('[data-moderation]')!;
    if (isWide) await expect(boxOf(block).width).toBeGreaterThanOrEqual(480);
    for (const row of files) {
      await expect(getComputedStyle(row).borderTopWidth).toBe('1px');
      const picture = row.querySelector('img')!;
      const { width, height, right, bottom } = boxOf(picture);
      await expect([width, height]).toEqual([160, 120]);
      await expect(getComputedStyle(picture).objectFit).toBe('contain');
      const choice = boxOf(within(row).getByRole('group'));
      if (isWide) await expect(choice.left).toBeGreaterThanOrEqual(right);
      else await expect(choice.top).toBeGreaterThanOrEqual(bottom);
    }
    await userEvent.click(own.getByRole('button', { name: t('moderation.showAll') }));
    await expect(server.port.moderate).not.toHaveBeenCalled();
  },
});
/** AC-05 PRV-04 */
export const RowsOnComputer = showsRows(COMPUTER);
export const RowsOnPhone = showsRows(PHONE);

/** AC-05: no empty box, and no subheading over nothing. */
export const NoPreview: Story = {
  beforeEach: prepare({
    ...{ ...waiting, canModerate: true },
    files: [{ id: 'f1', kind: 'PHOTO', status: 'READY', isHidden: false }],
  }),
  play: async () => {
    const place = await form();
    await expect(rows(place)).toHaveLength(2);
    await expect(place.querySelector('img')).toBeNull();
    const headings = within(place).getAllByRole('heading');
    await expect(headings.map(({ textContent }) => textContent)).toEqual([t('queue.label.files')]);
    for (const row of rows(place)) await expect(row.childElementCount).toBe(1);
  },
};

const comment = async () => within(await form()).findByRole('textbox');
const evidenceChoice = async () =>
  within(rows(await form()).at(-1)!).getByRole('radio', { name: t('moderation.HIDE') });
/** AC-06: left half-way, and still there. */
export const LeftAndBack: Story = {
  beforeEach: prepare(resolved),
  play: async () => {
    await userEvent.click(await evidenceChoice());
    await userEvent.type(await comment(), '444 / 4');
    await userEvent.click(page().getByRole('link', { name: t('queue.card.back') }));
    await waitFor(() => expect(page().getByRole('table')).toBeVisible());
    await userEvent.click(page().getByRole('link', { name: /1024/ }));
    await waitFor(async () => expect(await comment()).toHaveValue('444 / 4'));
    await expect(await evidenceChoice()).toBeChecked();
    await expect(server.port.moderate).not.toHaveBeenCalled();
  },
};

/** AC-NFR-02 */
export const LongData: Story = {
  parameters: {
    turns: [
      [1023, 800],
      [1024, 768],
      [360, 640],
      [1280, 720],
    ],
  },
  beforeEach: prepare({ ...resolved, description: UNBROKEN }),
  play: async () => {
    await userEvent.click(await evidenceChoice());
    await fireEvent.change(await comment(), { target: { value: UNBROKEN.slice(0, 1000) } });
  },
};
