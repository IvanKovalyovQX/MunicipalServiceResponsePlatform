import type { CityRef, StaffMe } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  adminOf,
  ALPHA,
  askedFor,
  BETA,
  DISABLED,
  LONG,
  off,
  on,
  serves,
  UNITS,
} from './disabled-city-kit.ts';
import { becomes, main, Portal, type Globals } from './portal-story-kit.tsx';
import { platformAdmin, SIZES, texts } from './story-kit.tsx';

/** stage3-disabled-city AC-07: no role with a city is saved in a disabled one. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Disabled city: forms',
  component: Portal,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const PATIENCE = { timeout: 8000 };
type Path = '/requests' | '/staff';

/** Opens the form of the executor, and gives the place where it is. */
async function open(path: Path, globals: Globals) {
  const t = texts(globals);
  const card = (await screen.findAllByRole('article', undefined, PATIENCE)).find((it) =>
    within(it).queryByText('Petro Koval'),
  )!;
  const opener = path === '/requests' ? 'portal.requests.review' : 'portal.staff.changeRole';
  await userEvent.click(within(card).getByRole('button', { name: t(opener) }));
  return within(path === '/requests' ? card : await screen.findByRole('dialog'));
}
type Form = Awaited<ReturnType<typeof open>>;
const cityField = (form: Form, globals: Globals) =>
  form.getByRole<HTMLSelectElement>('combobox', { name: texts(globals)('portal.field.city') });
const offered = (form: Form, globals: Globals) =>
  [...cityField(form, globals).options].filter(({ value }) => value !== '').map(({ text }) => text);
const save = (form: Form, path: Path, globals: Globals) =>
  form.getByRole('button', {
    name: texts(globals)(
      path === '/requests' ? 'portal.requests.approve' : 'portal.staff.saveRole',
    ),
  });
const unitGroup = (form: Form, globals: Globals) =>
  form.queryByRole('group', { name: new RegExp(texts(globals)('portal.field.units')) });

async function expectClosed(form: Form, path: Path, globals: Globals) {
  const t = texts(globals);
  await expect(form.getByText(t('portal.city.noRole'))).toBeVisible();
  const button = save(form, path, globals);
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toHaveAccessibleDescription(
    expect.stringContaining(t('portal.city.noRole')) as string,
  );
  await expect(unitGroup(form, globals)).toBeNull();
  await expect(form.queryByRole('alert')).toBeNull();
  await expect(form.queryByRole('button', { name: t('state.retry') })).toBeNull();
  await expect(askedFor(`/cities/${BETA.id}/units`)).toEqual([]);
  // Pressing it all the same sends nothing.
  await userEvent.click(button);
  await expect(askedFor('/decision')).toEqual([]);
  await expect(askedFor('/role')).toEqual([]);
}

const inCity = (path: Path, me: StaffMe, city: CityRef, play: Story['play']): Story => ({
  args: { path },
  beforeEach: serves(me, city),
  play,
});

const ofPortalAdmin = (path: Path) =>
  inCity(path, adminOf(off(BETA)), off(BETA), async ({ globals }) => {
    const form = await open(path, globals);
    await expect(offered(form, globals)).toEqual([DISABLED[toLocale(String(globals.locale))]]);
    await expectClosed(form, path, globals);
  });
export const ApprovalByPortalAdmin = ofPortalAdmin('/requests');
export const RoleByPortalAdmin = ofPortalAdmin('/staff');

/** The disabled city is there only as the present one. After an open one is chosen, it is saved. */
const ofPlatformAdmin = (path: Path) =>
  inCity(path, platformAdmin, off(BETA), async ({ globals }) => {
    const t = texts(globals);
    const locale = toLocale(String(globals.locale));
    const form = await open(path, globals);
    await waitFor(() =>
      expect(offered(form, globals)).toEqual([ALPHA.name[locale], DISABLED[locale]]),
    );
    await expect(cityField(form, globals)).toHaveValue(BETA.id);
    await expectClosed(form, path, globals);

    await userEvent.selectOptions(cityField(form, globals), ALPHA.id);
    await userEvent.click(
      await form.findByRole('checkbox', { name: UNITS[0]!.name[locale] }, PATIENCE),
    );
    await expect(form.queryByText(t('portal.city.noRole'))).toBeNull();
    await expect(save(form, path, globals)).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(save(form, path, globals));
    const sent = path === '/requests' ? '/decision' : '/role';
    await waitFor(() => expect(askedFor(sent)).toHaveLength(1));
  });
export const ApprovalByPlatformAdmin = ofPlatformAdmin('/requests');
export const RoleByPlatformAdmin = ofPlatformAdmin('/staff');

/** A role without a city does not depend on one. */
export const PlatformAdminRole = inCity('/staff', platformAdmin, off(BETA), async ({ globals }) => {
  const t = texts(globals);
  const form = await open('/staff', globals);
  await expectClosed(form, '/staff', globals);
  await userEvent.selectOptions(
    form.getByRole('combobox', { name: t('portal.field.role') }),
    'PLATFORM_ADMIN',
  );
  await expect(form.queryByText(t('portal.city.noRole'))).toBeNull();
  await expect(save(form, '/staff', globals)).not.toHaveAttribute('aria-disabled', 'true');
});

const ofOpenCity = (path: Path) =>
  inCity(path, platformAdmin, on(ALPHA), async ({ globals }) => {
    const form = await open(path, globals);
    await waitFor(() => expect(unitGroup(form, globals)).toBeVisible(), PATIENCE);
    await expect(offered(form, globals)).toEqual([ALPHA.name[toLocale(String(globals.locale))]]);
    await expect(form.queryByText(texts(globals)('portal.city.noRole'))).toBeNull();
  });
export const ApprovalInOpenCity = ofOpenCity('/requests');
export const RoleInOpenCity = ofOpenCity('/staff');

/** What needs no city stays. */
export const RejectStays = inCity(
  '/requests',
  adminOf(off(BETA)),
  off(BETA),
  async ({ globals }) => {
    const t = texts(globals);
    const form = await open('/requests', globals);
    await userEvent.click(form.getByRole('button', { name: t('portal.requests.reject') }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t('portal.requests.reject') }));
    await waitFor(() => expect(askedFor('/decision')).toHaveLength(1));
  },
);
export const AccountActionsStay = inCity(
  '/staff',
  adminOf(off(BETA)),
  off(BETA),
  async ({ globals }) => {
    const t = texts(globals);
    await screen.findAllByRole('article', undefined, PATIENCE);
    for (const [label, end] of [
      ['portal.staff.block', '/block'],
      ['portal.staff.unblock', '/unblock'],
      ['portal.staff.resetTwoFactor', '/2fa-reset'],
    ] as const) {
      const before = askedFor(end).length;
      await userEvent.click(main().getAllByRole('button', { name: t(label) })[0]!);
      const dialog = within(await screen.findByRole('dialog'));
      await userEvent.click(dialog.getByRole('button', { name: t(label) }));
      await waitFor(() => expect(askedFor(end)).toHaveLength(before + 1));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  },
);

/** A guest is offered open cities only, and from the public list. */
export const AccessRequestOfGuest: Story = {
  args: { path: '/request-access' },
  beforeEach: () => {
    const restore = serves(platformAdmin)();
    becomes('nobody');
    return restore;
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    const field = await screen.findByRole<HTMLSelectElement>(
      'combobox',
      { name: t('portal.field.city') },
      PATIENCE,
    );
    const names = [...field.options].filter(({ value }) => value !== '').map(({ text }) => text);
    await expect(names).toEqual([ALPHA.name[toLocale(String(globals.locale))]]);
    await expect(askedFor('/admin/cities')).toEqual([]);
  },
};

/** AC-NFR-03: the reason is read with the button, and every control is reached with the keyboard. */
const longName = (path: Path): Story => ({
  ...inCity(
    path,
    adminOf(off({ ...BETA, name: LONG })),
    off({ ...BETA, name: LONG }),
    async ({ globals }) => {
      const form = await open(path, globals);
      await expectClosed(form, path, globals);
      const button = save(form, path, globals);
      // From the first field on, as in a dialog the page behind is out of reach.
      form.getByRole('combobox', { name: texts(globals)('portal.field.role') }).focus();
      for (let step = 0; step < 40 && document.activeElement !== button; step++) {
        await userEvent.tab();
      }
      await expect(button).toHaveFocus();
      await expect(getComputedStyle(button).outlineStyle).not.toBe('none');
    },
  ),
  parameters: {
    ...{ header: true, forced: true, windows: SIZES, focusAt: [[1280, 640]] },
    ...(path === '/staff' && { window: true }),
  },
});
export const LongApproval = longName('/requests');
export const LongRole = longName('/staff');
