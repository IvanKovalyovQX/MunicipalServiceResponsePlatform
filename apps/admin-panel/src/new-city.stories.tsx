import type { AdminCity, CreateCity, FieldReason } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, isMockFunction, userEvent, waitFor, within, type Mock } from 'storybook/test';
import { fakeCities, newTown, open } from './cities-story-kit.tsx';
import { CitiesPage } from './cities.tsx';
import {
  adminCityA,
  adminCityB,
  expectHelp,
  expectNothingListed,
  failsWith,
  fairTown,
  inPanel,
  longName,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-new-city AC-09 AC-NFR-01 ADM-01: a city is added, gets its source and is opened. */
const meta: Meta<typeof CitiesPage> = {
  title: 'Admin/Cities/New city',
  component: CitiesPage,
  decorators: [inPanel],
  parameters: { help: 'header', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, api: fakeCities() },
};
export default meta;
type Story = StoryObj<typeof CitiesPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];
type T = ReturnType<typeof open>['t'];

const mapped: AdminCity = {
  ...{ ...newTown, id: '55555555-5555-4555-8555-555555555555', hasMap: true },
  ...{ name: { uk: 'Відмальоване', en: 'Drawn Town' } },
};
const ALL = [adminCityA, fairTown, newTown, mapped];
const LINK = 'https://www.openstreetmap.org/relation/777';
const WANTED: CreateCity = {
  ...{ name: { uk: 'Озерне', en: 'Lakeside' }, timezone: 'Asia/Tokyo', defaultLanguage: 'en' },
  source: { boundary: LINK, districtLevel: 9 },
};

/** Once, and exactly this. */
const expectSent = (action: object, ...sent: unknown[]) =>
  expect((action as Mock).mock.calls).toEqual([sent]);

/** The page with the form of a city. */
function form(context: Context) {
  const page = open(context);
  const { t, canvas, inDialog } = page;
  const addButton = () => canvas.findByRole('button', { name: t('admin.newCity.add') });
  const boundary = async () =>
    (await inDialog()).getByRole('textbox', { name: t('admin.newCity.boundary') });
  const level = async () =>
    (await inDialog()).getByRole<HTMLSelectElement>('combobox', { name: t('admin.newCity.level') });
  const fill = async ({ name, timezone, defaultLanguage, source }: CreateCity) => {
    await page.typeNames(name);
    await userEvent.selectOptions(await page.zone(), timezone);
    await userEvent.selectOptions(await page.language(), defaultLanguage);
    await userEvent.clear(await boundary());
    await userEvent.type(await boundary(), source.boundary);
    await userEvent.selectOptions(await level(), String(source.districtLevel));
  };
  return { ...page, addButton, boundary, level, fill };
}
const readings = ({ args }: Context) => expect(args.api.listAdminCities);

export const List: Story = {
  args: { api: fakeCities(ALL) },
  play: async (context) => {
    const { t, locale, row, names } = open(context);
    await expect(await names()).toHaveLength(4);
    const edit = t('admin.edit');
    for (const [city, state, buttons] of [
      [adminCityA, t('admin.cityEdit.enabled'), [edit, t('admin.disable')]],
      [fairTown, t('admin.cityEdit.disabled'), [edit, t('admin.enable')]],
      [newTown, t('admin.newCity.state'), [edit]],
      [mapped, t('admin.newCity.state'), [edit, t('admin.newCity.open')]],
    ] as const) {
      const entry = within(await row(city));
      await expect(entry.getByText(state)).toBeVisible();
      const shown = entry.getAllByRole('button').map((it) => it.getAttribute('aria-label'));
      await expect(shown).toEqual(buttons.map((text) => `${text}: ${city.name[locale]}`));
      // Why it cannot be opened.
      const reason = entry.queryAllByText(t('admin.newCity.noMap'));
      await expect(reason).toHaveLength(city === newTown ? 1 : 0);
      const links = entry.getAllByRole('link').map((it) => it.getAttribute('href'));
      await expect(links).toEqual([
        ...(city.enabled || city === mapped ? [`/cities/${city.id}`] : []),
        `/cities/${city.id}/map-update`,
        ...(city === mapped ? [`/cities/${city.id}/district-boundaries`] : []),
      ]);
    }
  },
};
export const EmptyAdd: Story = {
  args: { api: fakeCities([]) },
  play: async (context) => {
    const { canvas, addButton } = form(context);
    await expect(
      await canvas.findByText(/^(There are no cities yet|Ще немає міст)\.$/),
    ).toBeVisible();
    await expectNothingListed(context.canvasElement);
    await userEvent.click(await addButton());
    await expect(canvas.getByRole('dialog')).toBeVisible();
  },
};

/** By keyboard only. */
export const Add: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const page = form(context);
    const { t, locale, canvas, addButton, field, zone, language, boundary, level } = page;
    (await addButton()).focus();
    await userEvent.keyboard('{Enter}');
    const dialog = await canvas.findByRole('dialog');
    await expect(dialog).toHaveAccessibleName(t('admin.newCity.title'));
    await expect(within(dialog).getByText(t('admin.newCity.intro'))).toBeVisible();
    await expect(await zone()).toHaveDisplayValue(t('admin.newCity.chooseZone'));
    await expect(await zone()).toHaveValue('');
    await expect(await language()).toHaveValue('uk');
    await expect(await level()).toHaveDisplayValue(t('admin.newCity.chooseLevel'));
    await expect(await level()).toHaveValue('');
    const levels = [...(await level()).options].map(({ value }) => value);
    await expect(levels).toEqual(['', ...Array.from({ length: 11 }, (_, at) => String(at + 1))]);
    await expect(await boundary()).toHaveAccessibleDescription(t('admin.newCity.boundaryHint'));
    await expect(await level()).toHaveAccessibleDescription(t('admin.newCity.levelHint'));

    (await field('uk')).focus();
    await userEvent.keyboard(WANTED.name.uk);
    await userEvent.tab();
    await userEvent.keyboard(WANTED.name.en);
    for (const [next, value] of [
      [zone, WANTED.timezone],
      [language, WANTED.defaultLanguage],
    ] as const) {
      await userEvent.tab();
      await expect(await next()).toHaveFocus();
      await userEvent.selectOptions(await next(), value);
    }
    await userEvent.tab();
    await expect(await boundary()).toHaveFocus();
    await userEvent.keyboard(WANTED.source.boundary);
    await userEvent.tab();
    await expect(await level()).toHaveFocus();
    await userEvent.selectOptions(await level(), String(WANTED.source.districtLevel));
    await expect(context.args.api.createCity).not.toHaveBeenCalled();
    (await page.dialogButton('admin.newCity.submit')).focus();
    await userEvent.keyboard('{Enter}');
    await page.finished(t('admin.newCity.added', { city: WANTED.name[locale] }));
    await expectSent(context.args.api.createCity, WANTED);
    await readings(context).toHaveBeenCalledTimes(2);
    await expect(await page.names()).toContain(WANTED.name[locale]);
    await expect(await addButton()).toHaveFocus();
  },
};
export const AddDismissed: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const { addButton, press, escape, closed, fill, field } = form(context);
    for (const leave of [() => press('common.cancel'), escape]) {
      await userEvent.click(await addButton());
      await expect(await field('uk')).toHaveValue('');
      await fill(WANTED);
      await leave();
      await closed();
      await expect(await addButton()).toHaveFocus();
    }
    await expect(context.args.api.createCity).not.toHaveBeenCalled();
  },
};

type Place = 'uk' | 'en' | 'zone' | 'language' | 'boundary' | 'level';
/** Each error stands at its field and nowhere else, and what was typed stays. */
const refused = (
  errors: readonly { field: string; reason: FieldReason }[],
  textsOf: (t: T, context: Context) => Partial<Record<Place, string>>,
  source = WANTED.source,
  status = 409,
): Story => ({
  args: {
    api: fakeCities(ALL, {
      createCity: fn(
        failsWith(status, status === 409 ? 'CONFLICT' : 'VALIDATION_FAILED', { errors }),
      ),
    }),
  },
  play: async (context) => {
    const page = form(context);
    const { t, addButton, field, zone, language, boundary, level, press } = page;
    await userEvent.click(await addButton());
    await page.fill({ ...WANTED, source });
    await press('admin.newCity.submit');
    const places = {
      uk: () => field('uk'),
      en: () => field('en'),
      zone,
      language,
      boundary,
      level,
    };
    const texts = textsOf(t, context);
    await waitFor(async () => expect(await places[Object.keys(texts)[0] as Place]()).toHaveFocus());
    for (const [place, find] of Object.entries(places)) {
      const text = texts[place as Place];
      const control = await find();
      if (text === undefined) await expect(control).not.toHaveAttribute('aria-invalid');
      else {
        await expect(control).toHaveAttribute('aria-invalid', 'true');
        const described = (control.getAttribute('aria-describedby') ?? '').split(' ').at(-1)!;
        await expect(document.getElementById(described)).toHaveTextContent(text);
      }
    }
    await expect(await boundary()).toHaveValue(source.boundary);
    await expect(await field('uk')).toHaveValue(WANTED.name.uk);
  },
});
const BOUNDARY = 'source.boundary';
export const AddWrong = refused(
  [
    { field: 'name.uk', reason: 'TOO_SHORT' },
    { field: 'name.en', reason: 'REQUIRED' },
    { field: 'timezone', reason: 'REQUIRED' },
    { field: 'defaultLanguage', reason: 'INVALID' },
    { field: BOUNDARY, reason: 'INVALID' },
    { field: 'source.districtLevel', reason: 'INVALID' },
  ],
  (t) => ({
    ...{ uk: t('admin.nameShort'), en: t('fieldError.REQUIRED') },
    ...{ zone: t('admin.cityEdit.wrongZone'), language: t('fieldError.INVALID') },
    ...{ boundary: t('admin.newCity.boundaryWrong'), level: t('admin.newCity.levelWrong') },
  }),
  { ...WANTED.source, boundary: 'https://example.test/map' },
  400,
);
export const AddUsedName = refused([{ field: 'name.en', reason: 'REUSED' }], (t) => ({
  en: t('admin.cityEdit.reused'),
}));
const used = [{ field: BOUNDARY, reason: 'REUSED' as const }];
/** The list knows which city has it, in each form that the server reads. */
export const AddUsedBoundary = refused(
  used,
  (t, context) => ({
    boundary: t('admin.newCity.boundaryUsed', { city: newTown.name[open(context).locale] }),
  }),
  { ...WANTED.source, boundary: 'openstreetmap.org/relation/421866#map=11/50/30' },
);
export const AddUsedByNumber = refused(
  used,
  (t, context) => ({
    boundary: t('admin.newCity.boundaryUsed', { city: newTown.name[open(context).locale] }),
  }),
  { ...WANTED.source, boundary: '421866' },
);
export const AddUsedUnknown = refused(used, (t) => ({
  boundary: t('admin.newCity.boundaryUsedUnknown'),
}));
export const AddBusy: Story = {
  args: { api: fakeCities(ALL, { createCity: fn(failsWith(503, 'SERVICE_UNAVAILABLE')) }) },
  play: async (context) => {
    const { t, addButton, fill, press, inDialog, field } = form(context);
    await userEvent.click(await addButton());
    await fill(WANTED);
    await press('admin.newCity.submit');
    const alert = await (await inDialog()).findByRole('alert');
    await expect(alert).toHaveTextContent(t('admin.cityEdit.busy'));
    await expect(await field('en')).toHaveValue(WANTED.name.en);
  },
};

const changeOf = ({ version, name, timezone, enabled, defaultLanguage }: AdminCity) => ({
  ...{ version, name, timezone, enabled, defaultLanguage },
});
export const EditNoMap: Story = {
  args: { api: fakeCities(ALL) },
  play: async (context) => {
    const { t, locale, button, boundary, level, press, finished, inDialog } = form(context);
    await userEvent.click(await button('edit', newTown));
    await expect(await boundary()).toHaveValue('421866');
    await expect(await level()).toHaveValue('10');
    await expect((await inDialog()).getByText(t('admin.newCity.sourceHint'))).toBeVisible();
    await userEvent.clear(await boundary());
    await userEvent.type(await boundary(), LINK);
    await userEvent.selectOptions(await level(), '9');
    await press('admin.save');
    await finished(t('admin.saved', { name: newTown.name[locale] }));
    await expectSent(context.args.api.changeCity, newTown.id, {
      ...{ ...changeOf(newTown), source: { boundary: LINK, districtLevel: 9 } },
    });
    await expect(await button('edit', newTown)).toHaveFocus();
  },
};
/** The source is a line now, and nothing about it is sent. Other cities have neither. */
export const EditWithMap: Story = {
  args: { api: fakeCities(ALL) },
  play: async (context) => {
    const { t, locale, button, press, finished, closed, inDialog } = form(context);
    const line = t('admin.mapUpdate.source', { relation: '421866', level: '10' });
    for (const [city, isShown] of [[adminCityA, false] as const, [mapped, true] as const]) {
      await userEvent.click(await button('edit', city));
      const dialog = await inDialog();
      await expect(dialog.queryAllByText(line)).toHaveLength(isShown ? 1 : 0);
      await expect(dialog.queryByLabelText(t('admin.newCity.boundary'))).toBeNull();
      await expect(dialog.queryByLabelText(t('admin.newCity.level'))).toBeNull();
      if (!isShown) {
        await press('common.cancel');
        await closed();
      }
    }
    await press('admin.save');
    await finished(t('admin.saved', { name: mapped.name[locale] }));
    await expectSent(context.args.api.changeCity, mapped.id, changeOf(mapped));
  },
};
/** Both 409 stand at the boundary. */
const sourceRefused = (
  field: 'source' | 'mapUpdate',
  key: 'sourceFixed' | 'sourceBusy',
): Story => ({
  args: {
    api: fakeCities(ALL, {
      changeCity: fn(failsWith(409, 'CONFLICT', { errors: [{ field, reason: 'INVALID' }] })),
    }),
  },
  play: async (context) => {
    const { t, button, boundary, level, press } = form(context);
    await userEvent.click(await button('edit', newTown));
    await userEvent.selectOptions(await level(), '9');
    await press('admin.save');
    await waitFor(async () => expect(await boundary()).toHaveFocus());
    await expect(await boundary()).toHaveAccessibleDescription(
      `${t('admin.newCity.boundaryHint')} ${t(`admin.newCity.${key}`)}`,
    );
    await expect(await level()).toHaveValue('9');
    // After the first map the list has to show that too.
    await readings(context).toHaveBeenCalledTimes(field === 'source' ? 2 : 1);
  },
});
export const SourceFixed = sourceRefused('source', 'sourceFixed');
export const SourceBusy = sourceRefused('mapUpdate', 'sourceBusy');

export const Open: Story = {
  args: { api: fakeCities(ALL) },
  play: async (context) => {
    const { t, locale, button, press, canvas, finished, heading, row } = open(context);
    const city = mapped.name[locale];
    const opener = await button('open', mapped);
    const calls = () =>
      Object.entries(context.args.api).flatMap(([name, call]) =>
        isMockFunction(call) ? [[name, call.mock.calls.length] as const] : [],
      );
    const before = calls();
    await userEvent.click(opener);
    const dialog = await canvas.findByRole('dialog');
    await expect(dialog).toHaveAccessibleName(t('admin.newCity.openTitle'));
    await expect(within(dialog).getByText(t('admin.newCity.openText', { city }))).toBeVisible();
    // stage3-new-city-counts AC-03 (replaces a part of stage3-new-city-staff AC-10): it reads the
    // routes and the staff, and nothing else.
    await expect(before.length).toBeGreaterThan(1);
    const read = ['listRouting', 'listStaffAccounts'];
    await expect(calls()).toEqual(
      before.map(([name, count]) => [name, count + Number(read.includes(name))]),
    );
    await expect(context.args.api.changeCity).not.toHaveBeenCalled();
    await press('admin.newCity.openConfirm');
    await finished(t('admin.newCity.opened', { city }));
    await expectSent(context.args.api.changeCity, mapped.id, {
      ...{ ...changeOf(mapped), enabled: true },
    });
    await expect(within(await row(mapped)).getByText(t('admin.cityEdit.enabled'))).toBeVisible();
    // The button has gone with the state.
    await expect(heading()).toHaveFocus();
  },
};
export const OpenDismissed: Story = {
  args: { api: fakeCities(ALL) },
  play: async (context) => {
    const { button, press, escape, closed } = open(context);
    for (const leave of [() => press('common.cancel'), escape]) {
      await userEvent.click(await button('open', mapped));
      await leave();
      await closed();
      await expect(await button('open', mapped)).toHaveFocus();
    }
    await expect(context.args.api.changeCity).not.toHaveBeenCalled();
  },
};
const noMap = { errors: [{ field: 'enabled', reason: 'INVALID' as const }] };
export const OpenRefusedNoMap: Story = {
  args: { api: fakeCities(ALL, { changeCity: fn(failsWith(409, 'CONFLICT', noMap)) }) },
  play: async (context) => {
    const { t, button, press, canvas, closed } = open(context);
    await userEvent.click(await button('open', mapped));
    await press('admin.newCity.openConfirm');
    await closed();
    await expect(await canvas.findByText(t('admin.newCity.noMapRefused'))).toBeVisible();
    await readings(context).toHaveBeenCalledTimes(2);
  },
};
export const OpenBusy: Story = {
  args: { api: fakeCities(ALL, { changeCity: fn(failsWith(503, 'SERVICE_UNAVAILABLE')) }) },
  play: async (context) => {
    const { t, button, press, inDialog } = open(context);
    await userEvent.click(await button('open', mapped));
    await press('admin.newCity.openConfirm');
    const alert = await (await inDialog()).findByRole('alert');
    await expect(alert).toHaveTextContent(t('admin.cityEdit.busy'));
  },
};
/** AC-NFR-01 */
export const LongNamesNew: Story = {
  args: {
    api: fakeCities([
      { ...newTown, name: longName },
      { ...mapped, name: longName },
      { ...adminCityB, name: longName },
    ]),
  },
  play: async (context) => {
    const { names, button } = open(context);
    await expect(await names()).toHaveLength(3);
    await userEvent.click(await button('open', { ...mapped, name: longName }));
  },
};
