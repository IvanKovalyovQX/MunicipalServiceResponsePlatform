import type { AnalyticsSummary } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { heading, main, Portal, type Globals } from './portal-story-kit.tsx';
import { CITY, january, march, preparing, withoutComplaints } from './statistics/story-data.ts';
import { button } from './statistics/export-story-kit.tsx';
import {
  type Answer,
  asked,
  down,
  expectStops,
  field,
  helpOnPage,
  never,
  ok,
  PATIENCE,
  refresh,
  refusal,
  rowsOf,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { PHONE, platformAdmin, texts } from './story-kit.tsx';

/** stage2-city-statistics AC-10 AC-NFR-02: what the page says when figures are late, partial or absent. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics states',
  component: Portal,
  args: { path: '/statistics' },
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

/** All that a screen reader is told about the state, in one region. */
const state = () => {
  const [region] = main().getAllByRole('status');
  return [...(region?.children ?? [])].map(textOf);
};
const time = (globals: Globals) =>
  texts(globals)('statistics.asOf', {
    time: globals.locale === 'en' ? '30 March 2026 at 15:00' : '30 березня 2026 р. о 15:00',
  });
const expectNoFigures = async () => {
  await expect(screen.queryByRole('table')).toBeNull();
  await expect(screen.getByRole('main')).not.toHaveTextContent(/\d%|\d [dд]/);
};

type Text =
  'statistics.preparing' | 'statistics.incomplete' | 'statistics.late' | 'statistics.unknownTime';
interface Expected {
  readonly hasTime?: boolean;
  readonly notices: readonly Text[];
  readonly hasFigures?: boolean;
}
const showing = (
  summary: AnalyticsSummary,
  { hasTime = true, notices, hasFigures = true }: Expected,
): Story => ({
  beforeEach: visit(() => ok(summary)),
  play: async ({ globals }) => {
    const t = texts(globals);
    await screen.findByRole('button', { name: t('statistics.refresh') });
    await expect(state()).toEqual([
      ...(hasTime ? [time(globals)] : []),
      ...notices.map((notice) => t(notice)),
    ]);
    if (hasFigures) await expect(rowsOf(await table(globals))).toHaveLength(6);
    else await expectNoFigures();
    await expect(main().queryByRole('alert')).toBeNull();
  },
});

export const Complete = showing(march, { notices: [] });
export const Preparing = showing(preparing, {
  ...{ notices: ['statistics.preparing'], hasFigures: false },
});
export const PreparingAndUnknown = showing(
  { ...preparing, upToDateAt: null, isLate: true },
  {
    hasTime: false,
    notices: ['statistics.preparing', 'statistics.unknownTime'],
    hasFigures: false,
  },
);
export const Incomplete = showing(
  { ...march, history: 'INCOMPLETE' },
  { notices: ['statistics.incomplete'] },
);
export const Late = showing({ ...march, isLate: true }, { notices: ['statistics.late'] });
export const TimeUnknown = showing(
  { ...march, upToDateAt: null, isLate: true },
  { hasTime: false, notices: ['statistics.unknownTime'] },
);
/** AC-NFR-02: every warning at once, also in a narrow window. */
export const LateAndIncomplete = showing(
  { ...march, isLate: true, history: 'INCOMPLETE' },
  { notices: ['statistics.late', 'statistics.incomplete'] },
);

export const Loading: Story = {
  beforeEach: visit(never),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    await expect(await main().findByText(texts(globals)('common.loading'))).toBeVisible();
    await expect(state()).toEqual([]);
    await expectNoFigures();
  },
};

/** Spec 4.9: zeros and dashes are true here, and are not an error. */
export const WithoutComplaints: Story = {
  beforeEach: visit(() => ok(withoutComplaints)),
  play: async ({ globals }) => {
    const t = texts(globals);
    const none = `—${t('statistics.noData')}`;
    const values = rowsOf(await table(globals)).map(([, ...figures]) => figures);
    const zeros = ['0', '0', '0'];
    const dashes = [none, none, none];
    await expect(values).toEqual([zeros, zeros, dashes, dashes, dashes, dashes]);
    const overdue = screen.getByRole('heading', { name: t('statistics.name.overdue') });
    await expect(textOf(overdue.nextElementSibling)).toBe(none);
    const months = screen.getByRole('combobox', { name: t('statistics.kind.month') });
    await expect(within(months).getAllByRole('option')).toHaveLength(1);
  },
};

/** AC-10 AC-NFR-02: an error has "Try again", which reads again and keeps the focus at the result. */
const failing = (failure: Answer, text: 'problem.temporary' | 'problem.network'): Story => {
  let answer = failure;
  return {
    beforeEach: () => {
      answer = failure;
      return visit((query) => answer(query))();
    },
    play: async ({ globals }) => {
      const t = texts(globals);
      await heading(t('statistics.title'));
      const alert = await main().findByRole('alert', undefined, PATIENCE);
      await expect(alert).toHaveTextContent(t(text));
      await expect(state()).toEqual([]);
      await expectNoFigures();
      const before = asked().length;
      answer = () => ok(january);
      await userEvent.click(within(alert).getByRole('button', { name: t('state.retry') }));
      const figures = await table(globals);
      await expect(asked()).toHaveLength(before + 1);
      await expect(document.activeElement).toContainElement(figures);
      await expect(document.activeElement).not.toBe(document.body);
      await expect(main().queryByRole('alert')).toBeNull();
    },
  };
};
export const Unavailable = failing(down, 'problem.temporary');
export const ServiceStopped = failing(
  () => refusal(502, 'UPSTREAM_UNAVAILABLE'),
  'problem.temporary',
);
export const NoAnswer = failing(() => Promise.reject(new TypeError('offline')), 'problem.network');
/** The error itself, for the accessibility checks. */
export const ErrorStays: Story = {
  beforeEach: visit(down),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    const alert = await main().findByRole('alert', undefined, PATIENCE);
    await expect(alert).toHaveTextContent(texts(globals)('problem.temporary'));
  },
};

/** AC-10 A-5: one request for a press, and the new figures. */
export const Refresh: Story = {
  beforeEach: visit(() => ok(asked().length > 1 ? january : march)),
  play: async ({ globals }) => {
    const first = rowsOf(await table(globals));
    await expect(asked()).toHaveLength(1);
    await userEvent.click(refresh(globals));
    await waitFor(async () => expect(rowsOf(await table(globals))).not.toEqual(first));
    await expect(refresh(globals)).toHaveFocus();
    await expect(asked()).toHaveLength(2);
  },
};

/** AC-10: the last figures stay with their time, and an alert says what went wrong. */
export const RefreshFails: Story = {
  beforeEach: visit(() => (asked().length > 1 ? down() : ok(march))),
  play: async ({ globals }) => {
    const t = texts(globals);
    const first = rowsOf(await table(globals));
    await userEvent.click(refresh(globals));
    const alert = await main().findByRole('alert', undefined, PATIENCE);
    await expect(alert).toHaveTextContent(t('problem.temporary'));
    await expect(rowsOf(await table(globals))).toEqual(first);
    await expect(state()).toEqual([time(globals)]);
    await expect(refresh(globals)).toHaveFocus();
  },
};

/** AC-10 D-4: a return to the window reads once. An open page asks nothing by itself. */
export const ReturnToWindow: Story = {
  beforeEach: visit(() => ok(march)),
  play: async ({ globals }) => {
    await table(globals);
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    await expect(asked()).toHaveLength(1);
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(asked()).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect(asked()).toHaveLength(2);
  },
};

/** AC-10: figures of one period never stand under the name of another, also when seen before. */
export const ChangePeriod: Story = {
  args: { path: '/statistics?period=2026-01' },
  beforeEach: visit((query) => {
    if (query.get('period') === '2025-12') return never();
    return asked().length > 2 ? never() : ok(january);
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await table(globals);
    const field = screen.getByRole('combobox', { name: t('statistics.kind.month') });
    for (const period of ['2025-12', '2026-01']) {
      await userEvent.selectOptions(field, period);
      await expect(main().getByText(t('common.loading'))).toBeVisible();
      await expect(state()).toEqual([]);
      await expectNoFigures();
      // The choice is still there, with the same field.
      await expect(field).toHaveValue(period);
      await expect(field).toBeVisible();
    }
    await expect(asked()).toHaveLength(3);
  },
};

/** AC-NFR-02: city, period, parts, "Refresh" and the files (stage2-report-export) by the keyboard. */
const byKeyboard = (parameters: object): Story => ({
  args: { path: `/statistics?cityId=${CITY}` },
  parameters,
  beforeEach: visit(() => ok(march), platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await screen.findByRole('button', { name: t('statistics.refresh') });
    const city = await screen.findByRole('combobox', { name: t('statistics.city') });
    // stage2-help-statistics AC-NFR-01: the link is before the fields, and Enter opens it.
    const help = main().getAllByRole('link')[0]!;
    const opened = fn((event: Event) => event.preventDefault());
    help.addEventListener('click', opened);
    city.focus();
    await userEvent.tab({ shift: true });
    await expect(help).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(opened).toHaveBeenCalledOnce();
    await expectStops([city]);
    const stops = [
      screen.getByRole('radio', { name: t('statistics.kind.month') }),
      screen.getByRole('combobox', { name: t('statistics.kind.month') }),
      ...[field(globals, 'district'), field(globals, 'department')],
      // The names of the districts and departments, then the row at the end (stage2-statistics-breakdown).
      ...main().getAllByRole('button'),
    ];
    await expect(stops).toHaveLength(14);
    const files = stops.splice(-3);
    await expect(files).toEqual([
      button(globals, 'Csv'),
      button(globals, 'Xlsx'),
      button(globals, 'Pdf'),
    ]);
    await expectStops(stops);
    await expect(refresh(globals)).toHaveFocus();
    const before = asked().length;
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await expect(refresh(globals)).toHaveFocus();
    await expectStops(files);
  },
});
export const Keyboard = byKeyboard({});
export const KeyboardOnPhone = byKeyboard(PHONE);
