import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, screen, waitFor } from 'storybook/test';
import { ReasonsPage } from './reasons.tsx';
import {
  cityA,
  duplicate,
  expectHelp,
  failsWith,
  fakeReasons,
  inPanel,
  openCity,
  longName,
  person,
  ready,
  spam,
  texts,
  tooLittle,
} from './story-kit.tsx';
import {
  ADD,
  AT_1024,
  AT_360,
  buttonAt,
  counted,
  expectCards,
  expectTable,
  expectWholeWords,
  expectWidth,
  expectWindows,
  EXTREMES,
  HEADING,
  heldAnswers,
  localeOf,
  pendingRounds,
  pressed,
  refusedRounds,
  toComputer,
  toPhone,
  windowRounds,
} from './tables-story-kit.tsx';

const meta: Meta<typeof ReasonsPage> = {
  title: 'Admin/Rejection reasons/Table',
  component: ReasonsPage,
  decorators: [inPanel],
  parameters: { path: `/cities/${cityA.id}/rejection-reasons`, help: 'rejection-reasons' },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeReasons() },
};
export default meta;
type Story = StoryObj<typeof ReasonsPage>;
type Globals = Record<string, unknown>;

const listed = (globals: Globals) => {
  const t = texts(globals);
  const locale = localeOf(globals);
  return {
    label: t('admin.reasons.link'),
    headers: [t('table.reason'), t('admin.status'), t('table.actions')],
    entries: [spam, duplicate, tooLittle].map(({ name, enabled }) => ({
      ...{ name: name[locale], enabled },
      facts: { [t('admin.status')]: t(enabled ? 'admin.enabled' : 'admin.disabled') },
      buttons: [t('admin.edit'), t(enabled ? 'admin.disable' : 'admin.enable')],
    })),
  };
};
/** The two notes of the page stand above "Add". */
const expectNotes = async (globals: Globals) => {
  const t = texts(globals);
  const add = document.querySelector(ADD)!;
  await expect(add.textContent).toBe(t('admin.reasons.add'));
  for (const note of [t('admin.reasons.seen'), t('admin.reasons.solved')]) {
    const { bottom } = screen.getByText(note).getBoundingClientRect();
    await expect(bottom).toBeLessThan(add.getBoundingClientRect().top);
  }
};

/** stage1-look-admin-tables AC-02 AC-06 AC-NFR-01 */
export const Table1024: Story = {
  args: { api: counted(fakeReasons()) },
  parameters: AT_1024(duplicate.id),
  play: async ({ globals }) => {
    await expectTable(listed(globals), globals);
    await expectNotes(globals);
  },
};
/** AC-03 AC-05 */
export const Cards360: Story = {
  args: { api: fakeReasons() },
  parameters: AT_360,
  play: async ({ globals, args }) => {
    await expectCards(listed(globals), globals);
    await expectNotes(globals);
    await expectWindows(globals);
    const name = `${texts(globals)('admin.enable')}: ${duplicate.name[localeOf(globals)]}`;
    screen.getByRole('button', { name }).click();
    await waitFor(() => expect(screen.queryByRole('button', { name })).toBeNull());
    await expect(args.api.changeReason).toHaveBeenCalledTimes(1);
  },
};
/** AC-NFR-02 */
export const Extremes: Story = {
  args: {
    api: fakeReasons([
      { ...spam, name: longName },
      { ...duplicate, name: longName },
    ]),
  },
  parameters: EXTREMES,
  play: async () => {
    await screen.findByRole('table');
    await expectWholeWords();
    await expectWidth();
  },
};

type Args = ComponentProps<typeof ReasonsPage>;
const refusal = failsWith(409, 'CONFLICT', { errors: [{ field: 'enabled', reason: 'INVALID' }] });
/** The first two "Disable" are refused. */
const refusedTwice = () => {
  const works = fakeReasons();
  let refusals = 0;
  return counted({
    ...works,
    changeReason: fn((...[id, change]: Parameters<Args['api']['changeReason']>) => {
      if (refusals === 2 || change.enabled) return works.changeReason(id, change);
      refusals += 1;
      return refusal();
    }),
  });
};
function OwnServer(page: Args) {
  const [api] = useState(refusedTwice);
  return <ReasonsPage {...page} api={api} />;
}
/** AC-06 */
export const WindowFromRow: Story = {
  render: (args) => <OwnServer {...args} />,
  parameters: {
    rounds: [
      ...windowRounds(tooLittle.id),
      ...refusedRounds(buttonAt(tooLittle.id, 2), pressed('admin.disable')),
      {
        ...{ ...toPhone, open: buttonAt(tooLittle.id, 1), leave: pressed('admin.save') },
        then: buttonAt(tooLittle.id, 1),
      },
      {
        ...{ ...toComputer, open: buttonAt(tooLittle.id, 2), leave: pressed('admin.disable') },
        then: HEADING,
      },
    ],
  },
  play: async () => {
    await screen.findByRole('table');
  },
};
/** The button lets the answer through: the first one fails, the next one is right. */
function HeldServer(page: Args) {
  const [{ api, release }] = useState(() => {
    const works = fakeReasons([{ ...spam, enabled: false }, duplicate]);
    const held = heldAnswers();
    return {
      release: held.release,
      api: counted({
        ...works,
        changeReason: (...change: Parameters<Args['api']['changeReason']>) =>
          held.answer(() => works.changeReason(...change)),
      }),
    };
  });
  return (
    <>
      <ReasonsPage {...page} api={api} />
      <button type="button" data-helper onClick={release}>
        1024
      </button>
    </>
  );
}
/** AC-05 AC-06: the second of two disabled ones. */
export const EnablePending: Story = {
  render: (args) => <HeldServer {...args} />,
  parameters: { rounds: pendingRounds(duplicate.id) },
  play: async () => {
    await screen.findByRole('table');
  },
};
