import type { Meta, StoryObj } from '@storybook/react-vite';
import type { AdminCity } from '@msrp/contracts';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { fakeCities, open } from './cities-story-kit.tsx';
import { CitiesPage } from './cities.tsx';
import {
  adminCityA,
  adminCityB,
  expectHelp,
  failsWith,
  inPanel,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-city-language AC-08 ADM-01: the default language of a city in the panel. */
const meta: Meta<typeof CitiesPage> = {
  title: 'Admin/Cities/Language',
  component: CitiesPage,
  decorators: [inPanel],
  parameters: { help: 'header' },
  afterEach: expectHelp,
  args: { person, api: fakeCities() },
};
export default meta;
type Story = StoryObj<typeof CitiesPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

const expectSent = async ({ args }: Context, city: AdminCity, over: Partial<AdminCity>) => {
  const { version, name, timezone, enabled, defaultLanguage } = city;
  await expect(args.api.changeCity).toHaveBeenCalledOnce();
  await expect(args.api.changeCity).toHaveBeenCalledWith(city.id, {
    ...{ version, name, timezone, enabled, defaultLanguage, ...over },
  });
};

/** AC-NFR-01: a label, a hint, and reached with the keyboard in its place. */
export const LanguageChanged: Story = {
  args: { api: fakeCities() },
  parameters: {
    ...{ window: true, forced: true, windows: SIZES },
    focusAt: [
      [360, 800],
      [1280, 800],
    ],
  },
  play: async (context) => {
    const { t, locale, canvas, button, zone, language, press, finished, row } = open(context);
    await userEvent.click(await button('edit', adminCityB));
    const select = await language();
    await expect(select).toHaveValue('en');
    await expect(select).toHaveAccessibleDescription(t('admin.cityLanguage.hint'));
    await expect([...select.options].map(({ text, lang }) => [text, lang])).toEqual([
      ['Українська', 'uk'],
      ['English', 'en'],
    ]);
    (await zone()).focus();
    await userEvent.tab();
    await expect(select).toHaveFocus();
    await userEvent.selectOptions(select, 'uk');
    await press('admin.save');
    await finished(t('admin.saved', { name: adminCityB.name[locale] }));
    await expect(canvas.queryByRole('dialog')).toBeNull();
    await expectSent(context, adminCityB, { defaultLanguage: 'uk' });
    await expect(within(await row(adminCityB)).getByText('Українська')).toBeVisible();
    // The window again, for the checks of the runner.
    await userEvent.click(await button('edit', adminCityB));
    await expect(await language()).toHaveValue('uk');
  },
};
export const LanguageAndZone: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const { t, locale, button, zone, zoneQuestion, language, press, finished } = open(context);
    await userEvent.click(await button('edit', adminCityB));
    await userEvent.selectOptions(await language(), 'uk');
    await userEvent.selectOptions(await zone(), 'Asia/Tokyo');
    await press('admin.save');
    await zoneQuestion();
    await expect(context.args.api.changeCity).not.toHaveBeenCalled();
    await press('admin.cityEdit.zoneConfirm');
    await finished(t('admin.saved', { name: adminCityB.name[locale] }));
    await expectSent(context, adminCityB, { timezone: 'Asia/Tokyo', defaultLanguage: 'uk' });
  },
};
/** "Disable" and "Enable" send what the city has, which is not the first of the two. */
export const LanguageKeptOnDisable: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const { t, locale, button, press, finished } = open(context);
    await userEvent.click(await button('disable', adminCityB));
    await press('admin.disable');
    await finished(t('admin.cityEdit.wasDisabled', { city: adminCityB.name[locale] }));
    await expectSent(context, adminCityB, { enabled: false, defaultLanguage: 'en' });
  },
};
const closed = { ...adminCityB, enabled: false };
export const LanguageKeptOnEnable: Story = {
  args: { api: fakeCities([adminCityA, closed]) },
  play: async (context) => {
    const { t, locale, button, finished } = open(context);
    await userEvent.click(await button('enable', closed));
    await finished(t('admin.cityEdit.wasEnabled', { city: closed.name[locale] }));
    await expectSent(context, closed, { enabled: true, defaultLanguage: 'en' });
  },
};

const changesTo = async (context: Context) => {
  const { button, language, press } = open(context);
  await userEvent.click(await button('edit', adminCityB));
  await userEvent.selectOptions(await language(), 'uk');
  await press('admin.save');
};
/** Somebody else was faster: the window closes, as for a name. */
export const LanguageStale: Story = {
  args: { api: fakeCities(undefined, { changeCity: fn(failsWith(409, 'VERSION_CONFLICT')) }) },
  play: async (context) => {
    await changesTo(context);
    const { t, finished, row } = open(context);
    await finished(t('admin.cityEdit.changed'));
    await expect(within(await row(adminCityB)).getByText('English')).toBeVisible();
  },
};
export const LanguageBusy: Story = {
  args: { api: fakeCities(undefined, { changeCity: fn(failsWith(503, 'SERVICE_UNAVAILABLE')) }) },
  play: async (context) => {
    await changesTo(context);
    const { t, inDialog, language } = open(context);
    await expect(await (await inDialog()).findByRole('alert')).toHaveTextContent(
      t('admin.cityEdit.busy'),
    );
    await expect(await language()).toHaveValue('uk');
  },
};
export const LanguageRefused: Story = {
  args: {
    api: fakeCities(undefined, {
      changeCity: fn(
        failsWith(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'defaultLanguage', reason: 'INVALID' }],
        }),
      ),
    }),
  },
  play: async (context) => {
    await changesTo(context);
    const { t, language } = open(context);
    await waitFor(async () => expect(await language()).toHaveAttribute('aria-invalid', 'true'));
    await expect(await language()).toHaveAccessibleDescription(new RegExp(t('fieldError.INVALID')));
  },
};
