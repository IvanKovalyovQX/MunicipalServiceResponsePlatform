import type { AnalyticsSummary, ProblemCode, StaffMe } from '@msrp/contracts';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  answers,
  becomes,
  heading,
  now,
  queries,
  requested,
  visitedBy,
  type Globals,
} from '../portal-story-kit.tsx';
import { asAdmin, controller, expectHelp, texts } from '../story-kit.tsx';
import { CITIES, inNorth, january, NORTH, ROADS, roadsInNorth } from './story-data.ts';

/** Helpers of the stories of the page "Statistics". */
const PATH = '/staff/analytics/summary';
export const ok = (summary: AnalyticsSummary) => Promise.resolve(Response.json(summary));
/** `fields` are the ones that the answer names as wrong. */
export const refusal = (status: number, code: ProblemCode, fields: readonly string[] = []) => {
  const errors = fields.map((field) => ({ field, reason: 'INVALID' }));
  return Promise.resolve(Response.json({ code, status, errors }, { status }));
};
export const down = () => refusal(503, 'SERVICE_UNAVAILABLE');
export const never = () => new Promise<Response>(() => undefined);
/** After the repeated questions. */
export const PATIENCE = { timeout: 8000 };

export type Answer = (query: URLSearchParams) => Promise<Response>;
/** January for the whole city, for North, and for North with Roads. */
export const byPart: Answer = (query) => {
  if (query.get('districtId') !== NORTH) return ok(january);
  return ok(query.get('departmentId') === ROADS ? roadsInNorth : inNorth);
};
export const visit =
  (answer: Answer, me: StaffMe = controller) =>
  () => {
    const restore = visitedBy(me)();
    answers.set(PATH, answer);
    // Another answer than that of the public list, which this page does not ask for.
    answers.set('/admin/cities', () =>
      Promise.resolve(Response.json({ items: CITIES.map(asAdmin), nextCursor: null })),
    );
    return restore;
  };
export const asked = () => queries.filter((_, index) => requested[index]?.endsWith(PATH));

/**
 * stage2-help-statistics AC-03: one link to the article in every state; `noHelp` is for other pages.
 * It runs again when the language changes, and the next change may come while it runs. So it asks
 * for the language that the page has now, and starts anew when that has changed.
 */
export const helpOnPage = ({ parameters }: { parameters: Record<string, unknown> }) =>
  waitFor(() =>
    expectHelp(
      { locale: document.documentElement.lang },
      parameters.noHelp ? undefined : 'statistics',
    ),
  );

/** No-break spaces, which `Intl` writes, are plain ones here. */
export const textOf = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replaceAll(/[\u00a0\u202f]/g, ' ').trim();
export const table = (globals: Globals) =>
  screen.findByRole('table', { name: texts(globals)('statistics.figures') }, PATIENCE);
/** The name of each metric without its explanation, and its three values. */
export const rowsOf = (element: HTMLElement) =>
  within(element)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [
      textOf(row.querySelector('th strong')),
      ...[...row.querySelectorAll('td')].map(textOf),
    ]);
export const refresh = (globals: Globals) =>
  screen.getByRole('button', { name: texts(globals)('statistics.refresh') });
export const isEnglish = (globals: Globals) => globals.locale === 'en';

type Table = 'statistics.byDistrict' | 'statistics.byDepartment';
export const partTable = (globals: Globals, name: Table) =>
  screen.findByRole('table', { name: texts(globals)(name) }, PATIENCE);
export const noPartTable = (globals: Globals, name: Table) =>
  screen.queryByRole('table', { name: texts(globals)(name) });
export const partRows = (element: HTMLElement) =>
  within(element)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map(textOf));
export const field = (globals: Globals, name: 'district' | 'department') =>
  screen.getByRole('combobox', { name: texts(globals)(`statistics.${name}`) });

/** Each of them is the next stop of the Tab key, and shows it. */
export async function expectStops(stops: readonly HTMLElement[]): Promise<void> {
  for (const stop of stops) {
    await userEvent.tab();
    await expect(stop).toHaveFocus();
    await expect(getComputedStyle(stop).outlineStyle).not.toBe('none');
  }
}

/** The session ends on the page, and the same person signs in again. */
export async function signInAgain(globals: Globals, me: StaffMe): Promise<void> {
  const t = texts(globals);
  const chosen = now();
  becomes('nobody');
  window.dispatchEvent(new Event('visibilitychange'));
  await heading(t('auth.signInTitle'));
  await expect(new URL(now(), location.href).searchParams.get('returnTo')).toBe(chosen);
  answers.set('/staff/auth/login', () => Promise.resolve(Response.json({ next: 'VERIFY' })));
  answers.set('/staff/auth/2fa', () => Promise.resolve(Response.json(me)));
  await userEvent.type(screen.getByLabelText(t('field.email')), me.email);
  await userEvent.type(screen.getByLabelText(t('field.password')), 'example-password');
  await userEvent.click(screen.getByRole('button', { name: t('auth.signIn') }));
  await heading(t('portal.verify.title'));
  becomes(me);
  await userEvent.type(screen.getByRole('textbox'), '123456{Enter}');
}
