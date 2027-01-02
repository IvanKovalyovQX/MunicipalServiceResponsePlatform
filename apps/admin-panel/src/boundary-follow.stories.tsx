import type { AdminCity, BoundaryDraft, CityBoundaryPublication } from '@msrp/contracts';
import { formatDay } from '@msrp/ui/dates';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import {
  clock,
  held,
  longNames,
  openEditor,
  small,
  smallSaved,
  smallServer,
  withoutWaiting,
  type EditorPage,
  type Server,
} from './boundary-edit-story-kit.tsx';
import { at, EAST, shape, WEST } from './boundary-example.ts';
import { BoundaryPage, type BoundaryApi } from './boundary-page.tsx';
import { onMap, publicationOf, StandInMap, withoutWork } from './boundary-story-kit.tsx';
import {
  adminCityA,
  adminCityB,
  expectHelp,
  failsWith,
  inPanel,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-district-follow AC-11 AC-NFR-01 ADM-02 ADM-04 */
const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: follow OpenStreetMap',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: smallServer(), map: StandInMap, everyMs: 30 },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;
type Edited = NonNullable<BoundaryDraft['districts'][number]['edited']>;
type Over = Partial<BoundaryApi>;

const TIME = '2027-01-01T08:00:00.000Z';
const edited: Edited = { version: 5, canFollow: true, neighbourIds: [] };
const waits: Edited = { ...edited, followRequestedAt: TIME };
/** With what the server says about these districts. */
const withEdited = (
  given: Readonly<Record<string, Edited>>,
  data: BoundaryDraft = small(),
): BoundaryDraft => ({
  ...data,
  districts: data.districts.map((it) => {
    const own = given[it.districtId];
    return own ? { ...it, edited: own } : it;
  }),
});
const SOURCE: Partial<AdminCity> = {
  source: { relationId: 421866, districtLevel: 9 },
  timezone: 'Pacific/Auckland',
};
const serverOf = (
  start: BoundaryDraft,
  {
    over = {},
    state,
    city = SOURCE,
  }: {
    readonly over?: Over;
    readonly state?: CityBoundaryPublication;
    readonly city?: Partial<AdminCity>;
  } = {},
) => {
  const server = smallServer(start, over);
  server.listAdminCities.mockImplementation(() => Promise.resolve([{ ...adminCityA, ...city }]));
  if (state) server.setPublication(state);
  return server;
};

const key = 'admin.boundary.follow';
function onFollowing(editor: EditorPage) {
  const { t, canvas, names } = editor;
  const entryOf = (id: string) => {
    const found = editor
      .entries('districts')
      .find((it) => it.querySelector('p')?.textContent === names[id]);
    if (!found) throw new Error('The district is not in the list');
    return found;
  };
  /** What the entry says under the name. */
  const says = (id: string, ...keys: string[]) =>
    waitFor(() => {
      const [, ...lines] = [...entryOf(id).querySelectorAll('p')].map((it) => it.textContent);
      return expect(lines).toEqual(keys.map((it) => t(`${key}.${it}` as `${typeof key}.edited`)));
    });
  const label = { follow: t(`${key}.action`), withdraw: t(`${key}.withdraw`) };
  const nameOf = (what: keyof typeof label, id: string) => `${label[what]}: ${names[id]}`;
  const find = (what: keyof typeof label, id = WEST) =>
    canvas.findByRole('button', { name: nameOf(what, id) });
  /** Neither of them, nor for another district. */
  const none = async (id?: string) => {
    const place = id ? within(entryOf(id)) : canvas;
    for (const what of Object.values(label)) {
      await expect(place.queryByRole('button', { name: new RegExp(`^${what}`) })).toBeNull();
    }
  };
  const ask = async () => {
    await userEvent.click(await find('follow'));
    return editor.dialog();
  };
  const confirm = () => editor.answer(t(`${key}.confirm`));
  /** Said once, in a region that was there before. */
  const once = async (text: string) => {
    await canvas.findByText(text);
    const all = canvas.getAllByText(text);
    await expect(all).toHaveLength(1);
    await expect(all[0]!.closest('[role=status], [role=alert]')).not.toBeNull();
  };
  return { entryOf, says, find, none, ask, confirm, once };
}
type Page = EditorPage & ReturnType<typeof onFollowing> & { readonly server: Server };
const plays = (
  start: () => Server,
  play: (page: Page) => Promise<void>,
  more: Partial<Story> = {},
): Story => {
  const server = start();
  return {
    ...more,
    args: { api: server, ...more.args },
    beforeEach: (context) => {
      Object.assign(server, start());
      return (more.beforeEach as ((given: typeof context) => void) | undefined)?.(context);
    },
    play: async (context) => {
      const page = openEditor(context);
      await page.title();
      await page.canvas.findByRole('heading', {
        ...{ level: 2, name: page.t('admin.boundary.districts') },
      });
      await play({ ...page, ...onFollowing(page), server });
    },
  };
};
const sent = (server: Server) =>
  server.followOpenStreetMap.mock.calls.map(([city, district, wanted]) => [city, district, wanted]);
const readAgain = async (server: Server) => {
  await waitFor(() => expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(server.getBoundaryPublication.mock.calls.length).toBeGreaterThanOrEqual(2),
  );
};

/** S1: what each district says, and its button. */
export const EditedAndNot = plays(
  () => serverOf(withEdited({ [WEST]: edited })),
  async ({ says, find, none }) => {
    await find('follow', WEST);
    await says(WEST, 'edited');
    await says(EAST);
    await none(EAST);
  },
);
export const WaitingAndUnlinked = plays(
  () => serverOf(withEdited({ [WEST]: waits, [EAST]: { ...edited, canFollow: false } })),
  async ({ says, find, none }) => {
    await find('withdraw', WEST);
    await says(WEST, 'waiting');
    await says(EAST, 'edited', 'noOsm');
    await none(EAST);
  },
);
export const WithoutASource = plays(
  () =>
    serverOf(withEdited({ [WEST]: { ...edited, canFollow: false } }), {
      city: { timezone: 'Pacific/Auckland' },
    }),
  async ({ says, none }) => {
    await says(WEST, 'edited', 'noSource');
    await none();
  },
);

/** S2: no button, and why. */
const both = withEdited({ [WEST]: edited, [EAST]: waits });
const duringAJob = (state: CityBoundaryPublication) =>
  plays(
    () => serverOf(both, { state }),
    async ({ says, none, find, server }) => {
      await says(WEST, 'edited', 'job');
      await says(EAST, 'waiting', 'job');
      await none();
      // It has finished, and nobody reloads the page.
      server.setPublication(publicationOf());
      await find('follow', WEST);
      await find('withdraw', EAST);
    },
  );
export const DuringAnotherJob = duringAJob(
  publicationOf(undefined, { otherJob: { cityId: adminCityB.id, name: adminCityB.name } }),
);
export const WhileBordersArePublished = duringAJob(publicationOf({ state: 'PUBLISHING' }));
const WIDER = shape([0, 0], [400, 0], [400, 400], [0, 410]);
const inDraft = (state: BoundaryDraft['state']) =>
  plays(
    () =>
      serverOf({
        ...withEdited(
          { [WEST]: edited, [EAST]: waits },
          smallSaved(2, { [WEST]: WIDER, [EAST]: shape([400, 0], [800, 0], [800, 410]) }),
        ),
        state,
      }),
    async ({ t, entryOf, find, none }) => {
      // Taking back is possible all the same.
      await find('withdraw', EAST);
      await expect(within(entryOf(WEST)).getByText(t(`${key}.inDraft`))).toBeVisible();
      await expect(within(entryOf(EAST)).queryByText(t(`${key}.inDraft`))).toBeNull();
      await none(WEST);
    },
  );
export const InTheDraft = inDraft('CURRENT');
export const InAnOldDraft = inDraft('OUT_OF_DATE');
export const WithUnsavedChanges = plays(
  () => serverOf(withEdited({ [WEST]: edited })),
  async ({ t, entryOf, find, none, start, unsaved, press }) => {
    await find('follow');
    await start(1);
    onMap().editing?.onMove(at(0, -10));
    await unsaved(WEST);
    await expect(within(entryOf(WEST)).getByText(t(`${key}.unsaved`))).toBeVisible();
    await none();
    await press('undo');
    await find('follow');
  },
);
export const StateIsNotKnown = plays(
  () => serverOf(both, { over: { getBoundaryPublication: () => held<never>().promise } }),
  async ({ says, none }) => {
    await says(WEST, 'edited');
    await says(EAST, 'waiting');
    await none();
  },
);
export const SilentProcess = plays(
  () => serverOf(both, { state: publicationOf(undefined, { processAnswers: false }) }),
  async ({ find }) => {
    await find('follow', WEST);
    await find('withdraw', EAST);
  },
);

/** S3: what the dialog says, and what only sometimes. */
const full = withEdited({
  [WEST]: { ...edited, neighbourIds: [EAST], osmGone: { dataDate: '2026-12-31T22:30:00.000Z' } },
});
export const EverythingInTheDialog = plays(
  () => serverOf(full, { state: publicationOf(undefined, { reportWaits: true }) }),
  async ({ t, names, locale, server, ask, closed, find }) => {
    const inDialog = await ask();
    // In the time zone of the city.
    const date = formatDay('2026-12-31T22:30:00.000Z', 'Pacific/Auckland', locale);
    for (const text of [
      ...[t(`${key}.title`), t(`${key}.text`, { district: names[WEST] }), t(`${key}.back`)],
      ...[t(`${key}.neighbours`, { districts: names[EAST] }), t(`${key}.gone`, { date })],
      t(`${key}.reportWaits`),
    ]) {
      await expect(inDialog.getByText(text)).toBeVisible();
    }
    await expect(inDialog.queryByRole('checkbox')).toBeNull();
    await userEvent.click(inDialog.getByRole('button', { name: t('common.cancel') }));
    await closed();
    await expect(await find('follow')).toHaveFocus();
    await expect(sent(server)).toEqual([]);
  },
);
export const ShortDialog = plays(
  () => serverOf(withEdited({ [WEST]: edited })),
  async ({ t, names, ask }) => {
    await ask();
    const lines = [...document.querySelectorAll('dialog p')].map((it) => it.textContent);
    await expect(lines).toEqual([t(`${key}.text`, { district: names[WEST] }), t(`${key}.back`)]);
  },
);
export const GoneOnAnUnknownDate = plays(
  () => serverOf(withEdited({ [WEST]: { ...edited, osmGone: {} } })),
  async ({ t, ask }) => {
    await expect((await ask()).getByText(t(`${key}.goneUndated`))).toBeVisible();
  },
);

/** S4: one request with what was seen, and the work on another district stays. */
export const AskedAndTakenBack = plays(
  () => serverOf(withEdited({ [WEST]: edited })),
  async (page) => {
    const { t, names, server, ask, closed, once, find, says, heading, hasNot } = page;
    const { chooseDistrict, type, unsaved } = page;
    await chooseDistrict(EAST);
    await type('pointNumber', '3');
    onMap().editing?.onMove(at(810, 410));
    await unsaved(EAST);
    const inDialog = await ask();
    await userEvent.dblClick(inDialog.getByRole('button', { name: t(`${key}.confirm`) }));
    await closed();
    const done = t(`${key}.done`, { district: names[WEST] });
    await once(done);
    await expect(sent(server)).toEqual([[adminCityA.id, WEST, { follow: true, version: 5 }]]);
    await readAgain(server);
    await says(WEST, 'waiting');
    await expect(heading()).toHaveFocus();

    await userEvent.click(await find('withdraw'));
    await once(t(`${key}.withdrawn`, { district: names[WEST] }));
    await hasNot(done);
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(sent(server).slice(1)).toEqual([
      [adminCityA.id, WEST, { follow: false, version: 6 }],
    ]);
    await find('follow');
    await expect(heading()).toHaveFocus();
    await unsaved(EAST);
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(3);
  },
);

/** S5: nothing is sent again, and the page looks at everything again. */
const notDone = (
  follow: BoundaryApi['followOpenStreetMap'],
  textOf: (page: Page) => string,
  isOver = false,
) =>
  plays(
    () => serverOf(withEdited({ [WEST]: edited }), { over: { followOpenStreetMap: follow } }),
    async (page) => {
      const { server, ask, confirm, closed, once, find } = page;
      await ask();
      await confirm();
      await waitFor(() => expect(sent(server)).toHaveLength(1));
      if (isOver) clock.end();
      await closed();
      await once(textOf(page));
      await readAgain(server);
      await find('follow');
      await once(textOf(page));
      await expect(sent(server)).toHaveLength(1);
      await expect(document.activeElement).not.toBe(document.body);
    },
    isOver ? { beforeEach: withoutWaiting } : {},
  );
export const Refused = notDone(failsWith(409, 'CONFLICT'), ({ t }) => t(`${key}.refused`));
export const Busy = notDone(failsWith(503, 'SERVICE_UNAVAILABLE'), ({ t }) => t(`${key}.busy`));
export const NoAnswer = notDone(
  () => held<void>().promise,
  ({ t }) => t(`${key}.noAnswer`),
  true,
);
export const Forbidden = notDone(failsWith(403, 'FORBIDDEN'), ({ t }) => t('problem.forbidden'));

/** S9: by keyboard only, on a phone, with long names and without a map. */
export const ByKeyboardOnAPhone = plays(
  () => serverOf(longNames(full), { state: publicationOf(undefined, { reportWaits: true }) }),
  async (page) => {
    const { t, canvas, locale, server, dialog, closed, once, heading } = page;
    await expect(window.innerWidth).toBe(360);
    const name = longNames(full).districts[0]!.name[locale];
    onMap().onError();
    const opener = await canvas.findByRole('button', { name: `${t(`${key}.action`)}: ${name}` });
    await waitFor(() =>
      expect(
        canvas.queryByRole('button', { name: new RegExp(t('admin.boundary.show')) }),
      ).toBeNull(),
    );
    opener.focus();
    await userEvent.keyboard('{Enter}');
    const inDialog = await dialog();
    const box = document.querySelector('dialog')!;
    await waitFor(() => expect(box.contains(document.activeElement)).toBe(true));
    await expect(box.scrollWidth).toBeLessThanOrEqual(360);
    inDialog.getByRole('button', { name: t('common.cancel') }).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await expect(opener).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    (await dialog()).getByRole('button', { name: t(`${key}.confirm`) }).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await once(t(`${key}.done`, { district: name }));
    await expect(heading()).toHaveFocus();
    const back = await canvas.findByRole('button', { name: `${t(`${key}.withdraw`)}: ${name}` });
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    back.focus();
    await userEvent.keyboard('{Enter}');
    await once(t(`${key}.withdrawn`, { district: name }));
    await expect(heading()).toHaveFocus();
    await expect(sent(server)).toHaveLength(2);
  },
  { parameters: { windowSize: { width: 360, height: 640 } } },
);
