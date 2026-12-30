import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';
import {
  answers,
  becomes,
  heading,
  hrefs,
  main,
  now,
  Portal,
  type Globals,
} from './portal-story-kit.tsx';
import { CITY, january, march, OTHER_CITY, thirdQuarter } from './statistics/story-data.ts';
import {
  asked,
  isEnglish,
  ok,
  refusal,
  rowsOf,
  table,
  textOf,
  visit,
  type Answer,
} from './statistics/story-kit.tsx';
import { executor, expectHelp, PHONE, platformAdmin, portalAdmin, texts } from './story-kit.tsx';

/** stage2-city-statistics: the page "Statistics". */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics',
  component: Portal,
  args: { path: '/statistics' },
};
export default meta;
type Story = StoryObj<typeof Portal>;

const ABOUT = ['submitted', 'resolved', 'rejected', 'average', 'onTime', 'reopened'] as const;

/** AC-08 ANL-02: names, values, differences and explanations. */
export const January: Story = {
  args: { path: '/statistics?period=2026-01' },
  beforeEach: visit(() => ok(january)),
  play: async ({ globals }) => {
    const t = texts(globals);
    const figures = await table(globals);
    const columns = within(figures).getAllByRole('columnheader').map(textOf);
    const page = textOf(screen.getByRole('main'));
    if (isEnglish(globals)) {
      await expect(page).toContain('Data as of 30 March 2026 at 15:00');
      await expect(page).toContain(
        '1 January 2026 – 31 January 2026, compared with 1 December 2025 – 31 December 2025',
      );
      await expect(columns).toEqual(['Metric', 'Selected period', 'Period before', 'Difference']);
      await expect(rowsOf(figures)).toEqual([
        ['Submitted', '3', '3', '0'],
        ['Resolved', '3', '3', '0'],
        ['Rejected, %', '25.0% (1 of 4)', '25.0% (1 of 4)', '0.0 pp'],
        ['Average resolution time', '25 d 16 h', '5 d 12 h', '+20 d 4 h'],
        ['Resolved on time, %', '33.3% (1 of 3)', '100.0% (3 of 3)', '\u221266.7 pp'],
        ['Reopened, %', '0.0% (0 of 3)', '66.7% (2 of 3)', '\u221266.7 pp'],
      ]);
      await expect(page).toContain('30.0% (3 of 10)');
    } else {
      await expect(page).toContain('Дані станом на 30 березня 2026 р. о 15:00');
      await expect(page).toContain('порівняно з 1 грудня 2025 р. – 31 грудня 2025 р.');
      await expect(columns).toEqual([
        ...['Показник', 'Вибраний період', 'Попередній період', 'Різниця'],
      ]);
      await expect(rowsOf(figures)).toEqual([
        ['Подано', '3', '3', '0'],
        ['Вирішено', '3', '3', '0'],
        ['Відхилено, %', '25,0% (1 з 4)', '25,0% (1 з 4)', '0,0 в. п.'],
        ['Середній час вирішення', '25 дн 16 год', '5 дн 12 год', '+20 дн 4 год'],
        ['Вирішено вчасно, %', '33,3% (1 з 3)', '100,0% (3 з 3)', '\u221266,7 в. п.'],
        ['Повторно відкрито, %', '0,0% (0 з 3)', '66,7% (2 з 3)', '\u221266,7 в. п.'],
      ]);
      await expect(page).toContain('30,0% (3 з 10)');
    }
    for (const metric of ABOUT) await expect(page).toContain(t(`statistics.about.${metric}`));
    await expect(page).toContain(t('statistics.about.overdue'));
    // No picture, no colour that judges a figure, and no help yet (D-3, D-5).
    await expect(screen.getByRole('main').querySelector('svg:not(select ~ svg), img')).toBeNull();
    const colours = [...figures.querySelectorAll('td div')].map((it) => getComputedStyle(it).color);
    await expect(new Set(colours).size).toBe(1);
    await expectHelp(globals, undefined);
    await expect(main().queryByRole('alert')).toBeNull();
    // A person of one city has nothing to choose there.
    await expect(screen.queryByLabelText(t('statistics.city'))).toBeNull();
    await expect(asked()).toEqual(['?period=2026-01']);
  },
};

/** AC-08 A-4: nothing was resolved before, so there is nothing to compare with. */
export const EmptyPeriodBefore: Story = {
  args: { path: '/statistics?period=2025-Q3' },
  beforeEach: visit(() => ok(thirdQuarter)),
  play: async ({ globals }) => {
    const figures = await table(globals);
    const none = `—${texts(globals)('statistics.noData')}`;
    const [submitted, , , average, onTime] = rowsOf(figures).map(([, ...values]) => values);
    await expect(submitted).toEqual(['1', '0', '+1']);
    const [days, share] = isEnglish(globals)
      ? ['56 d 12 h', '0.0% (0 of 1)']
      : ['56 дн 12 год', '0,0% (0 з 1)'];
    await expect(average).toEqual([days, none, none]);
    await expect(onTime).toEqual([share, none, none]);
    // The dash is only seen, the words are only read.
    const signs = [...figures.querySelectorAll('td [aria-hidden="true"]')];
    await expect(signs).not.toHaveLength(0);
    for (const sign of signs) await expect(sign).toHaveTextContent('—');
  },
};

/** AC-08 AC-NFR-02: in a narrow window every value keeps the names of its metric and period. */
export const JanuaryOnPhone: Story = {
  args: { path: '/statistics?period=2026-01' },
  parameters: PHONE,
  beforeEach: visit(() => ok(january)),
  play: async ({ globals }) => {
    const t = texts(globals);
    const cards = await screen.findByRole('list', { name: t('statistics.figures') });
    const [, , , , onTime] = within(cards).getAllByRole('listitem');
    await expect(onTime).toHaveTextContent(t('statistics.name.onTime'));
    const terms = [...(onTime?.querySelectorAll('dt') ?? [])].map(textOf);
    await expect(terms).toEqual([
      ...[t('statistics.current'), t('statistics.previous'), t('statistics.difference')],
    ]);
    const values = [...(onTime?.querySelectorAll('dd') ?? [])].map(textOf);
    await expect(values).toEqual(
      isEnglish(globals)
        ? ['33.3% (1 of 3)', '100.0% (3 of 3)', '\u221266.7 pp']
        : ['33,3% (1 з 3)', '100,0% (3 з 3)', '\u221266,7 в. п.'],
    );
    await expect(screen.queryByRole('table')).toBeNull();
  },
};

/** What the server answers for each period, with that period in the answer. */
const anyPeriod: Answer = (query) => {
  const id = query.get('period');
  return ok(id ? { ...march, period: { ...march.period, id } } : march);
};
const kinds = (globals: Globals) => {
  const t = texts(globals);
  return within(screen.getByRole('group', { name: t('statistics.period') }));
};
const optionsOf = (name: string) =>
  within(screen.getByRole('combobox', { name })).getAllByRole('option').map(textOf);

/** AC-09 D-2: the present month first, and the periods back to the first complaint. */
export const Choices: Story = {
  beforeEach: visit(anyPeriod),
  play: async ({ globals }) => {
    const t = texts(globals);
    await table(globals);
    await expect(asked()).toEqual(['']);
    const months = optionsOf(t('statistics.kind.month'));
    await expect(months).toHaveLength(26);
    await expect([months[0], months.at(-1)]).toEqual(
      isEnglish(globals) ? ['March 2026', 'February 2024'] : ['березень 2026 р.', 'лютий 2024 р.'],
    );
    await expect(kinds(globals).getByLabelText(t('statistics.kind.month'))).toBeChecked();

    await userEvent.click(kinds(globals).getByLabelText(t('statistics.kind.quarter')));
    await expect(now()).toBe('/statistics?period=2026-Q1');
    const quarters = optionsOf(t('statistics.kind.quarter'));
    await expect(quarters).toHaveLength(9);
    await expect([quarters[0], quarters.at(-1)]).toEqual(
      isEnglish(globals) ? ['Q1 2026', 'Q1 2024'] : ['1 квартал 2026', '1 квартал 2024'],
    );
    await userEvent.click(kinds(globals).getByLabelText(t('statistics.kind.year')));
    await expect(now()).toBe('/statistics?period=2026');
    await expect(optionsOf(t('statistics.kind.year'))).toEqual(['2026', '2025', '2024']);
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: t('statistics.kind.year') }),
      '2024',
    );
    await expect(now()).toBe('/statistics?period=2024');
    await table(globals);
    await expect(asked()).toEqual(['', '?period=2026-Q1', '?period=2026', '?period=2024']);
  },
};

/** AC-09: a wrong or future period is not kept, and the present month is shown. */
const becomesDefault = (path: string, more: readonly string[]): Story => ({
  args: { path },
  beforeEach: visit((query) =>
    query.has('period') ? refusal(400, 'VALIDATION_FAILED') : ok(march),
  ),
  play: async ({ globals }) => {
    const t = texts(globals);
    await table(globals);
    await expect(now()).toBe('/statistics');
    await expect(
      screen.getByLabelText(t('statistics.kind.month'), { selector: 'select' }),
    ).toHaveValue('2026-03');
    await expect(main().queryByRole('alert')).toBeNull();
    await expect(asked()).toEqual([...more, '']);
  },
});
export const WrongPeriod = becomesDefault('/statistics?period=2026-13', []);
export const FuturePeriod = becomesDefault('/statistics?period=2026-05', ['?period=2026-05']);
export const CityOfAController = becomesDefault(`/statistics?cityId=${OTHER_CITY}`, []);

/** AC-09 A-2: a platform admin chooses a city first. */
export const PlatformAdmin: Story = {
  beforeEach: visit(anyPeriod, platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    const field = await screen.findByLabelText(t('statistics.city'));
    await expect(main().getByText(t('statistics.chooseCity'))).toBeVisible();
    await expect(screen.queryByRole('button', { name: t('statistics.refresh') })).toBeNull();
    await expect(asked()).toEqual([]);
    await userEvent.selectOptions(field, CITY);
    await table(globals);
    await expect(now()).toBe(`/statistics?cityId=${CITY}`);
    await userEvent.click(kinds(globals).getByLabelText(t('statistics.kind.quarter')));
    await expect(now()).toBe(`/statistics?period=2026-Q1&cityId=${CITY}`);
    await userEvent.selectOptions(field, OTHER_CITY);
    await expect(now()).toBe(`/statistics?period=2026-Q1&cityId=${OTHER_CITY}`);
    await table(globals);
    await expect(asked()).toEqual([
      ...[`?cityId=${CITY}`, `?period=2026-Q1&cityId=${CITY}`],
      `?period=2026-Q1&cityId=${OTHER_CITY}`,
    ]);
  },
};
/** Spec 4.8: a city that is not there is not kept. */
export const UnknownCity: Story = {
  args: { path: `/statistics?period=2026&cityId=${OTHER_CITY}` },
  beforeEach: visit(() => refusal(404, 'NOT_FOUND'), platformAdmin),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    await expect(await main().findByText(texts(globals)('statistics.chooseCity'))).toBeVisible();
    await expect(now()).toBe('/statistics?period=2026');
    await expect(asked()).toHaveLength(1);
  },
};

/** AC-09 ROLE-01: no entry, and no access by the address. */
export const Executor: Story = {
  beforeEach: visit(() => ok(march), executor),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('portal.noAccess.title'));
    await expect(hrefs(screen.getByRole('navigation'))).not.toContain('/statistics');
    await expect(asked()).toEqual([]);
  },
};
export const PortalAdmin: Story = {
  beforeEach: visit(() => ok(march), portalAdmin),
  play: async ({ globals }) => {
    await table(globals);
    const links = hrefs(screen.getByRole('navigation'));
    await expect(links.slice(-2)).toEqual(['/statistics', '/help']);
  },
};

/** AC-09: a session that ended does not lose the choice. */
export const SignInKeepsChoice: Story = {
  args: { path: `/statistics?period=2026-Q1&cityId=${CITY}` },
  beforeEach: visit(anyPeriod, platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await table(globals);
    becomes('nobody');
    window.dispatchEvent(new Event('visibilitychange'));
    await heading(t('auth.signInTitle'));
    const chosen = `/statistics?period=2026-Q1&cityId=${CITY}`;
    await expect(new URL(now(), location.href).searchParams.get('returnTo')).toBe(chosen);
    answers.set('/staff/auth/login', () => Promise.resolve(Response.json({ next: 'VERIFY' })));
    answers.set('/staff/auth/2fa', () => Promise.resolve(Response.json(platformAdmin)));
    await userEvent.type(screen.getByLabelText(t('field.email')), platformAdmin.email);
    await userEvent.type(screen.getByLabelText(t('field.password')), 'example-password');
    await userEvent.click(screen.getByRole('button', { name: t('auth.signIn') }));
    await heading(t('portal.verify.title'));
    becomes(platformAdmin);
    await userEvent.type(screen.getByRole('textbox'), '123456{Enter}');
    await table(globals);
    await expect(now()).toBe(chosen);
  },
};
