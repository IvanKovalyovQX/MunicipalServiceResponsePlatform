import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { ALPHA, askedFor, list, LONG, refusal } from './disabled-city-kit.ts';
import { answers, becomes, main, Portal, type Globals } from './portal-story-kit.tsx';
import { queryClient } from './session.ts';
import { cityA, platformAdmin, SIZES, texts } from './story-kit.tsx';
import {
  adminOfWaiting,
  GAMMA,
  OFFERED,
  servesCities,
  servesUnits,
  servesWaiting,
  WAITING,
  WAITING_UNITS,
} from './waiting-city-kit.ts';

/** stage3-new-city-staff AC-09 D-01 D-02: roles in a city before it is opened. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Waiting city: forms',
  component: Portal,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const PATIENCE = { timeout: 8000 };
type Path = '/requests' | '/staff';
const PATHS = {
  '/requests': { opener: 'portal.requests.review', save: 'portal.requests.approve' },
  '/staff': { opener: 'portal.staff.changeRole', save: 'portal.staff.saveRole' },
} as const;
const SENT = { '/requests': '/decision', '/staff': '/role' } as const;

async function open(path: Path, globals: Globals) {
  const t = texts(globals);
  const card = (await screen.findAllByRole('article', undefined, PATIENCE)).find((it) =>
    within(it).queryByText('Petro Koval'),
  )!;
  await userEvent.click(within(card).getByRole('button', { name: t(PATHS[path].opener) }));
  const form = within(path === '/requests' ? card : await screen.findByRole('dialog'));
  const select = (name: 'city' | 'role') =>
    form.getByRole<HTMLSelectElement>('combobox', { name: t(`portal.field.${name}`) });
  return {
    ...{ t, form, locale: toLocale(String(globals.locale)) },
    city: () => select('city'),
    role: () => select('role'),
    cities: () =>
      [...select('city').options].filter(({ value }) => value !== '').map(({ text }) => text),
    units: () => form.queryAllByRole('checkbox').map((box) => box.closest('label')?.textContent),
    save: () => form.getByRole('button', { name: t(PATHS[path].save) }),
    retry: () => form.findByRole('button', { name: t('state.retry') }, PATIENCE),
  };
}
type Form = Awaited<ReturnType<typeof open>>;

/** The button stays in reach of the keyboard and says why it does nothing. */
async function expectUnavailable({ save }: Form, path: Path, reason: string) {
  await expect(save()).toHaveAttribute('aria-disabled', 'true');
  await expect(save()).toHaveAccessibleDescription(expect.stringContaining(reason) as string);
  save().focus();
  await expect(save()).toHaveFocus();
  await userEvent.click(save());
  await expect(askedFor(SENT[path])).toEqual([]);
}
const isAvailable = ({ save }: Form) => expect(save()).not.toHaveAttribute('aria-disabled', 'true');

/** The body of the last request that decides or changes something. */
const bodies: unknown[] = [];
const accepts = (path: Path) => {
  bodies.length = 0;
  const fetching = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith(SENT[path]) && typeof init?.body === 'string') {
      bodies.push(JSON.parse(init.body) as unknown);
    }
    return fetching(input, init);
  };
  return () => {
    globalThis.fetch = fetching;
  };
};

const ofPlatformAdmin = (path: Path): Story => ({
  args: { path },
  beforeEach: () => {
    const restore = servesWaiting()();
    const release = accepts(path);
    return () => {
      release();
      restore();
    };
  },
  play: async ({ globals }) => {
    const form = await open(path, globals);
    const { locale, form: fields } = form;
    // Neither the disabled city nor the one without a map.
    await waitFor(
      () => expect(form.cities()).toEqual([ALPHA.name[locale], WAITING[locale]]),
      PATIENCE,
    );
    await expect(form.city()).toHaveValue(GAMMA.id);
    // Both pages, and not the unit of the hidden district.
    await waitFor(
      () => expect(form.units().toSorted()).toEqual(OFFERED[locale].toSorted()),
      PATIENCE,
    );
    await expect(askedFor(WAITING_UNITS)).toHaveLength(2);
    await expect(askedFor(`/v1/cities/${GAMMA.id}/units`)).toEqual([]);
    await userEvent.click(fields.getByRole('checkbox', { name: /North|Північ/ }));
    await isAvailable(form);
    await userEvent.click(form.save());
    await waitFor(() => expect(bodies).toHaveLength(1));
    await expect(bodies[0]).toMatchObject({
      ...{ role: 'EXECUTOR', cityId: GAMMA.id, unitIds: ['north'] },
    });
  },
});
export const ApprovalByPlatformAdmin = ofPlatformAdmin('/requests');
export const RoleByPlatformAdmin = ofPlatformAdmin('/staff');

/** A minute after the first map the catalog does not know the city yet. */
export const UnitsNotReady: Story = {
  args: { path: '/staff' },
  beforeEach: () => {
    const restore = servesWaiting()();
    answers.set(WAITING_UNITS, () => refusal(404, 'NOT_FOUND'));
    return restore;
  },
  play: async ({ globals }) => {
    const form = await open('/staff', globals);
    const { t, form: fields } = form;
    const reason = t('portal.field.unitsNotReady');
    await expect(await fields.findByText(reason, undefined, PATIENCE)).toBeVisible();
    await expect(fields.queryByText(t('portal.field.unitsUnknown'))).toBeNull();
    await expectUnavailable(form, '/staff', reason);
    // Roles without units do not wait for them.
    await userEvent.selectOptions(form.role(), 'CONTROLLER');
    await isAvailable(form);
    await userEvent.selectOptions(form.role(), 'EXECUTOR');
    servesUnits();
    (await form.retry()).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(form.units()).toHaveLength(2), PATIENCE);
    await expect(fields.queryByText(reason)).toBeNull();
  },
};

/** Any other failure says what it always said. */
export const UnitsUnknown: Story = {
  args: { path: '/staff' },
  beforeEach: () => {
    const restore = servesWaiting()();
    answers.set(WAITING_UNITS, () => refusal(502, 'UPSTREAM_UNAVAILABLE'));
    return restore;
  },
  play: async ({ globals }) => {
    const form = await open('/staff', globals);
    const reason = form.t('portal.field.unitsUnknown');
    await expect((await form.form.findAllByText(reason, undefined, PATIENCE))[0]).toBeVisible();
    await expect(form.form.queryByText(form.t('portal.field.unitsNotReady'))).toBeNull();
    await expectUnavailable(form, '/staff', reason);
  },
};

const citiesUnknown = (path: Path): Story => ({
  args: { path },
  beforeEach: () => {
    const restore = servesWaiting()();
    answers.set('/admin/cities', () => refusal(502, 'UPSTREAM_UNAVAILABLE'));
    // Somebody of the open city, so that the other one can come from the list only.
    const atAlpha = (it: object) => ({ ...it, city: { ...ALPHA, enabled: true } });
    for (const end of ['/staff/access-requests', '/staff/accounts']) {
      const served = answers.get(end)!;
      answers.set(end, async (query) => {
        const { items } = (await (await served(query)).json()) as { items: { city?: unknown }[] };
        return list(items.map((it) => (it.city ? atAlpha(it) : it)));
      });
    }
    return restore;
  },
  play: async ({ globals }) => {
    const form = await open(path, globals);
    const { t, locale, form: fields } = form;
    const reason = t('portal.field.waitingCitiesUnknown');
    await expect(await fields.findByText(reason, undefined, PATIENCE)).toBeVisible();
    await expect(form.cities()).toEqual([ALPHA.name[locale]]);
    servesCities();
    await userEvent.click(
      within(fields.getByText(reason).closest('[role="alert"]')!).getByRole('button', {
        name: t('state.retry'),
      }),
    );
    await waitFor(
      () => expect(form.cities()).toEqual([ALPHA.name[locale], WAITING[locale]]),
      PATIENCE,
    );
    await expect(fields.queryByText(reason)).toBeNull();
  },
});
export const WaitingCitiesUnknownInRole = citiesUnknown('/staff');
export const WaitingCitiesUnknownInApproval = citiesUnknown('/requests');

/** What was chosen stays, so that it can be sent again. */
const failedSave = (path: Path): Story => ({
  args: { path },
  beforeEach: () => {
    const restore = servesWaiting()();
    answers.set(SENT[path], () => refusal(502, 'UPSTREAM_UNAVAILABLE'));
    return restore;
  },
  play: async ({ globals }) => {
    const form = await open(path, globals);
    const north = await form.form.findByRole('checkbox', { name: /North|Північ/ }, PATIENCE);
    await userEvent.click(north);
    await userEvent.click(form.save());
    await expect(
      await form.form.findByText(form.t('problem.temporary'), undefined, PATIENCE),
    ).toBeVisible();
    await expect(form.city()).toHaveValue(GAMMA.id);
    await expect(form.role()).toHaveValue('EXECUTOR');
    await expect(form.form.getByRole('checkbox', { name: /North|Північ/ })).toBeChecked();
    await isAvailable(form);
  },
});
export const FailedApproval = failedSave('/requests');
export const FailedSave = failedSave('/staff');

const ofPortalAdmin = (path: Path, city = GAMMA, wanted = WAITING): Story => ({
  args: { path },
  beforeEach: servesWaiting(adminOfWaiting(city), city),
  play: async ({ globals }) => {
    const form = await open(path, globals);
    const { t, locale, form: fields } = form;
    const reason = t('portal.city.noRoleWaiting');
    await expect(form.cities()).toEqual([wanted[locale]]);
    await expect(await fields.findByText(reason)).toBeVisible();
    await expect(fields.queryByText(t('portal.city.noRole'))).toBeNull();
    await expect(form.units()).toEqual([]);
    await expectUnavailable(form, path, reason);
    await expect(askedFor(`/cities/${GAMMA.id}/units`)).toEqual([]);
    await expect(askedFor('/admin/cities')).toEqual([]);
  },
});
export const ApprovalByPortalAdmin = ofPortalAdmin('/requests');
export const RoleByPortalAdmin = ofPortalAdmin('/staff');

/** AC-NFR-01 */
const LONG_CITY = { ...GAMMA, name: LONG };
const LONG_WAITING = { uk: `${LONG.uk} (ще не відкрите)`, en: `${LONG.en} (not open yet)` };
const sizes = { header: true, forced: true, windows: SIZES, focusAt: [[1280, 640]] };
export const LongApproval: Story = {
  ...ofPortalAdmin('/requests', LONG_CITY, LONG_WAITING),
  parameters: sizes,
};
export const LongRole: Story = {
  ...ofPortalAdmin('/staff', LONG_CITY, LONG_WAITING),
  parameters: { ...sizes, window: true },
};

/** What needs no role stays. */
export const RejectStays: Story = {
  args: { path: '/requests' },
  beforeEach: servesWaiting(adminOfWaiting()),
  play: async ({ globals }) => {
    const { t, form } = await open('/requests', globals);
    await userEvent.click(form.getByRole('button', { name: t('portal.requests.reject') }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t('portal.requests.reject') }));
    await waitFor(() => expect(askedFor('/decision')).toHaveLength(1));
  },
};
export const AccountActionsStay: Story = {
  args: { path: '/staff' },
  beforeEach: servesWaiting(adminOfWaiting()),
  play: async ({ globals }) => {
    const t = texts(globals);
    await screen.findAllByRole('article', undefined, PATIENCE);
    for (const [label, end] of [
      ['portal.staff.block', '/block'],
      ['portal.staff.unblock', '/unblock'],
      ['portal.staff.resetTwoFactor', '/2fa-reset'],
    ] as const) {
      await userEvent.click(main().getAllByRole('button', { name: t(label) })[0]!);
      const dialog = within(await screen.findByRole('dialog'));
      await userEvent.click(dialog.getByRole('button', { name: t(label) }));
      await waitFor(() => expect(askedFor(end)).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  },
};

/** The mark is remembered for some minutes, and the public list is right at once. */
const afterOpening = (path: Path): Story => ({
  args: { path },
  beforeEach: () => {
    const restore = servesWaiting(adminOfWaiting())();
    answers.set('/cities', () =>
      list([
        { ...cityA, ...ALPHA },
        { ...cityA, ...GAMMA },
      ]),
    );
    answers.set(`/cities/${GAMMA.id}/units`, () =>
      list([
        { id: 'north', districtId: 'of-north', name: { uk: 'Дороги, Північ', en: 'Roads, North' } },
      ]),
    );
    return restore;
  },
  play: async ({ globals }) => {
    const form = await open(path, globals);
    await userEvent.click(
      await form.form.findByRole('checkbox', { name: /North|Північ/ }, PATIENCE),
    );
    await expect(form.form.queryByText(form.t('portal.city.noRoleWaiting'))).toBeNull();
    await expect(form.cities()).toEqual([GAMMA.name[form.locale]]);
    await isAvailable(form);
    await userEvent.click(form.save());
    await waitFor(() => expect(askedFor(SENT[path])).toHaveLength(1));
  },
});
export const ApprovalAfterOpening = afterOpening('/requests');
export const RoleAfterOpening = afterOpening('/staff');

/** G-8: also in the same tab, after a platform admin has read the other list. */
export const PublicListIsKept: Story = {
  args: { path: '/staff' },
  beforeEach: servesWaiting(),
  play: async ({ globals }) => {
    const form = await open('/staff', globals);
    await waitFor(() => expect(form.cities()).toHaveLength(2), PATIENCE);
    const names = queryClient
      .getQueryData<readonly { id: string }[]>(['cities'])
      ?.map(({ id }) => id);
    await expect(names).toEqual([ALPHA.id]);
  },
};
export const AccessRequestPage: Story = {
  args: { path: '/request-access' },
  beforeEach: () => {
    const restore = servesWaiting(platformAdmin)();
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
