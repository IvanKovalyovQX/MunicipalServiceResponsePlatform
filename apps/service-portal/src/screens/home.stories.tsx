import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import {
  controller,
  executor,
  failsWith,
  inRouter,
  platformAdmin,
  portalAdmin,
  texts,
} from '../story-kit.tsx';
import { HomeScreen, NoAccessScreen } from './home-screen.tsx';

const nothing = () => undefined;

const meta: Meta<typeof HomeScreen> = {
  title: 'Portal/Home',
  component: HomeScreen,
  decorators: [inRouter],
  args: { onLanguage: nothing, onSignOut: () => Promise.resolve() },
};
export default meta;
type Story = StoryObj<typeof HomeScreen>;

const menuOf = (canvasElement: HTMLElement) =>
  within(within(canvasElement).getByRole('navigation'))
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'));

/** AC-46 */
export const Executor: Story = {
  args: { me: executor },
  play: async ({ canvasElement }) => {
    await expect(menuOf(canvasElement)).toEqual(['/']);
    await expect(within(canvasElement).getByText(/Електрослужба|Electrical service/)).toBeVisible();
  },
};
/** AC-63 */
export const Controller: Story = {
  args: { me: controller },
  play: async ({ canvasElement }) => {
    await expect(menuOf(canvasElement)).toEqual(['/']);
  },
};
export const PortalAdmin: Story = {
  args: { me: portalAdmin },
  play: async ({ canvasElement }) => {
    await expect(menuOf(canvasElement)).toEqual(['/', '/requests', '/staff']);
  },
};
/** AC-39: no city. */
export const PlatformAdmin: Story = {
  args: { me: platformAdmin },
  play: async ({ canvasElement, globals }) => {
    await expect(menuOf(canvasElement)).toEqual(['/', '/requests', '/staff']);
    const city = texts(globals)('portal.field.city');
    await expect(within(canvasElement).queryByText(city)).not.toBeInTheDocument();
  },
};
export const SignOutFailed: Story = {
  args: { me: executor, onSignOut: failsWith(503, 'SERVICE_UNAVAILABLE') },
  play: async ({ canvasElement, globals }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: texts(globals)('auth.signOut') }));
    await expect(await canvas.findByRole('alert')).toBeVisible();
  },
};
/** AC-63: the address was typed by hand. */
export const NoAccess: Story = {
  render: () => <NoAccessScreen me={controller} onLanguage={nothing} />,
};
