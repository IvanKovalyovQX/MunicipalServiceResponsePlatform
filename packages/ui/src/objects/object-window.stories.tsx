import type { GeoObject } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import type { Loadable } from '../app/loadable.tsx';
import { buttonClass } from '../button.tsx';
import { ApiError } from '../http.ts';
import { ObjectWindow } from './object-window.tsx';
import {
  house,
  languageOf,
  long,
  otherLanguage,
  park,
  secondSection,
  section,
  unnamed,
  type Language,
} from './story-data.ts';
import { SwitchLanguage } from './switch-language.tsx';

let language: Language;
const t = (...args: Parameters<Language['t']>) => language.t(...args);
const onClose = fn();
const retry = fn();
interface Args {
  readonly object: Loadable<GeoObject>;
  readonly nearby: Loadable<readonly GeoObject[]>;
  readonly guest: boolean;
}
function Window({ object, nearby, guest }: Args) {
  const { t: translate } = useTranslation();
  return (
    <ObjectWindow
      object={object}
      nearby={nearby}
      nearbyLink={({ id }, content) => <a href={`#${id}`}>{content}</a>}
      signIn={
        guest && (
          <a className={buttonClass('secondary')} href="#sign-in">
            {translate('auth.signIn')}
          </a>
        )
      }
      onClose={onClose}
    />
  );
}

const ready = <T,>(data: T) => ({ status: 'ready', data }) as const;
const failed = (status: number) => ({
  ...{ status: 'error' as const, error: new ApiError(status, undefined), retry },
});
const meta: Meta<Args> = {
  title: 'UI/Object window',
  render: (args) => <Window {...args} />,
  args: { object: ready(house), nearby: ready([unnamed, section, park]), guest: true },
  beforeEach: ({ globals }) => {
    language = languageOf(globals);
    onClose.mockClear();
    retry.mockClear();
  },
};
export default meta;
type Story = StoryObj<Args>;

const dialog = () => screen.getByRole('dialog');
const statuses = () =>
  within(dialog())
    .getAllByRole('status')
    .map(({ textContent }) => textContent);
const press = (name: string) => userEvent.click(within(dialog()).getByRole('button', { name }));

/** AC-09 MAP-04: what it is and where, but nothing about complaints yet. */
export const BuildingForGuest: Story = {
  play: async () => {
    const window = within(dialog());
    await expect(dialog()).toHaveAccessibleName(house.title[language.locale]);
    await expect(window.getByRole('heading', { level: 2 })).toHaveFocus();
    await expect(window.getByText(t('object.types.BUILDING'), { selector: 'dd' })).toBeVisible();
    await expect(window.getByText(house.districtName[language.locale])).toBeVisible();
    await expect(window.getByRole('link', { name: t('auth.signIn') })).toBeVisible();
    await expect(window.getAllByRole('button')).toHaveLength(1);
    await expect(window.queryByRole('tab')).toBeNull();
    await expect(dialog()).not.toHaveTextContent(/звернен|complaint/i);
    const nearby = within(window.getByRole('list', { name: t('object.nearby') })).getAllByRole(
      'link',
    );
    await expect(nearby.map((link) => link.textContent)).toEqual([
      `${unnamed.title[language.locale]} ${t('object.types.BUILDING')}`,
      `${section.title[language.locale]} ${t('object.types.STREET_SEGMENT')} · ${section.detail![language.locale]}`,
      `${park.title[language.locale]} ${t('object.types.AREA')}`,
    ]);
    await press(t('common.close'));
    await expect(onClose).toHaveBeenCalledOnce();
  },
};

/** AC-34 AC-NFR-04: the focus stays in the window when the chosen link or button disappears. */
export const FocusAfterChoice: Story = {
  render: function Steps(args) {
    const [step, setStep] = useState(0);
    // Two sections of one street have the same title, and both are known already.
    const other = { ...secondSection, title: section.title };
    const steps = [
      { object: ready(section), nearby: ready([other]) },
      { object: ready(other), nearby: ready([section]) },
      {
        object: ready(section),
        nearby: { ...failed(502), retry: () => setStep(3) },
      },
      { object: ready(section), nearby: { status: 'loading' } as const },
    ];
    return (
      <div onClick={(event) => event.target instanceof HTMLAnchorElement && setStep(step + 1)}>
        <Window {...args} {...steps[step]!} />
      </div>
    );
  },
  play: async () => {
    const heading = () => within(dialog()).getByRole('heading', { level: 2 });
    const nearby = () =>
      within(within(dialog()).getByRole('list', { name: t('object.nearby') })).getByRole('link');
    for (const next of [secondSection, section]) {
      nearby().focus();
      await userEvent.keyboard('{Enter}');
      await expect(document.activeElement).toBe(heading());
      if (next === secondSection) {
        await expect(dialog()).toHaveTextContent(secondSection.detail![language.locale]);
      }
    }
    within(dialog())
      .getByRole('button', { name: t('state.retry') })
      .focus();
    await userEvent.keyboard('{Enter}');
    await expect(statuses()).toEqual(['', t('object.nearbyLoading')]);
    await expect(document.activeElement).toBe(heading());
  },
};

/** AC-NFR-06: an open window changes its language at once. */
export const LanguageSwitched: Story = {
  args: { object: ready(section) },
  render: (args) => (
    <>
      <SwitchLanguage />
      <Window {...args} />
    </>
  ),
  play: async () => {
    const shows = async ({ t: text, locale }: Language) => {
      const window = within(dialog());
      await waitFor(() => expect(dialog()).toHaveAccessibleName(section.title[locale]));
      await expect(window.getByText(section.detail![locale], { selector: 'p' })).toBeVisible();
      await expect(window.getByText(section.districtName[locale])).toBeVisible();
      await expect(
        window.getByText(text('object.types.STREET_SEGMENT'), { selector: 'dd' }),
      ).toBeVisible();
      await expect(window.getByRole('button', { name: text('common.close') })).toBeVisible();
      await expect(window.getByRole('list', { name: text('object.nearby') })).toHaveTextContent(
        park.title[locale],
      );
    };
    // The page behind an open window cannot be reached with the mouse.
    const change = ({ locale }: Language) => screen.getByText<HTMLButtonElement>(locale).click();
    const other = otherLanguage(language);
    await shows(language);
    change(other);
    await shows(other);
    // English texts have no Cyrillic letters, Ukrainian ones may quote other alphabets.
    const english = other.locale === 'en' ? dialog().textContent : '';
    await expect(english).not.toMatch(/\p{Script=Cyrillic}/u);
    change(language);
    await shows(language);
  },
};

/** AC-09, AC-12: somebody who has signed in needs no link to do so. */
export const SectionForResident: Story = {
  args: { object: ready(section), guest: false },
  play: async () => {
    const window = within(dialog());
    await expect(window.getByText(section.detail![language.locale])).toBeVisible();
    await expect(
      window.getByText(t('object.types.STREET_SEGMENT'), { selector: 'dd' }),
    ).toBeVisible();
    await expect(window.queryByRole('link', { name: t('auth.signIn') })).toBeNull();
  },
};
export const Area: Story = { args: { object: ready(park), nearby: ready([house]) } };

/** AC-13: the map stays, and only the window waits. */
export const Loading: Story = {
  args: { object: { status: 'loading' }, nearby: { status: 'loading' } },
  play: async () => {
    await expect(within(dialog()).getByRole('status')).toHaveTextContent(t('object.loading'));
    await press(t('common.close'));
    await expect(onClose).toHaveBeenCalledOnce();
  },
};
/** AC-13. */
export const Failed: Story = {
  args: { object: failed(502) },
  play: async () => {
    await expect(within(dialog()).getByRole('alert')).toBeVisible();
    await press(t('state.retry'));
    await expect(retry).toHaveBeenCalledOnce();
  },
};
/** AC-14. */
export const NotFound: Story = {
  args: { object: failed(404) },
  play: async () => {
    await expect(within(dialog()).getByRole('alert')).toHaveTextContent(t('object.notFound'));
    await expect(within(dialog()).queryByRole('button', { name: t('state.retry') })).toBeNull();
    await press(t('common.close'));
    await expect(onClose).toHaveBeenCalledOnce();
  },
};
/** AC-14 DF-16. */
export const Hidden: Story = {
  args: { object: ready({ ...house, status: 'HIDDEN' }) },
  play: async () => {
    await expect(within(dialog()).getByRole('status')).toHaveTextContent(t('object.hidden'));
    await expect(within(dialog()).queryByText(t('object.nearby'))).toBeNull();
  },
};

/** AC-36 MAP-07. */
export const NothingNearby: Story = {
  args: { nearby: ready([]) },
  play: async () => {
    await expect(within(dialog()).getByText(t('object.nearbyNone'))).toBeVisible();
    await expect(statuses()).toEqual(['', t('object.nearbyNone')]);
  },
};
export const NearbyLoading: Story = { args: { nearby: { status: 'loading' } } };
/** AC-36: the rest of the window works. */
export const NearbyFailed: Story = {
  args: { nearby: failed(502) },
  play: async () => {
    await expect(within(dialog()).getByText(house.districtName[language.locale])).toBeVisible();
    await press(t('state.retry'));
    await expect(retry).toHaveBeenCalledOnce();
  },
};

/** AC-NFR-03, AC-NFR-08: long names wrap, and markup in a name is only text. */
export const LongAndHostileNames: Story = {
  args: {
    object: ready(long),
    nearby: ready([
      { ...house, title: { uk: '<b>X</b>', en: '<b>X</b>' } },
      ...Array.from({ length: 19 }, (_, index) => ({ ...long, id: `long-${index}` })),
    ]),
  },
  play: async () => {
    await expect(within(dialog()).getByText('<b>X</b>')).toBeVisible();
    await expect(dialog().querySelector('b')).toBeNull();
    await expect(within(dialog()).getAllByRole('link')).toHaveLength(21);
  },
};
