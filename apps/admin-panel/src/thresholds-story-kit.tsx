import type { AdminDepartment, AdminUnit, ChangeOverdueThreshold, Locale } from '@msrp/contracts';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { cityA, failsWith, repair, road, texts } from './story-kit.tsx';
import type { ThresholdsApi } from './thresholds.tsx';

/** Test data and helpers for the stories of the thresholds page only. */
const place = (id: string, uk: string, en: string, active = true) => ({
  ...{ id: `district-${id}`, name: { uk, en }, active },
});
/** The order of their names differs between the languages. */
export const south = place('south', 'Південний', 'South');
export const north = place('north', 'Північний', 'North');
export const east = place('east', 'Східний', 'East', false);
type District = typeof south;

export const unitOf = (
  department: AdminDepartment,
  district: District,
  overdueThresholdPercent = 20,
): AdminUnit => ({
  ...{ id: `${department.id}-${district.id}`, departmentId: department.id },
  ...{ districtId: district.id, districtName: district.name, districtActive: district.active },
  overdueThresholdPercent,
});
export const cityUnits = [
  ...[unitOf(road, east, 99), unitOf(road, south, 1), unitOf(road, north)],
  ...[unitOf(repair, east), unitOf(repair, south, 35), unitOf(repair, north)],
];

/** A server that keeps what it is told and refuses a stale change. */
export function fakeThresholds(
  start: readonly AdminUnit[] = cityUnits,
  over: Partial<ThresholdsApi> = {},
) {
  let list = [...start];
  /** Also a change by somebody else. */
  const store = (id: string, overdueThresholdPercent: number) => {
    list = list.map((it) => (it.id === id ? { ...it, overdueThresholdPercent } : it));
  };
  return {
    listUnits: fn<ThresholdsApi['listUnits']>(() => Promise.resolve([...list])),
    listDepartments: fn<ThresholdsApi['listDepartments']>(() => Promise.resolve([road, repair])),
    changeThreshold: fn((id: string, { seenPercent, percent }: ChangeOverdueThreshold) => {
      const known = list.find((it) => it.id === id);
      if (!known) return failsWith(404, 'NOT_FOUND')();
      if (known.overdueThresholdPercent !== seenPercent) {
        return failsWith(409, 'VERSION_CONFLICT')();
      }
      store(id, percent);
      return Promise.resolve({ ...known, overdueThresholdPercent: percent });
    }),
    store,
    ...over,
  };
}

interface Shown {
  readonly canvasElement: HTMLElement;
  readonly globals: Record<string, unknown>;
}
/** The page as an admin meets it, in the language of the story. */
export function open({ canvasElement, globals }: Shown) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const of = (department: AdminDepartment, district: District) => ({
    ...{ department: department.name[locale], district: district.name[locale] },
  });
  const button = (department: AdminDepartment, district: District) => {
    const names = of(department, district);
    const name = `${t('admin.routes.change')}: ${names.department}, ${names.district}`;
    return canvas.findByRole('button', { name });
  };
  /** The text of one row, with that of its button. */
  const row = async (department: AdminDepartment, district: District) =>
    (await button(department, district)).closest('li')?.textContent;
  const shows = async (department: AdminDepartment, district: District, percent: number) =>
    waitFor(async () =>
      expect(await row(department, district)).toContain(t('admin.thresholds.value', { percent })),
    );
  const dialog = async () => within(await canvas.findByRole('dialog'));
  const field = async () =>
    (await dialog()).getByRole('textbox', { name: t('admin.thresholds.percent') });
  const type = async (text: string) => {
    await userEvent.clear(await field());
    if (text !== '') await userEvent.type(await field(), text);
  };
  const saveButton = async () => (await dialog()).getByRole('button', { name: t('admin.save') });
  const save = async () => userEvent.click(await saveButton());
  const cancel = async () =>
    userEvent.click((await dialog()).getByRole('button', { name: t('common.cancel') }));
  const noDialog = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  const heading = () => canvas.getByRole('heading', { level: 1 });
  const title = t('admin.thresholds.title', { city: cityA.name[locale] });
  /** The message stands in the window, and the focus at the start of the page. */
  const finished = async (text: string) => {
    await noDialog();
    await waitFor(() => expect(canvas.getByText(text)).toBeVisible());
    await waitFor(() => expect(heading()).toHaveFocus());
    const { top, bottom } = canvas.getByText(text).getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
  };
  return {
    ...{ t, canvas, locale, of, button, row, shows, dialog, field, type, saveButton, save },
    ...{ cancel, noDialog, heading, title, finished },
  };
}
