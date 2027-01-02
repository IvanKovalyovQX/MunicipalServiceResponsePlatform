import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import type { resources } from '@msrp/i18n';
import { formatTime } from '@msrp/ui/dates';
import { expect, spyOn, userEvent, waitFor } from 'storybook/test';
import { cityOf, EAST, savedCity, WEST } from './boundary-example.ts';
import { fakeBoundaries, onMap, open } from './boundary-story-kit.tsx';
import { formatDegrees } from './boundary.ts';
import { TASK_LIMIT_MS } from './in-time.ts';
import { adminCityA } from './story-kit.tsx';

/** The small city of `boundary-example`, as the city of the stories. */
const ours = (data: BoundaryDraft): BoundaryDraft => ({ ...data, cityId: adminCityA.id });
export const small = (west?: Outline, east?: Outline) => ours(cityOf(west, east));
export const smallSaved = (...given: Parameters<typeof savedCity>) => ours(savedCity(...given));
export const smallServer = (start = small(), over: Parameters<typeof fakeBoundaries>[1] = {}) =>
  fakeBoundaries(start, over);
export type Server = ReturnType<typeof fakeBoundaries>;

const LONG = {
  uk: 'Староконстантинопільськопереяславськохмельницький район міста',
  en: 'Northwesternsuperextraordinarilyunbrokennameofa District City',
};
/** Every district with a name of 60 characters and more. */
export const longNames = (data: BoundaryDraft): BoundaryDraft => ({
  ...data,
  districts: data.districts.map((it, index) => ({
    ...it,
    name: { uk: `${LONG.uk} ${index}`, en: `${LONG.en} ${index}` },
  })),
});

const edit = 'admin.boundary.edit';
type Key = keyof (typeof resources)['uk']['translation']['admin']['boundary']['edit'];
const [WEST_NAME, EAST_NAME] = cityOf().districts.map(({ name }) => name);

/** The page in the hands of an admin who edits. */
export function openEditor(context: Parameters<typeof open>[0]) {
  const page = open(context);
  const { t, canvas, locale } = page;
  const names: Readonly<Record<string, string>> = {
    [WEST]: WEST_NAME![locale],
    [EAST]: EAST_NAME![locale],
  };
  const text = (key: Key): string => t(`admin.boundary.edit.${key}`);
  const button = (key: Key) => canvas.getByRole('button', { name: text(key) });
  const press = (key: Key) => userEvent.click(button(key));
  const field = (key: Key) => canvas.getByLabelText<HTMLInputElement>(text(key));
  const type = async (key: Key, value: string) => {
    await userEvent.clear(field(key));
    if (value) await userEvent.type(field(key), value);
  };
  const isOff = (key: Key, off = true) =>
    off
      ? expect(button(key)).toHaveAttribute('aria-disabled', 'true')
      : expect(button(key)).not.toHaveAttribute('aria-disabled');
  const chooseDistrict = async (id: string) => {
    await canvas.findByLabelText(text('district'));
    await userEvent.selectOptions(field('district'), names[id]!);
  };
  const point = (n: number, total: number) => page.has(t(`${edit}.pointOf`, { n, total }));
  const isAt = async ([longitude, latitude]: Position) => {
    await waitFor(() => expect(field('latitude')).toHaveValue(formatDegrees(latitude, locale)));
    await expect(field('longitude')).toHaveValue(formatDegrees(longitude, locale));
  };
  /** Opens the page and chooses a point of West by its number. */
  const start = async (number = 1) => {
    await page.title();
    await chooseDistrict(WEST);
    await type('pointNumber', String(number));
  };
  /** Said to screen readers, in a region that was there before. */
  const said = async (what: string) =>
    expect((await canvas.findByText(what)).closest('[role=status]')).not.toBeNull();
  /** With its button in the keyboard's hands, which then stays there. */
  const byKey = async (key: Key) => {
    button(key).focus();
    await userEvent.keyboard('{Enter}');
  };
  const saidMoved = ([longitude, latitude]: Position) =>
    said(
      t(`${edit}.moved`, {
        longitude: formatDegrees(longitude, locale),
        latitude: formatDegrees(latitude, locale),
      }),
    );
  const unsaved = (...ids: string[]) =>
    ids.length > 0
      ? page.has(t(`${edit}.unsaved`, { districts: ids.map((id) => names[id]).join(', ') }))
      : waitFor(() => expect(canvas.queryByText(text('tabOnly'))).toBeNull());
  const alert = async (what: string) => {
    const all = await canvas.findAllByText(what);
    await expect(all.some((it) => it.closest('[role=alert]'))).toBe(true);
  };
  const timeOf = (time: string) => formatTime(time, 'Pacific/Auckland', locale);
  const heading = () => canvas.getByRole('heading', { level: 1 });
  const answer = async (name: string) =>
    userEvent.click((await page.dialog()).getByRole('button', { name }));
  const drawn = (id: string) =>
    onMap().draft.find(({ districtId }) => districtId === id)?.outline.coordinates[0]![0];
  return {
    ...page,
    ...{ names, text, button, press, field, type, isOff, chooseDistrict, point, isAt, start },
    ...{ byKey, said, saidMoved, unsaved, alert, heading, answer, drawn, timeOf },
  };
}
export type EditorPage = ReturnType<typeof openEditor>;
/** What was sent to be saved, in the order of sending. */
export const sentTo = (server: Server) =>
  server.saveBoundaryDraft.mock.calls.map(([, change]) => change);
/** A promise that the story itself answers. */
export function held<T>() {
  let give: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (give = resolve));
  return { promise, give };
}

/** What waits for the end of a request, so that a story need not wait for it. */
export const clock: { end: () => void } = { end: () => undefined };
/** For `beforeEach`. */
export const withoutWaiting = () => {
  const wait = window.setTimeout.bind(window);
  clock.end = () => undefined;
  spyOn(window, 'setTimeout').mockImplementation(((act: () => void, ms?: number) => {
    if (ms !== TASK_LIMIT_MS) return wait(act, ms);
    clock.end = act;
    return 0;
  }) as typeof setTimeout);
};
