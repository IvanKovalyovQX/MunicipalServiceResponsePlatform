import { TIME_ZONES } from '@msrp/contracts/time-zones';
import type { AdminCity, FieldReason, ProblemCode } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, mocked, userEvent, waitFor } from 'storybook/test';
import { fakeCities, open } from './cities-story-kit.tsx';
import { CitiesPage } from './cities.tsx';
import {
  adminCityA,
  adminCityB,
  expectHelp,
  failsWith,
  fairTown,
  inPanel,
  longName,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-cities ADM-01: what can be done with a city, and how it ends. */
const meta: Meta<typeof CitiesPage> = {
  title: 'Admin/Cities/Dialogs',
  component: CitiesPage,
  decorators: [inPanel],
  parameters: { help: 'header' },
  afterEach: expectHelp,
  args: { person, api: fakeCities() },
};
export default meta;
type Story = StoryObj<typeof CitiesPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

const TOKYO = 'Asia/Tokyo';
const NEW_NAME = { uk: 'Нове місто', en: 'New Town' };
/** What is sent without a change. */
const bodyOf = ({ version, name, timezone, enabled, defaultLanguage }: AdminCity) => ({
  ...{ version, name, timezone, enabled, defaultLanguage },
});
const expectSent = (context: Context, city: AdminCity, over: Partial<AdminCity>, times = 1) =>
  Promise.all([
    expect(context.args.api.changeCity).toHaveBeenCalledTimes(times),
    expect(context.args.api.changeCity).toHaveBeenLastCalledWith(city.id, {
      ...{ ...bodyOf(city), ...over },
    }),
  ]);
const expectNothingSent = ({ args }: Context) => expect(args.api.changeCity).not.toHaveBeenCalled();

/** AC-06: no confirmation. The button is still there and gets the focus. */
export const NameChanged: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const page = open(context);
    const { t, locale, button, editing, field, typeNames, press, finished, names } = page;
    await userEvent.click(await button('edit'));
    await editing();
    await expect(await field('uk')).toHaveAttribute('lang', 'uk');
    await expect(await field('en')).toHaveAttribute('lang', 'en');
    await typeNames(NEW_NAME);
    await press('admin.save');
    await finished(t('admin.saved', { name: NEW_NAME[locale] }));
    await expect(await names()).toContain(NEW_NAME[locale]);
    await expectSent(context, adminCityA, { name: NEW_NAME });
    await expect(await button('edit', { ...adminCityA, name: NEW_NAME })).toHaveFocus();
  },
};
/** AC-NFR-01: nothing is sent, and the button that was used has the focus again. */
export const EditLeft: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const { button, editing, typeNames, press, escape, closed, field } = open(context);
    for (const leave of [() => press('common.cancel'), escape]) {
      await userEvent.click(await button('edit'));
      await editing();
      await expect(await field('en')).toHaveValue(adminCityA.name.en);
      await typeNames(NEW_NAME);
      await leave();
      await closed();
      await expect(await button('edit')).toHaveFocus();
    }
    await expectNothingSent(context);
  },
};

/** AC-04: the list, and the present zone of the city, which is chosen. */
const zonesOf = (timezone: string): Story => ({
  args: { api: fakeCities([{ ...adminCityA, timezone }]) },
  play: async (context) => {
    const { t, locale, button, zone, press, finished } = open(context);
    await userEvent.click(await button('edit'));
    const select = await zone();
    const offered = [...select.options].map(({ value }) => value);
    await expect(select).toHaveValue(timezone);
    await expect(offered).toEqual([...new Set([...TIME_ZONES, timezone])].toSorted());
    await expect(offered).toContain('Europe/Kyiv');
    await expect(offered.includes('Europe/Kiev')).toBe(timezone === 'Europe/Kiev');
    await expect(select).toHaveAccessibleDescription(t('admin.cityEdit.timezoneHint'));
    // Its zone is not asked about when only the name is saved.
    await press('admin.save');
    await finished(t('admin.saved', { name: adminCityA.name[locale] }));
    await expectSent(context, { ...adminCityA, timezone }, {});
  },
});
export const ZonesOfKyiv = zonesOf('Europe/Kyiv');
export const ZonesOfKiev = zonesOf('Europe/Kiev');

/** AC-03 AC-04: each error stands at its field, and what was typed stays. */
const wrong = (
  status: number,
  errors: readonly { field: string; reason: FieldReason }[],
  expected: (t: ReturnType<typeof open>['t']) => Partial<Record<'uk' | 'en' | 'zone', string>>,
): Story => ({
  args: {
    api: fakeCities(undefined, {
      changeCity: fn(
        failsWith(status, status === 409 ? 'CONFLICT' : 'VALIDATION_FAILED', { errors }),
      ),
    }),
  },
  play: async (context) => {
    const { t, button, field, zone, typeNames, press, editing } = open(context);
    await userEvent.click(await button('edit'));
    await typeNames(NEW_NAME);
    await press('admin.save');
    const at = { uk: () => field('uk'), en: () => field('en'), zone };
    const texts = expected(t);
    for (const place of ['uk', 'en', 'zone'] as const) {
      const text = texts[place];
      if (text === undefined) {
        await expect(await at[place]()).not.toHaveAttribute('aria-invalid', 'true');
        continue;
      }
      await waitFor(async () => expect(await at[place]()).toHaveAttribute('aria-invalid', 'true'));
      await expect(await at[place]()).toHaveAccessibleDescription(new RegExp(text));
    }
    await editing();
    await expect(await field('uk')).toHaveValue(NEW_NAME.uk);
    await expect(await field('en')).toHaveValue(NEW_NAME.en);
  },
});
const NAME_UK = 'name.uk';
const NAME_EN = 'name.en';
export const NameTooShortAndMissing = wrong(
  400,
  [
    { field: NAME_UK, reason: 'TOO_SHORT' },
    { field: NAME_EN, reason: 'REQUIRED' },
  ],
  (t) => ({ uk: t('admin.nameShort'), en: t('fieldError.REQUIRED') }),
);
export const NameTooLongAndInvalid = wrong(
  400,
  [
    { field: NAME_UK, reason: 'INVALID' },
    { field: NAME_EN, reason: 'TOO_LONG' },
  ],
  (t) => ({ uk: t('fieldError.INVALID'), en: t('admin.nameLong') }),
);
export const NameReused = wrong(409, [{ field: NAME_EN, reason: 'REUSED' }], (t) => ({
  en: t('admin.cityEdit.reused'),
}));
export const WrongZone = wrong(400, [{ field: 'timezone', reason: 'INVALID' }], (t) => ({
  zone: t('admin.cityEdit.wrongZone'),
}));

/** AC-06 D-01: asked first. Both ways back lead to the form with what was typed. */
export const ZoneChanged: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const page = open(context);
    const { t, locale, canvas, button, editing, zoneQuestion, field, zone } = page;
    const { typeNames, press, escape, dialogButton, finished, row } = page;
    await userEvent.click(await button('edit'));
    await typeNames(NEW_NAME);
    await userEvent.selectOptions(await zone(), TOKYO);
    for (const leave of [() => press('common.cancel'), escape]) {
      await press('admin.save');
      const question = await zoneQuestion();
      await expect(
        question.getByText(
          t('admin.cityEdit.zoneText', {
            ...{ city: adminCityA.name[locale], from: 'Europe/Kyiv', to: TOKYO },
          }),
        ),
      ).toBeVisible();
      await expectNothingSent(context);
      await leave();
      await waitFor(() => expect(canvas.getAllByRole('dialog')).toHaveLength(1));
      await editing();
      await expect(await field('uk')).toHaveValue(NEW_NAME.uk);
      await expect(await zone()).toHaveValue(TOKYO);
      await expect(await dialogButton('admin.save')).toHaveFocus();
    }
    await expectNothingSent(context);
    await press('admin.save');
    await press('admin.cityEdit.zoneConfirm');
    await finished(t('admin.saved', { name: NEW_NAME[locale] }));
    await expectSent(context, adminCityA, { name: NEW_NAME, timezone: TOKYO });
    await expect(await row({ ...adminCityA, name: NEW_NAME })).toHaveTextContent(TOKYO);
  },
};
/** The server knows neither the name nor the zone: the form shows both, without the question. */
export const ZoneRefused: Story = {
  args: {
    api: fakeCities(undefined, {
      changeCity: fn(
        failsWith(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'timezone', reason: 'INVALID' }],
        }),
      ),
    }),
  },
  play: async (context) => {
    const { t, canvas, button, field, zone, typeNames, press } = open(context);
    await userEvent.click(await button('edit'));
    await typeNames(NEW_NAME);
    await userEvent.selectOptions(await zone(), TOKYO);
    await press('admin.save');
    await press('admin.cityEdit.zoneConfirm');
    await waitFor(() => expect(canvas.getAllByRole('dialog')).toHaveLength(1));
    await waitFor(async () => expect(await zone()).toHaveAttribute('aria-invalid', 'true'));
    await expect(await zone()).toHaveAccessibleDescription(
      new RegExp(t('admin.cityEdit.wrongZone')),
    );
    await expect(await zone()).toHaveValue(TOKYO);
    await expect(await zone()).toHaveFocus();
    await expect(await field('en')).toHaveValue(NEW_NAME.en);
  },
};

/** AC-06 D-04 D-05: with the warning only when residents lose their last city. */
const disabled = (isLast: boolean): Story => ({
  args: {
    api: fakeCities(isLast ? [adminCityA, { ...adminCityB, enabled: false }] : undefined),
  },
  play: async (context) => {
    const { t, locale, button, disabling, press, escape, closed, finished, heading } =
      open(context);
    const city = adminCityA.name[locale];
    for (const leave of [() => press('common.cancel'), escape]) {
      await userEvent.click(await button('disable'));
      const question = await disabling();
      const text = question.getByText(t('admin.cityEdit.disableText', { city }));
      await expect(text).toBeVisible();
      // stage3-disabled-city AC-08 (the confirmation only) E-06
      await expect(text).toHaveTextContent(
        {
          uk: 'Запити на доступ у це місто можна лише відхилити або схвалити для іншого міста.',
          en: 'Access requests for this city can only be rejected or approved for another city.',
        }[locale],
      );
      const warning = question.queryByText(t('admin.cityEdit.lastEnabled'));
      if (isLast) await expect(warning).toBeVisible();
      else await expect(warning).toBeNull();
      await leave();
      await closed();
      await expect(await button('disable')).toHaveFocus();
    }
    await expectNothingSent(context);
    await userEvent.click(await button('disable'));
    await press('admin.disable');
    await finished(t('admin.cityEdit.wasDisabled', { city }));
    await expectSent(context, adminCityA, { enabled: false });
    await button('enable');
    await waitFor(() => expect(heading()).toHaveFocus());
  },
});
export const Disabled = disabled(false);
export const LastDisabled = disabled(true);

/** AC-06: at once. The button is gone afterwards, so the heading gets the focus. */
export const Enabled: Story = {
  args: { api: fakeCities() },
  play: async (context) => {
    const { t, locale, canvas, button, finished, heading } = open(context);
    (await button('enable', fairTown)).focus();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.queryByRole('dialog')).toBeNull();
    await finished(t('admin.cityEdit.wasEnabled', { city: fairTown.name[locale] }));
    await expectSent(context, fairTown, { enabled: true });
    await button('disable', fairTown);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};

type Way = 'edit' | 'zone' | 'disable' | 'enable';
/** Up to the request, in each of the four ways to change a city. */
async function send(context: Context, way: Way) {
  const { button, typeNames, zone, press } = open(context);
  if (way === 'enable') return userEvent.click(await button('enable', fairTown));
  if (way === 'disable') {
    await userEvent.click(await button('disable'));
    return press('admin.disable');
  }
  await userEvent.click(await button('edit'));
  await typeNames(NEW_NAME);
  if (way === 'zone') await userEvent.selectOptions(await zone(), TOKYO);
  await press('admin.save');
  if (way === 'zone') await press('admin.cityEdit.zoneConfirm');
}

/** AC-08: somebody else was faster. The dialog closes over what is stored now. */
const closedBy = (way: Way, refusal: 'changed' | 'gone'): Story => {
  const MOVED = { uk: 'Перейменоване', en: 'Renamed' };
  let api: ReturnType<typeof fakeCities>;
  return {
    render: (args) => <CitiesPage {...args} api={api} />,
    beforeEach: () => {
      const works = fakeCities();
      let isGone = false;
      api = {
        ...works,
        listAdminCities: fn(async () =>
          (await works.listAdminCities()).filter(({ id }) => !isGone || id === adminCityB.id),
        ),
        changeCity: fn(async (...change: Parameters<typeof works.changeCity>) => {
          isGone = refusal === 'gone';
          if (isGone) return failsWith(404, 'NOT_FOUND')();
          works.store(change[0], { name: MOVED });
          return works.changeCity(...change);
        }),
      };
    },
    play: async (context) => {
      const { t, locale, finished, names, heading } = open(context);
      await send(context, way);
      await finished(t(refusal === 'gone' ? 'admin.unknownCity' : 'admin.cityEdit.changed'));
      await expect(api.changeCity).toHaveBeenCalledOnce();
      const shown = await names();
      if (refusal === 'changed') await expect(shown).toContain(MOVED[locale]);
      else await expect(shown).toEqual([adminCityB.name[locale]]);
      await expect(mocked(api.listAdminCities).mock.calls.length).toBeGreaterThanOrEqual(2);
      // Gone with its row, or still there: the focus is never lost.
      await waitFor(() => expect(document.activeElement).not.toBe(document.body));
      if (refusal === 'gone') await waitFor(() => expect(heading()).toHaveFocus());
    },
  };
};
export const ChangedMeanwhileOnEdit = closedBy('edit', 'changed');
export const ChangedMeanwhileOnZone = closedBy('zone', 'changed');
export const ChangedMeanwhileOnDisable = closedBy('disable', 'changed');
export const ChangedMeanwhileOnEnable = closedBy('enable', 'changed');
export const GoneOnEdit = closedBy('edit', 'gone');
export const GoneOnDisable = closedBy('disable', 'gone');
export const GoneOnEnable = closedBy('enable', 'gone');

/** AC-08: the dialog stays with what was typed; "Enable" has none, so the list says it. */
const keptBy = (way: Way, status: number, code: ProblemCode): Story => ({
  args: { api: fakeCities(undefined, { changeCity: fn(failsWith(status, code)) }) },
  play: async (context) => {
    const { t, canvas, inDialog, field, zone, press, button, finished } = open(context);
    const text = code === 'SERVICE_UNAVAILABLE' ? t('admin.cityEdit.busy') : t('problem.unknown');
    await send(context, way);
    if (way === 'enable') {
      await finished(text);
      await expect(await button('enable', fairTown)).toBeVisible();
      return;
    }
    await expect(await (await inDialog()).findByRole('alert')).toHaveTextContent(text);
    if (way === 'zone') {
      await press('common.cancel');
      await waitFor(() => expect(canvas.getAllByRole('dialog')).toHaveLength(1));
      await expect(await zone()).toHaveValue(TOKYO);
    }
    if (way !== 'disable') await expect(await field('en')).toHaveValue(NEW_NAME.en);
  },
});
export const BusyOnEdit = keptBy('edit', 503, 'SERVICE_UNAVAILABLE');
export const BusyOnZone = keptBy('zone', 503, 'SERVICE_UNAVAILABLE');
export const BusyOnDisable = keptBy('disable', 503, 'SERVICE_UNAVAILABLE');
export const BusyOnEnable = keptBy('enable', 503, 'SERVICE_UNAVAILABLE');
export const FailedOnEdit = keptBy('edit', 500, 'INTERNAL_ERROR');
export const FailedOnZone = keptBy('zone', 500, 'INTERNAL_ERROR');
export const FailedOnDisable = keptBy('disable', 500, 'INTERNAL_ERROR');
export const FailedOnEnable = keptBy('enable', 500, 'INTERNAL_ERROR');

/** Spec 4.3: nothing can be left or sent again while the answer is awaited. */
const pending = (way: Way): Story => {
  let answer: PromiseWithResolvers<void>;
  let api: ReturnType<typeof fakeCities>;
  return {
    render: (args) => <CitiesPage {...args} api={api} />,
    beforeEach: () => {
      answer = Promise.withResolvers();
      const works = fakeCities();
      const changeCity = fn(async (...change: Parameters<typeof works.changeCity>) => {
        await answer.promise;
        return works.changeCity(...change);
      });
      api = { ...works, changeCity };
    },
    play: async (context) => {
      const { canvas, button, dialogButton, escape, closed } = open(context);
      await send(context, way);
      await waitFor(() => expect(api.changeCity).toHaveBeenCalledOnce());
      const used =
        way === 'enable'
          ? await button('enable', fairTown)
          : await dialogButton(
              ({ edit: 'admin.save', zone: 'admin.cityEdit.zoneConfirm' } as const)[
                way as 'edit' | 'zone'
              ] ?? 'admin.disable',
            );
      await expect(used).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(used);
      if (way !== 'enable') {
        const open = canvas.getAllByRole('dialog').length;
        await userEvent.click(await dialogButton('common.cancel'));
        await escape();
        await expect(canvas.getAllByRole('dialog')).toHaveLength(open);
      }
      await expect(api.changeCity).toHaveBeenCalledOnce();
      answer.resolve();
      await closed();
      await expect(await canvas.findByRole('status')).not.toBeEmptyDOMElement();
    },
  };
};
export const PendingEdit = pending('edit');
export const PendingZone = pending('zone');
export const PendingDisable = pending('disable');
export const PendingEnable = pending('enable');

const LONG: AdminCity = { ...adminCityA, name: longName };
/** AC-NFR-01: in every window, with visible focus and in forced colours. */
const longIn = (way: 'edit' | 'zone' | 'disable'): Story => ({
  args: { api: fakeCities([LONG]) },
  parameters: {
    ...{ header: true, window: true, forced: true, windows: SIZES },
    focusAt: [
      [360, 800],
      [1280, 800],
    ],
  },
  play: async (context) => {
    const { button, zone, press, editing, zoneQuestion, disabling } = open(context);
    await userEvent.click(await button(way === 'disable' ? 'disable' : 'edit', LONG));
    if (way === 'disable') return void (await disabling());
    await editing(LONG);
    if (way === 'edit') return;
    await userEvent.selectOptions(await zone(), TOKYO);
    await press('admin.save');
    await zoneQuestion();
  },
});
export const LongNamesEdit = longIn('edit');
export const LongNamesZone = longIn('zone');
export const LongNamesDisable = longIn('disable');
