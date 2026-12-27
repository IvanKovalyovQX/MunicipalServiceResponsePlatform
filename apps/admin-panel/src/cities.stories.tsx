import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApiError } from '@msrp/ui/http';
import { expect, fn, userEvent, within } from 'storybook/test';
import { CitiesScreen } from './screens/cities-screen.tsx';
import { cityA, cityB, expectHelp, inPanel, person, ready, texts } from './story-kit.tsx';

const retry = fn();
const meta: Meta<typeof CitiesScreen> = {
  title: 'Admin/Cities',
  component: CitiesScreen,
  decorators: [inPanel],
  parameters: { help: 'header' },
  afterEach: expectHelp,
  args: { person, cities: ready([cityA, cityB]) },
};
export default meta;
type Story = StoryObj<typeof CitiesScreen>;

/** AC-03(a). */
export const Several: Story = {
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const list = within(canvasElement).getByRole('navigation', { name: t('cities') });
    const links = within(list).getAllByRole('link');
    await expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/cities/${cityB.id}`,
      `/cities/${cityA.id}`,
    ]);
  },
};
/** Also with one city its page is reached from here. */
export const One: Story = {
  args: { cities: ready([cityA]) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('navigation')).toBeVisible();
  },
};
export const Loading: Story = { args: { cities: { status: 'loading' } } };
export const None: Story = {
  args: { cities: ready([]) },
  play: async ({ canvasElement, globals }) => {
    await expect(within(canvasElement).getByRole('status')).toHaveTextContent(
      texts(globals)('admin.noCities'),
    );
  },
};
export const Failed: Story = {
  args: { cities: { status: 'error', error: new ApiError(502, 'UPSTREAM_UNAVAILABLE'), retry } },
  play: async ({ canvasElement, globals }) => {
    retry.mockClear();
    const name = texts(globals)('state.retry');
    await userEvent.click(within(canvasElement).getByRole('button', { name }));
    await expect(retry).toHaveBeenCalledOnce();
  },
};
