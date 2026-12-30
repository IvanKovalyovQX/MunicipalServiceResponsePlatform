import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { LinkList } from './index.ts';

const links = Array.from({ length: 5 }, (_, index) => ({
  id: String(index),
  link: (
    <a href="#top" aria-current={index === 1 ? 'page' : undefined}>
      {`${index + 1} / 1024 / 2026-12-20`}
    </a>
  ),
}));
const meta: Meta<typeof LinkList> = {
  title: 'UI/Link list',
  component: LinkList,
  parameters: { forced: true },
  decorators: [
    (Story) => (
      <main>
        <Story />
      </main>
    ),
  ],
  args: { label: '1024', items: links },
};
export default meta;
type Story = StoryObj<typeof LinkList>;

export const List: Story = {};
/** stage1-look-admin AC-01 AC-02 AC-NFR-01: links that look like tabs, and wrap on a phone. */
export const AsTabs: Story = {
  args: { tabs: true },
  parameters: { windowSize: { width: 360, height: 640 } },
  play: async ({ canvasElement }) => {
    const all = within(canvasElement).getAllByRole('link');
    const tops = new Set(all.map((link) => link.getBoundingClientRect().top));
    await expect(tops.size).toBeGreaterThan(1);
    for (const link of all) {
      const { right, height } = link.getBoundingClientRect();
      await expect(right).toBeLessThanOrEqual(window.innerWidth);
      await expect(height).toBeGreaterThanOrEqual(44);
    }
    await expect(within(canvasElement).queryByRole('tab')).toBeNull();
  },
};
