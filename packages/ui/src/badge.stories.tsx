import type { ComplaintStatus } from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { StatusBadge } from './complaints/index.ts';
import { Actions, Badge } from './index.ts';

const meta: Meta = { title: 'UI/Badge' };
export default meta;
type Story = StoryObj;

const LOOKS: Record<ComplaintStatus, { icon: string; ink: string; ground: string }> = {
  OPEN: { icon: 'clock', ink: 'rgb(122, 74, 0)', ground: 'rgb(253, 240, 213)' },
  IN_PROGRESS: { icon: 'tool', ink: 'rgb(28, 75, 156)', ground: 'rgb(228, 237, 252)' },
  CLOSED: { icon: 'check', ink: 'rgb(27, 98, 56)', ground: 'rgb(224, 243, 230)' },
  REJECTED: { icon: 'cross', ink: 'rgb(155, 44, 28)', ground: 'rgb(251, 231, 227)' },
};
const STATUSES = Object.keys(LOOKS) as ComplaintStatus[];

/** AC-03: every status has a word, an icon and a colour of its own. */
export const Statuses: Story = {
  parameters: { forced: true },
  render: () => (
    <Actions>
      {STATUSES.map((status) => (
        <StatusBadge key={status} status={status} />
      ))}
    </Actions>
  ),
  play: async ({ canvasElement, globals }) => {
    const { t } = createI18n(toLocale(String(globals.locale)));
    for (const status of STATUSES) {
      const badge = within(canvasElement).getByText(t(`complaint.status.${status}`));
      const { icon, ink, ground } = LOOKS[status];
      const svg = badge.querySelector('svg');
      await expect(svg).toBeVisible();
      await expect(svg).toHaveAttribute('data-icon', icon);
      await expect(svg).toHaveAttribute('aria-hidden', 'true');
      await expect(getComputedStyle(badge)).toMatchObject({
        color: ink,
        backgroundColor: ground,
        fontSize: '14px',
        fontWeight: '700',
      });
    }
  },
};

/** stage1-look-admin AC-05: a mark that is neither good nor bad. */
export const Neutral: Story = {
  parameters: { forced: true },
  render: () => (
    <Badge tone="neutral" icon="eye">
      1024
    </Badge>
  ),
  play: async ({ canvasElement }) => {
    await expect(getComputedStyle(within(canvasElement).getByText('1024'))).toMatchObject({
      color: 'rgb(82, 102, 110)',
      backgroundColor: 'rgb(243, 245, 244)',
    });
  },
};
