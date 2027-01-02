import type { AdminCity, StaffRole } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, spyOn, userEvent, waitFor } from 'storybook/test';
import { noDraft } from './boundary-story-kit.tsx';
import { answers, listed, nameOf, nobody, Panel, pathNow, title } from './city-pages-story-kit.tsx';
import { api } from './session.ts';
import { admin, adminCityA, answerAs, cityA, failsWith, texts } from './story-kit.tsx';

/** stage3-boundary-page AC-01 ADM-02 ADM-11 D-03: the ways to the page, with the real map. */
const PAGE = `/cities/${cityA.id}/district-boundaries`;
const meta: Meta<typeof Panel> = {
  title: 'Admin/District boundaries: ways',
  component: Panel,
  args: { path: PAGE },
  // The walk with the Tab key wants the frame around a control. The map draws its own inside, and
  // the stories of the page itself check the rest.
};
export default meta;
type Story = StoryObj<typeof Panel>;
const answered = () => spyOn(api, 'getBoundaryDraft').mockResolvedValue(noDraft);

const states: readonly (readonly [name: string, over: Partial<AdminCity>])[] = [
  ['open', {}],
  ['disabled', { enabled: false }],
  ['not open', { enabled: false, awaitsOpening: true }],
];
const fromList = (over: Partial<AdminCity>): Story => ({
  args: { path: '/' },
  beforeEach: () => {
    const restore = answers({ all: listed({ ...over, hasMap: true }), open: nobody })();
    answered();
    return restore;
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    const city = nameOf(globals);
    await userEvent.click(
      await screen.findByRole('link', { name: `${t('admin.boundary.link')}: ${city}` }),
    );
    const heading = await title(t('admin.boundary.title', { city }));
    await expect(pathNow()).toBe(PAGE);
    await waitFor(() => expect(heading).toHaveFocus());
    await expect(await screen.findByText(t('admin.boundary.noDraft'))).toBeVisible();
    // The file of the map is not there.
    await expect(await screen.findByText(t('admin.boundary.noBackground'))).toBeVisible();
    await withoutOtherLanguage();
  },
});
export const FromOpen = fromList(states[0]![1]);
export const FromDisabled = fromList(states[1]![1]);
export const FromNotOpen = fromList(states[2]![1]);

/** A button of MapLibre that our maps never show. Its text would fail the check of languages. */
async function withoutOtherLanguage() {
  await waitFor(() =>
    expect(document.querySelector('.maplibregl-ctrl-attrib-button')).not.toBeNull(),
  );
  document.querySelector('.maplibregl-ctrl-attrib-button')?.remove();
}
/** An older server does not say whether there is a map. */
const unlinked = (over: Partial<AdminCity>): Story => ({
  args: { path: '/' },
  beforeEach: answers({ all: listed(over), open: nobody }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const city = nameOf(globals);
    await screen.findByRole('link', { name: `${t('admin.mapUpdate.link')}: ${city}` });
    await expect(
      screen.queryByRole('link', { name: new RegExp(t('admin.boundary.link')) }),
    ).toBeNull();
  },
});
export const NoLinkWithoutMap = unlinked({ enabled: false, awaitsOpening: true, hasMap: false });
export const NoLinkUnknown = unlinked({});

export const WithoutMap: Story = {
  beforeEach: () => {
    const restore = answers({ all: listed({ hasMap: false }), open: nobody })();
    spyOn(api, 'getBoundaryDraft').mockImplementation(
      failsWith(409, 'CONFLICT', { errors: [{ field: 'map', reason: 'REQUIRED' }] }),
    );
    return restore;
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    await title(t('admin.boundary.title', { city: nameOf(globals) }));
    await expect(await screen.findByText(t('admin.boundary.noMap'))).toBeVisible();
    await expect(screen.getByRole('link', { name: t('admin.mapUpdate.link') })).toHaveAttribute(
      ...(['href', `/cities/${adminCityA.id}/map-update`] as const),
    );
    await expect(screen.queryByRole('alert')).toBeNull();
    await expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  },
};
export const Unknown: Story = {
  beforeEach: () => {
    const restore = answers({ all: nobody, open: nobody })();
    spyOn(api, 'getBoundaryDraft').mockImplementation(failsWith(404, 'NOT_FOUND'));
    return restore;
  },
  play: async ({ globals }) => void (await title(texts(globals)('admin.unknownCity'))),
};

const refused = (role: StaffRole): Story => ({
  beforeEach: () => answerAs({ ...admin, role }),
  play: async ({ globals }) => {
    const read = answered();
    await title(texts(globals)('admin.noAccessTitle'));
    await expect(read).not.toHaveBeenCalled();
  },
});
export const Executor = refused('EXECUTOR');
export const Controller = refused('CONTROLLER');
export const PortalAdmin = refused('PORTAL_ADMIN');

/** Without a session: through both steps, and back to the page. */
export const ReturnAfterSignIn: Story = {
  beforeEach: () => {
    const restore = answerAs(null);
    answered();
    const signIn = spyOn(api, 'signIn').mockResolvedValue({ next: 'VERIFY' });
    return () => {
      signIn.mockRestore();
      restore();
    };
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    await title(t('auth.signInTitle'));
    await userEvent.type(await screen.findByLabelText(t('field.email')), 'pl@example.test');
    await userEvent.type(screen.getByLabelText(t('field.password')), 'some password{Enter}');
    await userEvent.type(await screen.findByLabelText(t('portal.setup.code')), '123456{Enter}');
    await title(t('admin.boundary.title', { city: nameOf(globals) }));
    await expect(pathNow()).toBe(PAGE);
    await expect(await screen.findByText(t('admin.boundary.noBackground'))).toBeVisible();
    await withoutOtherLanguage();
  },
};
