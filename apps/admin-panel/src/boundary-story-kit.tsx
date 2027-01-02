import type { BoundaryDraft, BoundaryProblem, Locale, Outline, Position } from '@msrp/contracts';
import type { BoundaryMapProps } from '@msrp/map';
import { useEffect } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { BoundaryApi } from './boundary-page.tsx';
import { adminCityA, east, failsWith, hidden, texts, west } from './story-kit.tsx';

const square = (x: number, size = 1): Outline => {
  const ring: Position[] = [
    [x, 50],
    [x + size, 50],
    [x + size, 50 + size],
    [x, 50 + size],
    [x, 50],
  ];
  return { type: 'MultiPolygon', coordinates: [[ring]] };
};
const publishedOf = ({ id, name }: typeof west, x: number) => ({
  ...{ districtId: id, name, outline: square(x), tilesUrl: `http://localhost/${id}.pmtiles` },
});
export const westNow = publishedOf(west, 30);
export const eastNow = publishedOf(east, 31);
export const westDrafted = { districtId: west.id, name: west.name, outline: square(30, 1.1) };
/** Not on the map any more. */
export const hiddenDrafted = { districtId: hidden.id, name: hidden.name, outline: square(33) };

export const overlap: BoundaryProblem = {
  ...{ kind: 'OVERLAP', districtIds: [west.id, east.id], areaM2: 4_000, published: false },
  outline: square(31, 0.1),
};
export const gap: BoundaryProblem = {
  ...{ kind: 'GAP', districtIds: [west.id], areaM2: 900, published: true },
  outline: square(30.5, 0.05),
};

export const noDraft: BoundaryDraft = {
  ...{ cityId: adminCityA.id, version: 3, base: 'b'.repeat(64), state: 'NONE' },
  ...{ districts: [westNow, eastNow], problems: { total: 1, items: [gap] } },
};
export const ownDraft: BoundaryDraft = {
  ...{ ...noDraft, state: 'CURRENT', version: 4, base: 'a'.repeat(64) },
  draft: { savedAt: '2027-01-01T23:30:00.000Z', savedByMe: true, districts: [westDrafted] },
  problems: { total: 2, items: [overlap, gap] },
};
export const othersDraft: BoundaryDraft = {
  ...ownDraft,
  draft: { ...ownDraft.draft!, savedByMe: false },
};
/** Far from every time zone that the browser of the tests may have. */
const farCity = { ...adminCityA, timezone: 'Pacific/Auckland' };
export const SAVED = { uk: '2 січня 2027 р. о 12:30', en: '2 January 2027 at 12:30' } as const;

/** Without the overlaps and gaps, as the server answers when it has not looked for them. */
export const unchecked = (draft: BoundaryDraft): BoundaryDraft => {
  const rest = { ...draft };
  Reflect.deleteProperty(rest, 'problems');
  return rest;
};
export const outdated: BoundaryDraft = {
  ...unchecked(othersDraft),
  state: 'OUT_OF_DATE',
  draft: { ...othersDraft.draft!, districts: [westDrafted, hiddenDrafted] },
};

/** A server that keeps what it is told. `store` is what happens there meanwhile. */
export function fakeBoundaries(start: BoundaryDraft = ownDraft, over: Partial<BoundaryApi> = {}) {
  let now = start;
  return {
    listAdminCities: fn<BoundaryApi['listAdminCities']>(
      over.listAdminCities ?? (() => Promise.resolve([farCity])),
    ),
    getBoundaryDraft: fn<BoundaryApi['getBoundaryDraft']>(
      over.getBoundaryDraft ?? (() => Promise.resolve(now)),
    ),
    discardBoundaryDraft: fn<BoundaryApi['discardBoundaryDraft']>(
      over.discardBoundaryDraft ??
        ((_cityId, { version }) => {
          if (version !== now.version) return failsWith(409, 'VERSION_CONFLICT')();
          now = { ...noDraft, version: version + 1 };
          return Promise.resolve(unchecked(now));
        }),
    ),
    store: (next: BoundaryDraft) => (now = next),
  };
}

let given: BoundaryMapProps | undefined;
/** In place of the real map. What it is given is asked with `onMap`. */
export function StandInMap(props: BoundaryMapProps) {
  useEffect(() => {
    given = props;
    return () => {
      given = undefined;
    };
  });
  return <div data-stand-in="" />;
}
/** What the map was given last. */
export function onMap(): BoundaryMapProps {
  if (!given) throw new Error('No map is open');
  return given;
}

interface Shown {
  readonly canvasElement: HTMLElement;
  readonly globals: Record<string, unknown>;
}
export function open({ canvasElement, globals }: Shown) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const city = adminCityA.name[locale];
  const title = () =>
    canvas.findByRole('heading', { level: 1, name: t('admin.boundary.title', { city }) });
  const time = SAVED[locale];
  const has = async (text: string) => expect(await canvas.findByText(text)).toBeVisible();
  const hasNot = (text: string) => expect(canvas.queryByText(text)).toBeNull();
  /** The entries of one list, from top to bottom. */
  const entries = (key: 'districts' | 'problems.title') => {
    const heading = canvas.getByRole('heading', { level: 2, name: t(`admin.boundary.${key}`) });
    return [...heading.parentElement!.querySelectorAll<HTMLElement>('li')];
  };
  const show = (entry: HTMLElement) =>
    within(entry).getByRole('button', { name: new RegExp(`^${t('admin.boundary.show')}: `) });
  const announced = async (...what: string[]) => {
    const text = t('admin.boundary.shown', { what: what.join(', ') });
    const found = await canvas.findByText(text);
    await expect(found.closest('[role=status]')).not.toBeNull();
  };
  const discard = () => canvas.findByRole('button', { name: t('admin.boundary.discard.action') });
  const dialog = async () =>
    within(
      await waitFor(() => {
        const found = canvasElement.querySelector<HTMLElement>('dialog[open]');
        if (!found) throw new Error('No dialog is open');
        return found;
      }),
    );
  const ask = async () => {
    await userEvent.click(await discard());
    return dialog();
  };
  const confirm = async () =>
    userEvent.click(
      (await dialog()).getByRole('button', { name: t('admin.boundary.discard.action') }),
    );
  const closed = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  return {
    ...{ t, canvas, locale, city, title, time, has, hasNot, entries, show, announced },
    ...{ discard, dialog, ask, confirm, closed },
  };
}
