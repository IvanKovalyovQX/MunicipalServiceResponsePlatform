import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import {
  controller,
  executor,
  expectHelp,
  failsWith,
  inRouter,
  platformAdmin,
  portalAdmin,
  texts,
  unchecked,
  withInactive,
  withUnknown,
} from '../story-kit.tsx';
import { HomeScreen, NoAccessScreen } from './home-screen.tsx';

const LISTS = ['/complaints', '/complaints/unrouted'];
const nothing = () => undefined;

const meta: Meta<typeof HomeScreen> = {
  title: 'Portal/Home',
  component: HomeScreen,
  parameters: { windows: [[1024, 768]] },
  decorators: [inRouter],
  args: { onLanguage: nothing, onSignOut: () => Promise.resolve() },
  afterEach: ({ globals }) => expectHelp(globals),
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
    await expect(menuOf(canvasElement)).toEqual(['/', '/complaints', '/help']);
    await expect(within(canvasElement).getByText(/Електрослужба|Electrical service/)).toBeVisible();
  },
};
const unitLines = (canvasElement: HTMLElement, label: string) =>
  within(within(canvasElement).getByText(label).parentElement!)
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent);

/** stage1-catalog AC-18, AC-NFR-04 */
export const ExecutorWithInactiveUnit: Story = {
  args: { me: { ...executor, units: withInactive } },
  play: async ({ canvasElement, globals }) => {
    const isUk = globals.locale !== 'en';
    await expect(unitLines(canvasElement, texts(globals)('portal.field.units'))).toEqual(
      isUk
        ? ['Електрослужба, Західний район', 'Дорожня служба, Східний район (неактивний)']
        : ['Electrical service, West District', 'Road service, East District (inactive)'],
    );
  },
};
/** stage1-catalog AC-25 */
export const ExecutorWithUnknownUnits: Story = {
  args: { me: { ...executor, units: withUnknown } },
  play: async ({ canvasElement, globals }) => {
    const isUk = globals.locale !== 'en';
    const lines = unitLines(canvasElement, texts(globals)('portal.field.units'));
    await expect(lines.slice(1)).toEqual(
      isUk
        ? ['Невідомий підрозділ 1 (неактивний)', 'Невідомий підрозділ 2 (неактивний)']
        : ['Unknown unit 1 (inactive)', 'Unknown unit 2 (inactive)'],
    );
  },
};
/** stage1-catalog AC-26 */
export const ExecutorUnitsNotLoaded: Story = {
  args: { me: { ...executor, units: unchecked } },
  play: async ({ canvasElement, globals }) => {
    const text = texts(globals)('portal.field.unitsUnknown');
    await expect(within(canvasElement).getByText(text)).toBeVisible();
  },
};
/** AC-63 */
export const Controller: Story = {
  args: { me: controller },
  play: async ({ canvasElement }) => {
    await expect(menuOf(canvasElement)).toEqual(['/', ...LISTS, '/statistics', '/help']);
  },
};
export const PortalAdmin: Story = {
  args: { me: portalAdmin },
  play: async ({ canvasElement }) => {
    await expect(menuOf(canvasElement)).toEqual([
      ...['/', ...LISTS, '/moderation', '/requests', '/staff', '/statistics', '/help'],
    ]);
  },
};
/** AC-39: no city. */
export const PlatformAdmin: Story = {
  args: { me: platformAdmin },
  play: async ({ canvasElement, globals }) => {
    await expect(menuOf(canvasElement)).toEqual([
      '/',
      ...LISTS,
      '/requests',
      '/staff',
      '/statistics',
      '/help',
    ]);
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
  parameters: { card: false },
  render: () => <NoAccessScreen me={controller} onLanguage={nothing} />,
};
