import type { ObjectSearchPage } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { ApiError } from '../http.ts';
import { ObjectSearch } from './object-search.tsx';
import {
  asResult,
  houses,
  languageOf,
  long,
  otherLanguage,
  section,
  street,
  unnamed,
  type Language,
} from './story-data.ts';
import { SwitchLanguage } from './switch-language.tsx';
import type { SearchObjects } from './use-object-search.ts';

let language: Language;
const t = (...args: Parameters<Language['t']>) => language.t(...args);
const search = fn<SearchObjects>();
const page = (items: ObjectSearchPage['items'], nextCursor: string | null = null) =>
  Promise.resolve({ items, nextCursor });

const meta: Meta = {
  title: 'UI/Object search',
  render: () => (
    <main style={{ maxWidth: 320, padding: 16 }}>
      <SwitchLanguage />
      <ObjectSearch
        search={search}
        isTooShort={(query) => query.trim().length < 3}
        link={({ id }, content) => <a href={`#${id}`}>{content}</a>}
      />
    </main>
  ),
  beforeEach: ({ globals }) => {
    language = languageOf(globals);
    search.mockReset();
  },
};
export default meta;
type Story = StoryObj;

const field = () => screen.getByRole('textbox', { name: t('search.label') });
const button = (name: string) => screen.getByRole('button', { name });
const results = () => within(screen.getByRole('list', { name: t('search.results') }));
const status = () => screen.getByRole('status');
const find = (query: string) => userEvent.type(field(), `${query}{Enter}`);

/** AC-32 DF-06: typing alone asks for nothing. */
export const Results: Story = {
  play: async () => {
    search.mockReturnValueOnce(page([street, asResult(unnamed), asResult(long)]));
    await userEvent.type(field(), 'центральна');
    await expect(search).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(status()).toHaveTextContent(t('search.shown', { number: 3 })));
    await expect(search).toHaveBeenCalledOnce();
    await expect(search.mock.calls[0]?.[0]).toBe('центральна');
    const district = street.districtName[language.locale];
    const [first, second] = results().getAllByRole('link');
    await expect(first).toHaveAccessibleName(
      `${street.title[language.locale]} ${t('object.street')} · ${district} · ${t('object.sectionCount', { number: 2 })}`,
    );
    await expect(second).toHaveAccessibleName(
      `${unnamed.title[language.locale]} ${t('object.types.BUILDING')} · ${district}`,
    );
    await expect(screen.queryByRole('button', { name: t('search.more') })).toBeNull();
  },
};

/** AC-NFR-06: results change their language without a new search. */
export const LanguageSwitched: Story = {
  play: async () => {
    search.mockReturnValueOnce(page([street, asResult(section)]));
    await find('центральна');
    const shows = async ({ t: text, locale }: Language) => {
      const list = await screen.findByRole('list', { name: text('search.results') });
      const [first, second] = within(list).getAllByRole('link');
      await expect(first).toHaveAccessibleName(
        `${street.title[locale]} ${text('object.street')} · ${street.districtName[locale]} · ${text('object.sectionCount', { number: 2 })}`,
      );
      await expect(second).toHaveTextContent(section.title[locale]);
      await expect(second).toHaveTextContent(section.districtName[locale]);
      await expect(status()).toHaveTextContent(text('search.shown', { number: 2 }));
      await expect(screen.getByRole('textbox', { name: text('search.label') })).toHaveValue(
        'центральна',
      );
    };
    const other = otherLanguage(language);
    await shows(language);
    await userEvent.click(button(other.locale));
    await shows(other);
    await userEvent.click(button(language.locale));
    await shows(language);
    await expect(search).toHaveBeenCalledOnce();
  },
};

/** AC-27 DF-08: the number is announced after each page. */
export const Pages: Story = {
  play: async () => {
    search.mockReturnValueOnce(page(houses(1, 10), 'second'));
    search.mockReturnValueOnce(page(houses(11, 10), 'third'));
    search.mockReturnValueOnce(page(houses(21, 5)));
    await find('центральна');
    await waitFor(() => expect(status()).toHaveTextContent(t('search.shownMore', { number: 10 })));
    await userEvent.click(button(t('search.more')));
    await waitFor(() => expect(status()).toHaveTextContent(t('search.shownMore', { number: 20 })));
    await expect(button(t('search.more'))).toHaveFocus();
    await userEvent.click(button(t('search.more')));
    await waitFor(() => expect(status().textContent).toBe(t('search.shown', { number: 25 })));
    await expect(search.mock.calls.map(([, { cursor }]) => cursor)).toEqual([
      null,
      'second',
      'third',
    ]);
    // The button is gone, so the focus continues at the first new result.
    await waitFor(() => expect(results().getAllByRole('link')[20]).toHaveFocus());
  },
};

/** AC-31 DF-07. */
export const TooShort: Story = {
  play: async () => {
    await find('це');
    const hint = t('search.tooShort');
    await expect(status()).toHaveTextContent(hint);
    await expect(field()).toHaveAccessibleDescription(hint);
    await expect(search).not.toHaveBeenCalled();
  },
};
export const TooLong: Story = {
  play: async () => {
    search.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_FAILED'));
    await find('центральна');
    await waitFor(() => expect(field()).toHaveAccessibleDescription(t('search.tooLong')));
  },
};

/** AC-25 D-04. */
export const NothingFound: Story = {
  play: async () => {
    search.mockReturnValueOnce(page([]));
    await find('Ценральна');
    await waitFor(() => expect(status()).toHaveTextContent(t('search.none')));
  },
};

/** AC-32: a new search replaces the one that still runs. */
export const Replaced: Story = {
  play: async () => {
    const answers: ((value: ObjectSearchPage) => void)[] = [];
    search.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    await find('центральна');
    await expect(status()).toHaveTextContent(t('search.loading'));
    await userEvent.clear(field());
    await find('парк');
    await expect(search.mock.calls[0]?.[1].signal.aborted).toBe(true);
    answers[1]?.({ items: [asResult(unnamed)], nextCursor: null });
    await waitFor(() => expect(results().getAllByRole('link')).toHaveLength(1));
    answers[0]?.({ items: houses(1, 5), nextCursor: null });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(results().getAllByRole('link')).toHaveLength(1);
  },
};
export const Loading: Story = {
  play: async () => {
    search.mockReturnValue(new Promise(() => undefined));
    await find('центральна');
    await expect(status()).toHaveTextContent(t('search.loading'));
  },
};

/** AC-32: the query is kept, and the retry repeats it. */
export const Failed: Story = {
  play: async () => {
    search.mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    await find('центральна');
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    await expect(field()).toHaveValue('центральна');
    await userEvent.click(button(t('state.retry')));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    await expect(button(t('state.retry'))).toHaveFocus();
    await expect(search.mock.calls.map(([query]) => query)).toEqual(['центральна', 'центральна']);
  },
};
/** AC-32 AC-NFR-04: after a successful retry the focus is at the results, or at the field. */
export const RetrySucceeds: Story = {
  play: async () => {
    for (const items of [[asResult(section)], []]) {
      search.mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE'));
      search.mockReturnValueOnce(page(items));
      await userEvent.clear(field());
      await find('центральна');
      await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
      await userEvent.click(button(t('state.retry')));
      await waitFor(() =>
        expect(items.length > 0 ? results().getByRole('link') : field()).toHaveFocus(),
      );
    }
  },
};

/** AC-32: what has been found stays when the next page fails. */
export const NextPageFailed: Story = {
  play: async () => {
    search.mockReturnValueOnce(page(houses(1, 10), 'second'));
    search.mockRejectedValueOnce(new TypeError('offline'));
    search.mockReturnValueOnce(page([asResult(section)]));
    await find('центральна');
    await waitFor(() => expect(button(t('search.more'))).toBeVisible());
    await userEvent.click(button(t('search.more')));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    await expect(results().getAllByRole('link')).toHaveLength(10);
    // AC-NFR-04: the same button now repeats the request, and the focus is still on it.
    await expect(button(t('state.retry'))).toHaveFocus();
    await userEvent.click(button(t('state.retry')));
    await waitFor(() => expect(results().getAllByRole('link')).toHaveLength(11));
    await expect(search.mock.calls[2]?.[1].cursor).toBe('second');
    await waitFor(() => expect(results().getAllByRole('link')[10]).toHaveFocus());
  },
};
