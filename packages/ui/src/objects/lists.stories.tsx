import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { ApiError } from '../http.ts';
import { CityList } from './city-list.tsx';
import { cities, languageOf, long, section, secondSection } from './story-data.ts';
import { StreetSections, type StreetSectionsProps } from './street-sections.tsx';

const meta: Meta = { title: 'UI/Object lists' };
export default meta;
type Story = StoryObj;

const Panel = ({ sections }: Pick<StreetSectionsProps, 'sections'>) => (
  <main style={{ maxWidth: 320, padding: 16 }}>
    <StreetSections
      sections={sections}
      link={({ id }, content) => <a href={`#${id}`}>{content}</a>}
    />
  </main>
);

/** AC-29 MAP-06: the details tell the sections apart. */
export const Sections: Story = {
  render: () => <Panel sections={{ status: 'ready', data: [section, secondSection, long] }} />,
  play: async ({ canvasElement, globals }) => {
    const { t, locale } = languageOf(globals);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent(
      section.title[locale],
    );
    const links = within(canvas.getByRole('list', { name: t('object.sections') })).getAllByRole(
      'link',
    );
    await expect(links.slice(0, 2).map((link) => link.textContent)).toEqual([
      `${section.title[locale]} ${section.detail![locale]}`,
      `${section.title[locale]} ${secondSection.detail![locale]}`,
    ]);
  },
};
export const SectionsLoading: Story = { render: () => <Panel sections={{ status: 'loading' }} /> };
export const NoSuchStreet: Story = {
  render: () => <Panel sections={{ status: 'ready', data: [] }} />,
};
const retry = fn();
export const SectionsFailed: Story = {
  render: () => (
    <Panel sections={{ status: 'error', error: new ApiError(502, undefined), retry }} />
  ),
  play: async ({ canvasElement }) => {
    retry.mockClear();
    await userEvent.click(within(canvasElement).getByRole('button'));
    await expect(retry).toHaveBeenCalledOnce();
  },
};

const Cities = ({ count }: { count: number }) => (
  <main style={{ maxWidth: 320, padding: 16 }}>
    <CityList
      cities={cities.slice(0, count)}
      currentId="first"
      link={({ id }, name, isCurrent) => (
        <a href={`#${id}`} aria-current={isCurrent || undefined}>
          {name}
        </a>
      )}
    />
  </main>
);
/** AC-39 MAP-08. */
export const TwoCities: Story = {
  render: () => <Cities count={2} />,
  play: async ({ canvasElement, globals }) => {
    const { t, locale } = languageOf(globals);
    const list = within(within(canvasElement).getByRole('navigation', { name: t('cities') }));
    const links = list.getAllByRole('link');
    await expect(links.map(({ textContent }) => textContent)).toEqual([
      cities[1]!.name[locale],
      cities[0]!.name[locale],
    ]);
    await expect(links[1]).toHaveAttribute('aria-current', 'true');
    await expect(links[0]).not.toHaveAttribute('aria-current');
    await userEvent.tab();
    await expect(links[0]).toHaveFocus();
  },
};
/** AC-40 MAP-08. */
export const OneCity: Story = {
  render: () => <Cities count={1} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('navigation')).toBeNull();
    await expect(within(canvasElement).queryByRole('heading')).toBeNull();
  },
};
