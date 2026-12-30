import type { AnalyticsSummary, ProblemCode, StaffMe } from '@msrp/contracts';
import { screen, within } from 'storybook/test';
import { answers, queries, requested, visitedBy, type Globals } from '../portal-story-kit.tsx';
import { controller, texts } from '../story-kit.tsx';
import { CITIES } from './story-data.ts';

/** Helpers of the stories of the page "Statistics". */
const PATH = '/staff/analytics/summary';
export const ok = (summary: AnalyticsSummary) => Promise.resolve(Response.json(summary));
export const refusal = (status: number, code: ProblemCode) =>
  Promise.resolve(Response.json({ code, status }, { status }));
export const down = () => refusal(503, 'SERVICE_UNAVAILABLE');
export const never = () => new Promise<Response>(() => undefined);
/** After the repeated questions. */
export const PATIENCE = { timeout: 8000 };

export type Answer = (query: URLSearchParams) => Promise<Response>;
export const visit =
  (answer: Answer, me: StaffMe = controller) =>
  () => {
    const restore = visitedBy(me)();
    answers.set(PATH, answer);
    answers.set('/cities', () =>
      Promise.resolve(Response.json({ items: CITIES, nextCursor: null })),
    );
    return restore;
  };
export const asked = () => queries.filter((_, index) => requested[index]?.endsWith(PATH));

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
