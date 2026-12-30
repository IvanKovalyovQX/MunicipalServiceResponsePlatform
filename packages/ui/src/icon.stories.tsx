import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Icon } from './icon.tsx';

const NAMES = [
  ...(['pin', 'clock', 'tool', 'check', 'cross', 'list', 'person', 'chevron'] as const),
  'bars',
] as const;

const meta: Meta = { title: 'UI/Icon' };
export default meta;

/** Every icon is drawn in the colour of its text, and is silent: a word always stands beside it. */
export const AllIcons: StoryObj = {
  render: () => (
    <main style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: 16 }}>
      {NAMES.map((name) => (
        <Icon key={name} name={name} />
      ))}
    </main>
  ),
  play: async ({ canvasElement }) => {
    const icons = [...canvasElement.querySelectorAll('svg')];
    await expect(icons.map((icon) => icon.dataset.icon)).toEqual([...NAMES]);
    for (const icon of icons) {
      await expect(icon).toBeVisible();
      await expect(icon).toHaveAttribute('aria-hidden', 'true');
      await expect(getComputedStyle(icon).stroke).toBe(getComputedStyle(document.body).color);
    }
  },
};
