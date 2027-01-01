import type {
  AdminCity,
  ChangeCity,
  CreateCity,
  Locale,
  LocalizedText,
  MapSource,
  WantedMapSource,
} from '@msrp/contracts';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';
import type { CitiesApi } from './cities.tsx';
import { relationIn } from './screens/city-fields.tsx';
import { exampleRouting, exampleStaff } from './readiness-example.ts';
import { adminCityA, adminCityB, failsWith, fairTown, rowOf, texts } from './story-kit.tsx';

/** stage3-new-city: added, without a map. */
export const newTown: AdminCity = {
  ...{ id: '44444444-4444-4444-8444-444444444444', enabled: false, version: 1 },
  ...{ name: { uk: 'Нове місто', en: 'New Town' }, timezone: 'Europe/Kyiv' },
  ...{ defaultLanguage: 'uk', awaitsOpening: true, hasMap: false },
  source: { relationId: 421866, districtLevel: 10 },
};
const toSource = ({ boundary, districtLevel }: WantedMapSource): MapSource => ({
  ...{ relationId: relationIn(boundary), districtLevel },
});

/** As `fakeApi`, for the cities. `store` is a change by somebody else. */
export function fakeCities(
  start: readonly AdminCity[] = [adminCityA, adminCityB, fairTown],
  over: Partial<CitiesApi> = {},
) {
  let list = [...start];
  const store = (id: string, next: Partial<AdminCity>) => {
    list = list.map((it) => (it.id === id ? { ...it, ...next, version: it.version + 1 } : it));
    return list.find((it) => it.id === id) ?? adminCityA;
  };
  return {
    listAdminCities: fn<CitiesApi['listAdminCities']>(() => Promise.resolve([...list])),
    createCity: fn<CitiesApi['createCity']>(({ source, ...city }: CreateCity) => {
      const added = { ...newTown, id: 'city-added', ...city, source: toSource(source) };
      list = [...list, added];
      return Promise.resolve(added);
    }),
    changeCity: fn<CitiesApi['changeCity']>((id, { version, source, ...next }: ChangeCity) => {
      const known = list.find((it) => it.id === id);
      if (known?.version !== version) return failsWith(409, 'VERSION_CONFLICT')();
      const isOpened = next.enabled && known.awaitsOpening;
      return Promise.resolve(
        store(id, {
          ...{ ...next, ...(source && { source: toSource(source) }) },
          ...(isOpened && { awaitsOpening: false }),
        }),
      );
    }),
    listRouting: fn<CitiesApi['listRouting']>(() => Promise.resolve(exampleRouting)),
    listStaffAccounts: fn<CitiesApi['listStaffAccounts']>(() => Promise.resolve(exampleStaff)),
    store,
    ...over,
  };
}

interface Shown {
  readonly canvasElement: HTMLElement;
  readonly globals: Record<string, unknown>;
}
type Key =
  | 'admin.save'
  | 'admin.disable'
  | 'common.cancel'
  | 'admin.cityEdit.zoneConfirm'
  | 'admin.newCity.submit'
  | 'admin.newCity.openConfirm';

/** The page as an admin meets it, in the language of the story. */
export function open({ canvasElement, globals }: Shown) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const button = (
    action: 'edit' | 'disable' | 'enable' | 'open',
    { name }: AdminCity = adminCityA,
  ) => {
    const text = t(action === 'open' ? 'admin.newCity.open' : `admin.${action}`);
    return canvas.findByRole('button', { name: `${text}: ${name[locale]}` });
  };
  /** By its title: a confirmation can lie over the form. */
  const dialog = async (title: string) =>
    within((await canvas.findByRole('heading', { level: 2, name: title })).closest('dialog')!);
  const editing = ({ name }: AdminCity = adminCityA) =>
    dialog(t('admin.cityEdit.editTitle', { city: name[locale] }));
  const zoneQuestion = () => dialog(t('admin.cityEdit.zoneTitle'));
  const disabling = () => dialog(t('admin.cityEdit.disableTitle'));
  /** The uppermost one. */
  const inDialog = async () => within((await canvas.findAllByRole('dialog')).at(-1)!);
  const field = async (language: keyof LocalizedText) =>
    (await inDialog()).getByRole('textbox', {
      name: t(language === 'uk' ? 'admin.nameUk' : 'admin.nameEn'),
    });
  const zone = async () =>
    (await inDialog()).getByRole<HTMLSelectElement>('combobox', {
      name: t('admin.cityEdit.timezone'),
    });
  const language = async () =>
    (await inDialog()).getByRole<HTMLSelectElement>('combobox', {
      name: t('admin.cityLanguage.label'),
    });
  const typeNames = async (name: LocalizedText) => {
    for (const language of ['uk', 'en'] as const) {
      await userEvent.clear(await field(language));
      if (name[language]) await userEvent.type(await field(language), name[language]);
    }
  };
  const dialogButton = async (key: Key) => (await inDialog()).getByRole('button', { name: t(key) });
  const press = async (key: Key) => userEvent.click(await dialogButton(key));
  /** What the browser does when Escape is pressed. */
  const escape = async () => {
    const top = (await canvas.findAllByRole('dialog')).at(-1)!;
    void fireEvent(top, new Event('cancel', { cancelable: true }));
  };
  const closed = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  /** Announced, and the dialog is gone. */
  const finished = async (text: string) => {
    const message = await canvas.findByText(text);
    await expect(message.closest('[role=status]')).not.toBeNull();
    await closed();
  };
  const heading = () => canvas.getByRole('heading', { level: 1 });
  const names = async () =>
    (await canvas.findAllByRole('rowheader')).map(({ textContent }) => textContent);
  const row = ({ name }: AdminCity) => rowOf(canvasElement, name[locale]);
  return {
    ...{
      t,
      canvas,
      locale,
      button,
      editing,
      zoneQuestion,
      disabling,
      inDialog,
      field,
      zone,
      language,
    },
    ...{ typeNames, dialogButton, press, escape, closed, finished, heading, names, row },
  };
}
